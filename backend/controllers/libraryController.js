const mongoose = require('mongoose');
const Book = require('../models/Book');
const Library = require('../models/Library');
const { masterPool } = require('../config/database');
const { getLibraryConnection } = require('../config/mongoConfig');

/**
 * Check if Library connection is established and healthy
 */
const isConnectionReady = () => {
  const conn = getLibraryConnection();
  // If conn exists and readyState is 1 (connected) or 2 (connecting)
  return conn && (conn.readyState === 1 || conn.readyState === 2);
};

const ensureLibraryConnection = async () => {
  const conn = getLibraryConnection();
  if (!conn) return { conn: null, error: 'LIBRARY_MONGO_URI is not configured in .env' };
  if (conn.readyState === 1 && conn.db) return { conn, error: null };
  try {
    await conn.asPromise();
    return { conn, error: null };
  } catch (err) {
    console.warn('⚠️ [Library] Connection not ready:', err.message);
    return { conn: null, error: err.message };
  }
};

const toValidCollegeId = (val) => {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
};

const resolveUserCollegeId = async (req) => {
  const user = req.user || {};
  const role = String(user.role || '').toLowerCase();

  const directId = toValidCollegeId(user.college_id ?? user.collegeId);
  if (directId) return directId;

  if (role === 'student' && user.id) {
    try {
      const [rows] = await masterPool.query(
        `SELECT COALESCE(s.college_id, col.id) AS college_id
         FROM students s
         LEFT JOIN colleges col ON (s.college_id = col.id OR s.college COLLATE utf8mb4_unicode_ci = col.name COLLATE utf8mb4_unicode_ci)
         WHERE s.id = ? LIMIT 1`,
        [user.id]
      );
      if (rows && rows.length > 0) {
        return toValidCollegeId(rows[0].college_id);
      }
    } catch (err) {
      console.warn('⚠️ [Library] Failed to resolve student college_id:', err.message);
    }
  }

  if (role === 'parent') {
    const studentId = user.studentId ?? user.student_id;
    if (studentId) {
      try {
        const [rows] = await masterPool.query(
          `SELECT COALESCE(s.college_id, col.id) AS college_id
           FROM students s
           LEFT JOIN colleges col ON (s.college_id = col.id OR s.college COLLATE utf8mb4_unicode_ci = col.name COLLATE utf8mb4_unicode_ci)
           WHERE s.id = ? LIMIT 1`,
          [studentId]
        );
        if (rows && rows.length > 0) {
          return toValidCollegeId(rows[0].college_id);
        }
      } catch (err) {
        console.warn('⚠️ [Library] Failed to resolve parent student college_id:', err.message);
      }
    }
  }

  return null;
};

const resolveLibraryScope = async (req) => {
  const LibraryModel = Library.getLibraryModel();
  if (!LibraryModel) {
    return { scoped: false, hasLibrary: true, libraryIds: [], libraries: [], collegeId: null };
  }

  const user = req.user || {};
  const role = String(user.role || '').toLowerCase();
  const isStudentOrParent = role === 'student' || role === 'parent';

  let collegeId = await resolveUserCollegeId(req);

  // Allow explicit college_id / library_id filter only for non-student/non-parent roles
  if (!isStudentOrParent) {
    const queryLibId = req.query?.library_id;
    if (queryLibId && mongoose.Types.ObjectId.isValid(queryLibId)) {
      const lib = await LibraryModel.findById(queryLibId).select('_id name code mapped_colleges').lean();
      if (!lib) {
        return { scoped: true, hasLibrary: false, libraryIds: [], libraries: [], collegeId: null };
      }
      return { scoped: true, hasLibrary: true, libraryIds: [lib._id], libraries: [lib], collegeId: null };
    }
    if (!collegeId && req.query?.college_id) {
      collegeId = toValidCollegeId(req.query.college_id);
    }
    // Super admin / admin without a college scope sees all libraries
    if (!collegeId && (role === 'admin' || role === 'super_admin' || role === 'superadmin')) {
      return { scoped: false, hasLibrary: true, libraryIds: [], libraries: [], collegeId: null };
    }
  }

  if (!collegeId) {
    // If a student/parent has no college_id at all, do not leak other colleges' books
    if (isStudentOrParent) {
      return { scoped: true, hasLibrary: false, libraryIds: [], libraries: [], collegeId: null };
    }
    return { scoped: false, hasLibrary: true, libraryIds: [], libraries: [], collegeId: null };
  }

  const libraries = await LibraryModel.find({
    'mapped_colleges.id': collegeId,
    is_active: { $ne: false }
  })
    .select('_id name code mapped_colleges')
    .lean();

  if (!libraries || libraries.length === 0) {
    return { scoped: true, hasLibrary: false, libraryIds: [], libraries: [], collegeId };
  }

  return {
    scoped: true,
    hasLibrary: true,
    libraryIds: libraries.map((l) => l._id),
    libraries,
    collegeId
  };
};

