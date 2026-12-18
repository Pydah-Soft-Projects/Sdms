const mongoose = require('mongoose');
const Book = require('../models/Book');
const Library = require('../models/Library');
const { masterPool } = require('../config/database');
const { getLibraryConnection } = require('../config/mongoConfig');
const { masterPool } = require('../config/database');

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

const escapeRegex = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const BORROWER_QUERY_FIELDS = [
  'admission_number',
  'admissionNumber',
  'admission_no',
  'admissionNo',
  'pin_no',
  'pinNo',
  'pin',
  'roll_number',
  'rollNumber',
  'roll_no',
  'student_id',
  'studentId',
  'borrower_id',
  'borrowerId',
  'member_id',
  'memberId',
  'user_id',
  'userId',
  'reg_no',
  'regNo',
  'issued_to',
  'issuedTo',
  'student.admission_number',
  'student.admissionNumber',
  'student.pin_no',
  'student.pinNo',
  'student.id',
  'borrower.admission_number',
  'borrower.pin_no',
  'borrower.id',
  'member.admission_number',
  'member.pin_no',
  'member.id'
];

const COPIES_BORROWER_FIELDS = [
  'copies_detail.admission_number',
  'copies_detail.admissionNumber',
  'copies_detail.pin_no',
  'copies_detail.pinNo',
  'copies_detail.student_id',
  'copies_detail.studentId',
  'copies_detail.borrower_id',
  'copies_detail.borrowerId',
  'copies_detail.issued_to',
  'copies_detail.issuedTo'
];

/**
 * Resolve all known identifiers (id, admission_number, pin_no, roll_number) for the authenticated student.
 * Students and parents are strictly scoped to their own identity from JWT.
 */
const resolveStudentLibraryIdentifiers = async (req) => {
  const user = req.user || {};
  const role = String(user.role || '').toLowerCase();
  const isStudentOrParent = role === 'student' || role === 'parent';

  const rawSeeds = new Set();
  const addSeed = (val) => {
    if (val === undefined || val === null) return;
    const str = String(val).trim();
    if (str) rawSeeds.add(str);
  };

  if (isStudentOrParent) {
    addSeed(user.studentId);
    addSeed(user.id);
    addSeed(user.admissionNumber);
    addSeed(user.admission_number);
    addSeed(user.pinNo);
    addSeed(user.pin_no);
    addSeed(user.rollNumber);
    addSeed(user.roll_number);
  } else {
    addSeed(req.query?.student_id);
    addSeed(req.query?.studentId);
    addSeed(req.query?.admission_number);
    addSeed(req.query?.admissionNumber);
    addSeed(req.query?.pin_no);
    addSeed(req.query?.pinNo);
    addSeed(req.query?.roll_number);
  }

  const seedList = Array.from(rawSeeds);
  if (seedList.length === 0) {
    return { rawIdentifiers: [], matchValues: [] };
  }

  const numericId = seedList.find((v) => /^\d+$/.test(v));
  const stringId = seedList.find((v) => !/^\d+$/.test(v));

  try {
    const [rows] = await masterPool.query(
      `SELECT id, admission_number, pin_no
       FROM students
       WHERE id = ? OR admission_number = ? OR pin_no = ?
       LIMIT 1`,
      [numericId ? Number(numericId) : -1, stringId || seedList[0], stringId || seedList[0]]
    );

    if (rows && rows.length > 0) {
      const s = rows[0];
      addSeed(s.id);
      addSeed(s.admission_number);
      addSeed(s.pin_no);

      try {
        const [rollRows] = await masterPool.query(
          'SELECT roll_number FROM student_roll_numbers WHERE student_id = ? LIMIT 1',
          [s.id]
        );
        if (rollRows && rollRows.length > 0) {
          addSeed(rollRows[0].roll_number);
        }
      } catch (_) {}
    }
  } catch (err) {
    console.warn('⚠️ [Library] Student identifier lookup warning:', err.message);
  }

  const matchValues = [];
  for (const val of rawSeeds) {
    matchValues.push(val);
    if (/^\d+$/.test(val)) {
      matchValues.push(Number(val));
    } else {
      matchValues.push(new RegExp(`^${escapeRegex(val)}$`, 'i'));
    }
  }

  return { rawIdentifiers: Array.from(rawSeeds), matchValues };
};