const buildLibraryFilter = (scope) => {
  if (!scope || !scope.scoped || !scope.hasLibrary || !scope.libraryIds.length) {
    return {};
  }
  return scope.libraryIds.length === 1
    ? { library_id: scope.libraryIds[0] }
    : { library_id: { $in: scope.libraryIds } };
};

const formatLibraryMeta = (libraries = []) =>
  libraries.map((l) => ({
    id: l._id.toString(),
    name: l.name || '',
    code: l.code || ''
  }));

/**
 * GET /api/library/books
 * List books with search, filters, pagination, and summary statistics
 */
exports.getBooks = async (req, res) => {
  try {
    const { conn, error: connError } = await ensureLibraryConnection();
    if (!conn) {
      return res.json({
        success: true,
        isConnected: false,
        message: connError || 'Library database connection is not configured in .env (LIBRARY_MONGO_URI)',
        data: {
          books: [],
          pagination: {
            total: 0,
            page: 1,
            limit: 12,
            totalPages: 0
          },
          stats: {
            totalTitles: 0,
            totalCopies: 0,
            availableCopies: 0,
            categoriesCount: 0
          }
        }
      });
    }

    const BookModel = Book.getBookModel();
    if (!BookModel) {
      return res.json({
        success: true,
        isConnected: false,
        message: 'Book model is not initialized',
        data: {
          books: [],
          pagination: { total: 0, page: 1, limit: 12, totalPages: 0 },
          stats: { totalTitles: 0, totalCopies: 0, availableCopies: 0, categoriesCount: 0 }
        }
      });
    }

    // Resolve college -> library scope
    const scope = await resolveLibraryScope(req);
    const formattedLibraries = formatLibraryMeta(scope.libraries);
    const primaryLibrary = formattedLibraries[0] || null;

    if (scope.scoped && !scope.hasLibrary) {
      return res.json({
        success: true,
        isConnected: true,
        hasMappedLibrary: false,
        library: null,
        libraries: [],
        message: 'No library is currently assigned to your college.',
        data: {
          books: [],
          library: null,
          libraries: [],
          hasMappedLibrary: false,
          pagination: {
            total: 0,
            page: 1,
            limit: 12,
            totalPages: 0
          },
          stats: {
            totalTitles: 0,
            totalCopies: 0,
            availableCopies: 0,
            categoriesCount: 0
          }
        }
      });
    }

    const {
      search = '',
      category = '',
      shelf = '',
      availability = 'all', // 'all', 'available', 'issued'
      sort = 'title_asc',
      page = 1,
      limit = 12
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 12));
    const skip = (pageNum - 1) * limitNum;

    // Build filter query
    const libraryFilter = buildLibraryFilter(scope);
    const query = { ...libraryFilter };

    if (search && search.trim()) {
      const escapedSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const searchRegex = new RegExp(escapedSearch, 'i');
      query.$or = [
        { title: searchRegex },
        { author: searchRegex },
        { isbn: searchRegex },
        { accession: searchRegex },
        { barcode: searchRegex },
        { publisher: searchRegex },
        { category: searchRegex },
        { shelf: searchRegex }
      ];
    }

    if (category && category !== 'all' && category.trim() !== '') {
      query.category = { $regex: new RegExp(`^${category.trim()}$`, 'i') };
    }

    if (shelf && shelf !== 'all' && shelf.trim() !== '') {
      query.shelf = { $regex: new RegExp(`^${shelf.trim()}$`, 'i') };
    }

    if (availability === 'available') {
      query.available = { $gt: 0 };
    } else if (availability === 'issued') {
      query.available = { $lte: 0 };
    }

    // Sort mapping
    let sortObj = { title: 1 };
    switch (sort) {
      case 'title_desc':
        sortObj = { title: -1 };
        break;
      case 'author_asc':
        sortObj = { author: 1 };
        break;
      case 'author_desc':
        sortObj = { author: -1 };
        break;
      case 'available_desc':
        sortObj = { available: -1, title: 1 };
        break;
      case 'newest':
        sortObj = { created_at: -1, _id: -1 };
        break;
      case 'oldest':
        sortObj = { created_at: 1, _id: 1 };
        break;
      default:
        sortObj = { title: 1 };
    }

    // Execute queries
    const statsPipeline = [];
    if (Object.keys(libraryFilter).length > 0) {
      statsPipeline.push({ $match: libraryFilter });
    }
    statsPipeline.push({
      $group: {
        _id: null,
        totalTitles: { $sum: 1 },
        totalCopies: { $sum: { $ifNull: ['$total', 0] } },
        availableCopies: { $sum: { $ifNull: ['$available', 0] } },
        categories: { $addToSet: '$category' }
      }
    });

    const [books, total, statsAgg] = await Promise.all([
      BookModel.find(query)
        .sort(sortObj)
        .skip(skip)
        .limit(limitNum)
        .lean(),
      BookModel.countDocuments(query),
      BookModel.aggregate(statsPipeline).catch(() => [])
    ]);

    const statsData = (statsAgg && statsAgg[0]) ? statsAgg[0] : {
      totalTitles: total,
      totalCopies: 0,
      availableCopies: 0,
      categories: []
    };

    res.json({
      success: true,
      isConnected: true,
      hasMappedLibrary: true,
      library: primaryLibrary,
      libraries: formattedLibraries,
      data: {
        books,
        library: primaryLibrary,
        libraries: formattedLibraries,
        hasMappedLibrary: true,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1
        },
        stats: {
          totalTitles: statsData.totalTitles || total,
          totalCopies: statsData.totalCopies || 0,
          availableCopies: statsData.availableCopies || 0,
          categoriesCount: (statsData.categories || []).filter(Boolean).length
        }
      }
    });
  } catch (error) {
    console.error('Error fetching library books:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve books from library',
      error: error.message
    });
  }
};

/**
 * GET /api/library/books/:id
 * Get single book details with copies breakdown
 */
exports.getBookById = async (req, res) => {
  try {
    const { conn, error: connError } = await ensureLibraryConnection();
    if (!conn) {
      return res.status(503).json({
        success: false,
        message: connError || 'Library database connection is not configured in .env'
      });
    }

    const BookModel = Book.getBookModel();
    if (!BookModel) {
      return res.status(503).json({
        success: false,
        message: 'Book model unavailable'
      });
    }

    const scope = await resolveLibraryScope(req);
    if (scope.scoped && !scope.hasLibrary) {
      return res.status(404).json({
        success: false,
        message: 'No library is assigned to your college'
      });
    }
    const libraryFilter = buildLibraryFilter(scope);

    const { id } = req.params;
    let book = null;

    if (mongoose.Types.ObjectId.isValid(id)) {
      book = await BookModel.findOne({ _id: id, ...libraryFilter }).lean();
    }

    if (!book) {
      book = await BookModel.findOne({
        ...libraryFilter,
        $or: [{ accession: id }, { barcode: id }]
      }).lean();
    }

    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Book not found'
      });
    }

    res.json({
      success: true,
      data: book
    });
  } catch (error) {
    console.error('Error fetching book detail:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve book details',
      error: error.message
    });
  }
};

/**
 * GET /api/library/categories
 * List distinct categories with book count
 */
exports.getCategories = async (req, res) => {
  try {
    const { conn } = await ensureLibraryConnection();
    if (!conn) {
      return res.json({
        success: true,
        data: []
      });
    }

    const BookModel = Book.getBookModel();
    if (!BookModel) {
      return res.json({
        success: true,
        data: []
      });
    }

    const scope = await resolveLibraryScope(req);
    if (scope.scoped && !scope.hasLibrary) {
      return res.json({
        success: true,
        data: []
      });
    }
    const libraryFilter = buildLibraryFilter(scope);

    const categories = await BookModel.aggregate([
      { $match: { ...libraryFilter, category: { $ne: null, $nin: ['', null] } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, name: '$_id', count: 1 } }
    ]);

    res.json({
      success: true,
      data: categories
    });
  } catch (error) {
    console.error('Error fetching library categories:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve categories',
      error: error.message
    });
  }
};

/**
 * GET /api/library/shelves
 * List distinct shelves
 */
exports.getShelves = async (req, res) => {
  try {
    const { conn } = await ensureLibraryConnection();
    if (!conn) {
      return res.json({
        success: true,
        data: []
      });
    }

    const BookModel = Book.getBookModel();
    if (!BookModel) {
      return res.json({
        success: true,
        data: []
      });
    }

    const scope = await resolveLibraryScope(req);
    if (scope.scoped && !scope.hasLibrary) {
      return res.json({
        success: true,
        data: []
      });
    }
    const libraryFilter = buildLibraryFilter(scope);

    const shelves = await BookModel.distinct('shelf', libraryFilter);

    res.json({
      success: true,
      data: shelves.filter(Boolean).sort()
    });
  } catch (error) {
    console.error('Error fetching library shelves:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve shelves',
      error: error.message
    });
  }
};