const extractHistoryStatus = (doc) => {
  if (doc.returned_at || doc.returnedAt || doc.return_date || doc.returnDate || doc.returned_on) {
    return 'Returned';
  }
  const rawStatus = String(doc.status || doc.transaction_status || doc.state || '').trim();
  if (rawStatus) {
    const lower = rawStatus.toLowerCase();
    if (lower.includes('return')) return 'Returned';
    if (lower.includes('overdue')) return 'Overdue';
    if (lower.includes('issue') || lower.includes('borrow') || lower.includes('active') || lower.includes('taken')) {
      return 'Issued';
    }
    return rawStatus;
  }
  const due = doc.due_date || doc.dueDate || doc.expected_return_date;
  if (due && new Date(due).getTime() < Date.now()) {
    return 'Overdue';
  }
  return 'Issued';
};

/**
 * GET /api/library/my-history
 * List books taken/borrowed by the authenticated student only
 */
exports.getStudentBookHistory = async (req, res) => {
  try {
    const resolved = await resolveStudentLibraryIdentifiers(req);
    const matchValues = resolved?.matchValues || [];
    const rawIdentifiers = resolved?.rawIdentifiers || [];

    if (matchValues.length === 0) {
      return res.json({
        success: true,
        isConnected: true,
        data: { history: [] }
      });
    }

    const conn = await ensureLibraryConnection();
    if (!conn || !conn.db) {
      return res.json({
        success: true,
        isConnected: false,
        message: 'Library database connection is not configured in .env (LIBRARY_MONGO_URI)',
        data: { history: [] }
      });
    }

    const collections = await conn.db.listCollections().toArray();
    const candidateCollections = collections
      .map((c) => c.name)
      .filter((name) => name && name !== 'books' && /transact|issue|borrow|circulat|history|lend|student_book/i.test(name));

    const borrowerOr = BORROWER_QUERY_FIELDS.map((field) => ({
      [field]: { $in: matchValues }
    }));

    const rawRecords = [];

    for (const colName of candidateCollections) {
      try {
        const docs = await conn.db
          .collection(colName)
          .find({ $or: borrowerOr })
          .limit(200)
          .toArray();
        docs.forEach((d) => rawRecords.push({ ...d, _sourceCollection: colName }));
      } catch (colErr) {
        console.warn(`⚠️ [Library] Failed querying collection ${colName}:`, colErr.message);
      }
    }

    // Also inspect books / copies_detail in case issued student identifiers are embedded directly on copies
    const BookModel = Book.getBookModel();
    if (BookModel) {
      try {
        const copyOr = [
          ...BORROWER_QUERY_FIELDS.map((field) => ({ [field]: { $in: matchValues } })),
          ...COPIES_BORROWER_FIELDS.map((field) => ({ [field]: { $in: matchValues } }))
        ];
        const matchingBooks = await BookModel.find({ $or: copyOr }).limit(100).lean();
        const idSetLower = new Set(rawIdentifiers.map((v) => v.toLowerCase()));

        for (const bk of matchingBooks) {
          if (Array.isArray(bk.copies_detail) && bk.copies_detail.length > 0) {
            const matchedCopies = bk.copies_detail.filter((c) => {
              const vals = [
                c.admission_number, c.admissionNumber, c.pin_no, c.pinNo,
                c.student_id, c.studentId, c.borrower_id, c.borrowerId,
                c.issued_to, c.issuedTo
              ];
              return vals.some((v) => v !== undefined && v !== null && idSetLower.has(String(v).trim().toLowerCase()));
            });
            if (matchedCopies.length > 0) {
              matchedCopies.forEach((copy) => {
                rawRecords.push({
                  ...bk,
                  ...copy,
                  book_id: bk._id,
                  title: bk.title,
                  author: bk.author,
                  category: bk.category,
                  shelf: bk.shelf,
                  publisher: bk.publisher,
                  edition: bk.edition,
                  accession: copy.accession || bk.accession,
                  barcode: copy.barcode || bk.barcode,
                  _id: `${bk._id}_${copy.copy_number || copy.serial_no || copy.accession || 'copy'}`
                });
              });
              continue;
            }
          }

          rawRecords.push(bk);
        }
      } catch (bkErr) {
        console.warn('⚠️ [Library] Embedded copy borrower lookup warning:', bkErr.message);
      }
    }

    // Enrich missing book metadata from the books collection when transactions reference book_id/accession/barcode
    const bookLookupIds = [];
    const bookLookupAccessions = [];
    const bookLookupBarcodes = [];

    for (const rec of rawRecords) {
      if (!rec.title) {
        const refId = rec.book_id || rec.bookId || (rec.book && typeof rec.book === 'object' ? rec.book._id : rec.book);
        if (refId && mongoose.Types.ObjectId.isValid(refId)) {
          bookLookupIds.push(new mongoose.Types.ObjectId(refId));
        }
        if (rec.accession) bookLookupAccessions.push(String(rec.accession));
        if (rec.barcode) bookLookupBarcodes.push(String(rec.barcode));
      }
    }

    const bookById = new Map();
    const bookByAccession = new Map();
    const bookByBarcode = new Map();

    if (BookModel && (bookLookupIds.length || bookLookupAccessions.length || bookLookupBarcodes.length)) {
      const lookupOr = [];
      if (bookLookupIds.length) lookupOr.push({ _id: { $in: bookLookupIds } });
      if (bookLookupAccessions.length) lookupOr.push({ accession: { $in: bookLookupAccessions } });
      if (bookLookupBarcodes.length) lookupOr.push({ barcode: { $in: bookLookupBarcodes } });

      try {
        const refBooks = await BookModel.find({ $or: lookupOr }).lean();
        for (const b of refBooks) {
          bookById.set(String(b._id), b);
          if (b.accession) bookByAccession.set(String(b.accession), b);
          if (b.barcode) bookByBarcode.set(String(b.barcode), b);
        }
      } catch (_) {}
    }

    const history = rawRecords
      .map((rec) => {
        const nestedBook = rec.book && typeof rec.book === 'object' ? rec.book : null;
        const refId = rec.book_id || rec.bookId || nestedBook?._id || (typeof rec.book === 'string' ? rec.book : null);
        const linkedBook =
          (refId && bookById.get(String(refId))) ||
          (rec.accession && bookByAccession.get(String(rec.accession))) ||
          (rec.barcode && bookByBarcode.get(String(rec.barcode))) ||
          nestedBook ||
          {};

        const title = rec.title || rec.book_title || rec.bookTitle || linkedBook.title || 'Library Book';
        const author = rec.author || rec.book_author || rec.bookAuthor || linkedBook.author || 'Central Library';
        const issuedAt =
          rec.issued_at ||
          rec.issuedAt ||
          rec.issue_date ||
          rec.issueDate ||
          rec.borrowed_at ||
          rec.borrowedAt ||
          rec.borrow_date ||
          rec.borrowDate ||
          rec.taken_at ||
          rec.takenAt ||
          rec.created_at ||
          rec.createdAt ||
          null;
        const dueDate =
          rec.due_date ||
          rec.dueDate ||
          rec.expected_return_date ||
          rec.expectedReturnDate ||
          null;
        const returnedAt =
          rec.returned_at ||
          rec.returnedAt ||
          rec.return_date ||
          rec.returnDate ||
          rec.returned_on ||
          null;

        return {
          _id: String(rec._id || rec.id || `${title}_${issuedAt || ''}`),
          id: String(rec.id || rec._id || `${title}_${issuedAt || ''}`),
          title,
          author,
          category: rec.category || linkedBook.category || 'General',
          shelf: rec.shelf || linkedBook.shelf || '',
          accession: rec.accession || linkedBook.accession || '',
          barcode: rec.barcode || linkedBook.barcode || '',
          isbn: rec.isbn || linkedBook.isbn || '',
          publisher: rec.publisher || linkedBook.publisher || '',
          edition: rec.edition || linkedBook.edition || '',
          status: extractHistoryStatus(rec),
          issuedAt,
          dueDate,
          returnedAt,
          fine: rec.fine ?? rec.fine_amount ?? 0
        };
      })
      .sort((a, b) => {
        const timeA = a.issuedAt ? new Date(a.issuedAt).getTime() : 0;
        const timeB = b.issuedAt ? new Date(b.issuedAt).getTime() : 0;
        return timeB - timeA;
      });

    return res.json({
      success: true,
      isConnected: true,
      data: { history }
    });
  } catch (error) {
    console.error('Error fetching student book history:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve student books history',
      error: error.message
    });
  }
};

