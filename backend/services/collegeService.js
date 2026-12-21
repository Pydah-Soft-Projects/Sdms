const { masterPool } = require('../config/database');

let courseLetterheadTableReady = false;
let courseLetterheadInitPromise = null;

const ensureCourseLetterheadTable = async () => {
  if (courseLetterheadTableReady) return;
  if (!courseLetterheadInitPromise) {
    courseLetterheadInitPromise = masterPool
      .query(`
        CREATE TABLE IF NOT EXISTS college_course_letterheads (
          id INT AUTO_INCREMENT PRIMARY KEY,
          college_id INT NOT NULL,
          course_id INT NOT NULL,
          header_image LONGBLOB NULL,
          header_image_type VARCHAR(100) NULL,
          footer_image LONGBLOB NULL,
          footer_image_type VARCHAR(100) NULL,
          principal_signature LONGBLOB NULL,
          principal_signature_type VARCHAR(100) NULL,
          metadata JSON NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          UNIQUE KEY uniq_college_course (college_id, course_id)
        )
      `)
      .then(() => {
        courseLetterheadTableReady = true;
      })
      .catch((err) => {
        courseLetterheadInitPromise = null;
        console.warn('Could not ensure college_course_letterheads table:', err.message);
      });
  }
  await courseLetterheadInitPromise;
};

// Safely ensure website and contact columns exist on colleges table
(async () => {
  try {
    await masterPool.query('ALTER TABLE colleges ADD COLUMN website VARCHAR(255) NULL AFTER address');
    console.log('✅ Added website column to colleges table');
  } catch (_) {
    // Column already exists or table cannot be altered
  }
  try {
    await masterPool.query('ALTER TABLE colleges ADD COLUMN contact VARCHAR(20) NULL AFTER website');
    console.log('✅ Added contact column to colleges table');
  } catch (_) {
    // Column already exists or table cannot be altered
  }
  await ensureCourseLetterheadTable();
})();

/**
 * Serialize college row from database to API format
 */
const serializeCollegeRow = (row) => {
  let meta = {};
  if (row.metadata) {
    try {
      meta = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
    } catch (_) {}
  }
  return {
    id: row.id,
    name: row.name,
    code: row.code || null,
    address: row.address || null,
    website: row.website || meta?.website || null,
    contact: row.contact || meta?.contact || null,
    isActive: row.is_active === 1 || row.is_active === true,
    metadata: row.metadata ? (typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata) : null,
    header_image_url: row.header_image ? `/api/colleges/${row.id}/header-image${row.updated_at ? `?v=${new Date(row.updated_at).getTime()}` : ''}` : null,
    footer_image_url: row.footer_image ? `/api/colleges/${row.id}/footer-image${row.updated_at ? `?v=${new Date(row.updated_at).getTime()}` : ''}` : null,
    principal_signature_url: row.principal_signature ? `/api/colleges/${row.id}/principal-signature${row.updated_at ? `?v=${new Date(row.updated_at).getTime()}` : ''}` : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
};

/**
 * Fetch all colleges
 * @param {Object} options - Query options
 * @param {boolean} options.includeInactive - Include inactive colleges
 * @returns {Promise<Array>} Array of college objects
 */
const fetchColleges = async (options = {}) => {
  const { includeInactive = false } = options;

  try {
    const whereClause = includeInactive
      ? ''
      : 'WHERE is_active = 1';

    const [rows] = await masterPool.query(
      `SELECT * FROM colleges ${whereClause} ORDER BY name ASC`,
      []
    );

    const courseLetterheadsByCollege = new Map();
    try {
      await ensureCourseLetterheadTable();
      const [clRows] = await masterPool.query(
        `SELECT ccl.college_id, ccl.course_id, c.name AS course_name,
                (ccl.header_image IS NOT NULL) AS has_header_image,
                (ccl.footer_image IS NOT NULL) AS has_footer_image,
                (ccl.principal_signature IS NOT NULL) AS has_signature,
                ccl.metadata, ccl.updated_at
         FROM college_course_letterheads ccl
         LEFT JOIN courses c ON c.id = ccl.course_id
         ORDER BY c.name ASC`
      );
      for (const cl of clRows) {
        let meta = null;
        if (cl.metadata) {
          try {
            meta = typeof cl.metadata === 'string' ? JSON.parse(cl.metadata) : cl.metadata;
          } catch (_) {}
        }
        const clVq = cl.updated_at ? `?v=${new Date(cl.updated_at).getTime()}` : '';
        const entry = {
          course_id: cl.course_id,
          course_name: cl.course_name || null,
          has_header_image: Boolean(cl.has_header_image),
          has_footer_image: Boolean(cl.has_footer_image),
          has_signature: Boolean(cl.has_signature),
          has_header_content: Boolean(meta?.header_content && String(meta.header_content).trim()),
          header_image_url: cl.has_header_image ? `/api/colleges/${cl.college_id}/courses/${cl.course_id}/header-image${clVq}` : null,
          footer_image_url: cl.has_footer_image ? `/api/colleges/${cl.college_id}/courses/${cl.course_id}/footer-image${clVq}` : null,
          principal_signature_url: cl.has_signature ? `/api/colleges/${cl.college_id}/courses/${cl.course_id}/principal-signature${clVq}` : null,
          updated_at: cl.updated_at,
          metadata: meta
        };
        if (!courseLetterheadsByCollege.has(cl.college_id)) {
          courseLetterheadsByCollege.set(cl.college_id, []);
        }
        courseLetterheadsByCollege.get(cl.college_id).push(entry);
      }
    } catch (_) {}

    return rows.map((row) => ({
      ...serializeCollegeRow(row),
      course_letterheads: courseLetterheadsByCollege.get(row.id) || []
    }));
  } catch (error) {
    console.error('fetchColleges error:', error);
    throw error;
  }
};

/**
 * Fetch single college by ID
 * @param {number} collegeId - College ID
 * @returns {Promise<Object|null>} College object or null
 */
const fetchCollegeById = async (collegeId) => {
  if (!collegeId || Number.isNaN(Number(collegeId))) {
    return null;
  }

  try {
    const [rows] = await masterPool.query(
      'SELECT * FROM colleges WHERE id = ?',
      [collegeId]
    );

    if (rows.length === 0) {
      return null;
    }

    return serializeCollegeRow(rows[0]);
  } catch (error) {
    console.error('fetchCollegeById error:', error);
    throw error;
  }
};

/**
 * Validate that a college exists
 * @param {number} collegeId - College ID
 * @returns {Promise<boolean>} True if college exists
 */
const validateCollegeExists = async (collegeId) => {
  if (!collegeId || Number.isNaN(Number(collegeId))) {
    return false;
  }

  try {
    const [rows] = await masterPool.query(
      'SELECT id FROM colleges WHERE id = ? AND is_active = 1',
      [collegeId]
    );

    return rows.length > 0;
  } catch (error) {
    console.error('validateCollegeExists error:', error);
    return false;
  }
};

/**
 * Check if college name is unique
 * @param {string} name - College name
 * @param {number} excludeId - College ID to exclude from check (for updates)
 * @returns {Promise<boolean>} True if name is unique
 */
const isCollegeNameUnique = async (name, excludeId = null) => {
  try {
    let query = 'SELECT id FROM colleges WHERE LOWER(name) = LOWER(?)';
    const params = [name];

    if (excludeId) {
      query += ' AND id != ?';
      params.push(excludeId);
    }

    const [rows] = await masterPool.query(query, params);
    return rows.length === 0;
  } catch (error) {
    console.error('isCollegeNameUnique error:', error);
    return false;
  }
};

/**
 * Check if college code is unique
 * @param {string} code - College code
 * @param {number} excludeId - College ID to exclude from check (for updates)
 * @returns {Promise<boolean>} True if code is unique (or null/empty)
 */
const isCollegeCodeUnique = async (code, excludeId = null) => {
  if (!code || code.trim() === '') {
    return true; // Null/empty codes are always "unique"
  }

  try {
    let query = 'SELECT id FROM colleges WHERE code IS NOT NULL AND LOWER(code) = LOWER(?)';
    const params = [code];

    if (excludeId) {
      query += ' AND id != ?';
      params.push(excludeId);
    }

    const [rows] = await masterPool.query(query, params);
    return rows.length === 0;
  } catch (error) {
    console.error('isCollegeCodeUnique error:', error);
    return false;
  }
};

/**
 * Create a new college
 * @param {Object} collegeData - College data
 * @param {string} collegeData.name - College name (required)
 * @param {string} collegeData.code - College code (optional)
 * @param {string} collegeData.address - College address (optional)
 * @param {boolean} collegeData.isActive - Active status (default: true)
 * @param {Object} collegeData.metadata - Metadata JSON (optional)
 * @returns {Promise<Object>} Created college object
 */
const createCollege = async (collegeData) => {
  const { name, code = null, address = null, website = null, contact = null, isActive = true, metadata = null } = collegeData;

  if (!name || !name.trim()) {
    throw new Error('College name is required');
  }

  if (!code || !code.trim()) {
    throw new Error('College code is required');
  }

  // Validate uniqueness
  const nameUnique = await isCollegeNameUnique(name);
  if (!nameUnique) {
    throw new Error('College with this name already exists');
  }

  const codeUnique = await isCollegeCodeUnique(code);
  if (!codeUnique) {
    throw new Error('College with this code already exists');
  }

  let metaObj = {};
  if (metadata) {
    metaObj = typeof metadata === 'string' ? JSON.parse(metadata) : { ...metadata };
  }
  if (website && website.trim()) {
    metaObj.website = website.trim();
  }
  if (contact && contact.trim()) {
    metaObj.contact = contact.trim();
  }

  try {
    let result;
    try {
      [result] = await masterPool.query(
        `INSERT INTO colleges (name, code, address, website, contact, is_active, metadata) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          name.trim(),
          code.trim(),
          address && address.trim() ? address.trim() : null,
          website && website.trim() ? website.trim() : null,
          contact && contact.trim() ? contact.trim() : null,
          isActive ? 1 : 0,
          Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : null
        ]
      );
    } catch (insertErr) {
      // Fallback if contact or website column is not present
      try {
        [result] = await masterPool.query(
          `INSERT INTO colleges (name, code, address, website, is_active, metadata) 
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            name.trim(),
            code.trim(),
            address && address.trim() ? address.trim() : null,
            website && website.trim() ? website.trim() : null,
            isActive ? 1 : 0,
            Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : null
          ]
        );
      } catch (insertErr2) {
        [result] = await masterPool.query(
          `INSERT INTO colleges (name, code, address, is_active, metadata) 
           VALUES (?, ?, ?, ?, ?)`,
          [
            name.trim(),
            code.trim(),
            address && address.trim() ? address.trim() : null,
            isActive ? 1 : 0,
            Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : null
          ]
        );
      }
    }

    return await fetchCollegeById(result.insertId);
  } catch (error) {
    console.error('createCollege error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      if (error.message.includes('unique_college_name')) {
        throw new Error('College with this name already exists');
      }
      if (error.message.includes('unique_college_code')) {
        throw new Error('College with this code already exists');
      }
    }
    throw error;
  }
};

/**
 * Update a college
 * @param {number} collegeId - College ID
 * @param {Object} updates - Update data
 * @returns {Promise<Object>} Updated college object with studentsUpdated count
 */
const updateCollege = async (collegeId, updates) => {
  if (!collegeId || Number.isNaN(Number(collegeId))) {
    throw new Error('Invalid college ID');
  }

  // Check if college exists
  const existing = await fetchCollegeById(collegeId);
  if (!existing) {
    throw new Error('College not found');
  }

  const oldCollegeName = existing.name;
  const updateFields = [];
  const updateValues = [];
  let newCollegeName = null;

  // Handle name update
  if (updates.name !== undefined) {
    if (!updates.name || !updates.name.trim()) {
      throw new Error('College name cannot be empty');
    }
    const nameUnique = await isCollegeNameUnique(updates.name, collegeId);
    if (!nameUnique) {
      throw new Error('College with this name already exists');
    }
    newCollegeName = updates.name.trim();
    updateFields.push('name = ?');
    updateValues.push(newCollegeName);
  }

  // Handle address update
  if (updates.address !== undefined) {
    updateFields.push('address = ?');
    updateValues.push(updates.address && updates.address.trim() ? updates.address.trim() : null);
  }

  // Handle website update
  if (updates.website !== undefined) {
    updateFields.push('website = ?');
    updateValues.push(updates.website && updates.website.trim() ? updates.website.trim() : null);
  }

  // Handle contact update
  if (updates.contact !== undefined) {
    updateFields.push('contact = ?');
    updateValues.push(updates.contact && updates.contact.trim() ? updates.contact.trim() : null);
  }

  // Handle code update
  if (updates.code !== undefined) {
    if (updates.code && updates.code.trim()) {
      const codeUnique = await isCollegeCodeUnique(updates.code, collegeId);
      if (!codeUnique) {
        throw new Error('College with this code already exists');
      }
      updateFields.push('code = ?');
      updateValues.push(updates.code.trim());
    } else {
      updateFields.push('code = NULL');
    }
  }

  // Handle isActive update
  if (updates.isActive !== undefined) {
    updateFields.push('is_active = ?');
    updateValues.push(updates.isActive ? 1 : 0);
  }

  // Handle metadata & website/contact sync in metadata
  let metaObj = null;
  if (updates.metadata !== undefined) {
    metaObj = updates.metadata ? (typeof updates.metadata === 'string' ? JSON.parse(updates.metadata) : { ...updates.metadata }) : {};
  } else if (existing.metadata) {
    metaObj = typeof existing.metadata === 'string' ? JSON.parse(existing.metadata) : { ...existing.metadata };
  }

  if (updates.website !== undefined) {
    metaObj = metaObj || {};
    if (updates.website && updates.website.trim()) {
      metaObj.website = updates.website.trim();
    } else {
      delete metaObj.website;
    }
  }

  if (updates.contact !== undefined) {
    metaObj = metaObj || {};
    if (updates.contact && updates.contact.trim()) {
      metaObj.contact = updates.contact.trim();
    } else {
      delete metaObj.contact;
    }
  }

  if (metaObj !== null || updates.metadata !== undefined) {
    updateFields.push('metadata = ?');
    updateValues.push(metaObj && Object.keys(metaObj).length > 0 ? JSON.stringify(metaObj) : null);
  }

  if (updateFields.length === 0) {
    return { ...existing, studentsUpdated: 0 }; // No updates
  }

  updateValues.push(collegeId);

  try {
    // Update college (with fallback if website or contact column is missing)
    try {
      await masterPool.query(
        `UPDATE colleges SET ${updateFields.join(', ')} WHERE id = ?`,
        updateValues
      );
    } catch (queryErr) {
      if (queryErr.code === 'ER_BAD_FIELD_ERROR') {
        const fallbackFields = [];
        const fallbackValues = [];
        updateFields.forEach((field, idx) => {
          if (queryErr.message.includes('website') && field.startsWith('website =')) return;
          if (queryErr.message.includes('contact') && field.startsWith('contact =')) return;
          fallbackFields.push(field);
          fallbackValues.push(updateValues[idx]);
        });
        fallbackValues.push(collegeId);
        if (fallbackFields.length > 0) {
          await masterPool.query(
            `UPDATE colleges SET ${fallbackFields.join(', ')} WHERE id = ?`,
            fallbackValues
          );
        }
      } else {
        throw queryErr;
      }
    }

    // If college name was changed, cascade update to students table
    let studentsUpdated = 0;
    if (newCollegeName && newCollegeName !== oldCollegeName) {
      const [updateResult] = await masterPool.query(
        `UPDATE students SET college = ?, updated_at = CURRENT_TIMESTAMP WHERE college = ?`,
        [newCollegeName, oldCollegeName]
      );
      studentsUpdated = updateResult.affectedRows || 0;
      console.log(`College rename cascade: Updated ${studentsUpdated} students from "${oldCollegeName}" to "${newCollegeName}"`);
    }

    const updatedCollege = await fetchCollegeById(collegeId);
    return { ...updatedCollege, studentsUpdated };
  } catch (error) {
    console.error('updateCollege error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      if (error.message.includes('unique_college_name')) {
        throw new Error('College with this name already exists');
      }
      if (error.message.includes('unique_college_code')) {
        throw new Error('College with this code already exists');
      }
    }
    throw error;
  }
};

/**
 * Delete a college (soft delete by default)
 * @param {number} collegeId - College ID
 * @param {Object} options - Delete options
 * @param {boolean} options.hard - Hard delete (default: false)
 * @returns {Promise<boolean>} Success status
 */
const deleteCollege = async (collegeId, options = {}) => {
  const { hard = false, cascade = false } = options;

  if (!collegeId || Number.isNaN(Number(collegeId))) {
    throw new Error('Invalid college ID');
  }

  // Check if college exists
  const existing = await fetchCollegeById(collegeId);
  if (!existing) {
    throw new Error('College not found');
  }

  const connection = await masterPool.getConnection();

  try {
    await connection.beginTransaction();

    let deletedStudents = 0;
    let deletedBranches = 0;
    let deletedCourses = 0;

    if (cascade) {
      // Get college name for student deletion
      const collegeName = existing.name;

      // Get all courses for this college
      const [courses] = await connection.query(
        'SELECT id, name FROM courses WHERE college_id = ?',
        [collegeId]
      );

      deletedCourses = courses.length;

      // For each course, delete branches and students
      for (const course of courses) {
        // Get all branches for this course
        const [branches] = await connection.query(
          'SELECT id, name FROM course_branches WHERE course_id = ?',
          [course.id]
        );

        deletedBranches += branches.length;

        // Delete students for each branch
        for (const branch of branches) {
          const [studentResult] = await connection.query(
            'DELETE FROM students WHERE course = ? AND branch = ?',
            [course.name, branch.name]
          );
          deletedStudents += studentResult.affectedRows;
        }

        // Delete branches
        await connection.query(
          'DELETE FROM course_branches WHERE course_id = ?',
          [course.id]
        );

        // Delete students by course (in case branch matching didn't catch all)
        const [courseStudentResult] = await connection.query(
          'DELETE FROM students WHERE course = ? AND college = ?',
          [course.name, collegeName]
        );
        deletedStudents += courseStudentResult.affectedRows;
      }

      // Delete all courses for this college
      await connection.query(
        'DELETE FROM courses WHERE college_id = ?',
        [collegeId]
      );

      // Delete all students by college name
      const [collegeStudentResult] = await connection.query(
        'DELETE FROM students WHERE college = ?',
        [collegeName]
      );
      deletedStudents += collegeStudentResult.affectedRows;
    } else {
      // Non-cascade: Check if college has courses
      const [courseRows] = await connection.query(
        'SELECT COUNT(*) as count FROM courses WHERE college_id = ?',
        [collegeId]
      );

      if (courseRows[0].count > 0) {
        await connection.rollback();
        throw new Error('Cannot delete college: it still has courses assigned. Please reassign or delete courses first.');
      }
    }

    // Delete the college
    if (hard || cascade) {
      await connection.query('DELETE FROM colleges WHERE id = ?', [collegeId]);
    } else {
      await connection.query('UPDATE colleges SET is_active = 0 WHERE id = ?', [collegeId]);
    }

    await connection.commit();

    return {
      success: true,
      deletedStudents,
      deletedBranches,
      deletedCourses
    };
  } catch (error) {
    await connection.rollback();
    console.error('deleteCollege error:', error);
    throw error;
  } finally {
    connection.release();
  }
};

/**
 * Get all courses for a college
 * @param {number} collegeId - College ID
 * @param {Object} options - Query options
 * @param {boolean} options.includeInactive - Include inactive courses
 * @returns {Promise<Array>} Array of course objects
 */
const getCollegeCourses = async (collegeId, options = {}) => {
  const { includeInactive = false } = options;

  if (!collegeId || Number.isNaN(Number(collegeId))) {
    return [];
  }

  try {
    const whereClause = includeInactive
      ? 'WHERE college_id = ?'
      : 'WHERE college_id = ? AND is_active = 1';

    const [rows] = await masterPool.query(
      `SELECT * FROM courses ${whereClause} ORDER BY name ASC`,
      [collegeId]
    );

    // Format courses (similar to courseController)
    const { formatCourse } = require('../controllers/courseController');
    const courses = [];

    for (const courseRow of rows) {
      // Fetch branches for this course
      const [branchRows] = await masterPool.query(
        'SELECT * FROM course_branches WHERE course_id = ? ORDER BY name ASC',
        [courseRow.id]
      );

      courses.push(formatCourse(courseRow, branchRows));
    }

    return courses;
  } catch (error) {
    console.error('getCollegeCourses error:', error);
    throw error;
  }
};

const serializeCourseLetterheadRow = (row) => {
  let meta = null;
  if (row.metadata) {
    try {
      meta = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata;
    } catch (_) {}
  }
  const hasHeaderImg = Boolean(row.has_header_image ?? row.header_image);
  const hasFooterImg = Boolean(row.has_footer_image ?? row.footer_image);
  const hasSigImg = Boolean(row.has_signature ?? row.principal_signature);
  const vq = row.updated_at ? `?v=${new Date(row.updated_at).getTime()}` : '';
  return {
    id: row.id,
    college_id: row.college_id,
    course_id: row.course_id,
    course_name: row.course_name || null,
    metadata: meta,
    has_header_image: hasHeaderImg,
    has_footer_image: hasFooterImg,
    has_signature: hasSigImg,
    has_header_content: Boolean(meta?.header_content && String(meta.header_content).trim()),
    header_image_url: hasHeaderImg ? `/api/colleges/${row.college_id}/courses/${row.course_id}/header-image${vq}` : null,
    footer_image_url: hasFooterImg ? `/api/colleges/${row.college_id}/courses/${row.course_id}/footer-image${vq}` : null,
    principal_signature_url: hasSigImg ? `/api/colleges/${row.college_id}/courses/${row.course_id}/principal-signature${vq}` : null,
    updated_at: row.updated_at
  };
};

const fetchCourseLetterheadsByCollege = async (collegeId) => {
  await ensureCourseLetterheadTable();
  const [rows] = await masterPool.query(
    `SELECT ccl.id, ccl.college_id, ccl.course_id, c.name AS course_name,
            (ccl.header_image IS NOT NULL) AS has_header_image,
            (ccl.footer_image IS NOT NULL) AS has_footer_image,
            (ccl.principal_signature IS NOT NULL) AS has_signature,
            ccl.metadata, ccl.updated_at
     FROM college_course_letterheads ccl
     LEFT JOIN courses c ON c.id = ccl.course_id
     WHERE ccl.college_id = ?
     ORDER BY c.name ASC`,
    [collegeId]
  );
  return rows.map(serializeCourseLetterheadRow);
};

const fetchCourseLetterhead = async (collegeId, courseId, includeBlobs = false) => {
  await ensureCourseLetterheadTable();
  const selectCols = includeBlobs
    ? 'ccl.*, c.name AS course_name'
    : `ccl.id, ccl.college_id, ccl.course_id, c.name AS course_name,
       (ccl.header_image IS NOT NULL) AS has_header_image,
       (ccl.footer_image IS NOT NULL) AS has_footer_image,
       (ccl.principal_signature IS NOT NULL) AS has_signature,
       ccl.metadata, ccl.updated_at`;
  const [rows] = await masterPool.query(
    `SELECT ${selectCols}
     FROM college_course_letterheads ccl
     LEFT JOIN courses c ON c.id = ccl.course_id
     WHERE ccl.college_id = ? AND ccl.course_id = ?
     LIMIT 1`,
    [collegeId, courseId]
  );
  if (!rows.length) return null;
  if (includeBlobs) return rows[0];
  return serializeCourseLetterheadRow(rows[0]);
};

const upsertCourseLetterheadMetadata = async (collegeId, courseId, metadata) => {
  await ensureCourseLetterheadTable();
  const metaStr = metadata ? JSON.stringify(metadata) : null;
  await masterPool.execute(
    `INSERT INTO college_course_letterheads (college_id, course_id, metadata)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE metadata = VALUES(metadata)`,
    [collegeId, courseId, metaStr]
  );
  return fetchCourseLetterhead(collegeId, courseId);
};

const updateCourseLetterheadAsset = async (collegeId, courseId, fieldPrefix, buffer, mimeType) => {
  await ensureCourseLetterheadTable();
  const allowed = new Set(['header_image', 'footer_image', 'principal_signature']);
  if (!allowed.has(fieldPrefix)) {
    throw new Error('Invalid asset field');
  }
  const typeCol = `${fieldPrefix}_type`;
  if (buffer) {
    await masterPool.execute(
      `INSERT INTO college_course_letterheads (college_id, course_id, ${fieldPrefix}, ${typeCol})
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE ${fieldPrefix} = VALUES(${fieldPrefix}), ${typeCol} = VALUES(${typeCol}), updated_at = CURRENT_TIMESTAMP`,
      [collegeId, courseId, buffer, mimeType]
    );
  } else {
    await masterPool.execute(
      `UPDATE college_course_letterheads SET ${fieldPrefix} = NULL, ${typeCol} = NULL, updated_at = CURRENT_TIMESTAMP WHERE college_id = ? AND course_id = ?`,
      [collegeId, courseId]
    );
  }
  return fetchCourseLetterhead(collegeId, courseId);
};

const deleteCourseLetterhead = async (collegeId, courseId) => {
  await ensureCourseLetterheadTable();
  await masterPool.execute(
    'DELETE FROM college_course_letterheads WHERE college_id = ? AND course_id = ?',
    [collegeId, courseId]
  );
  return true;
};

const resolveCourseIdForCollege = async (collegeId, courseIdOrName) => {
  if (!collegeId || !courseIdOrName) return null;
  const raw = String(courseIdOrName).trim();
  if (!raw) return null;
  if (/^\d+$/.test(raw)) {
    return parseInt(raw, 10);
  }
  const [rows] = await masterPool.query(
    `SELECT id FROM courses
     WHERE college_id = ? AND LOWER(TRIM(name)) = LOWER(?)
     LIMIT 1`,
    [collegeId, raw]
  );
  return rows.length > 0 ? rows[0].id : null;
};

const applyCourseLetterheadOverride = async (collegeDetails, collegeId, courseIdOrName) => {
  if (!collegeDetails || !collegeId || !courseIdOrName) return collegeDetails;
  try {
    const resolvedCourseId = await resolveCourseIdForCollege(collegeId, courseIdOrName);
    if (!resolvedCourseId) return collegeDetails;
    const row = await fetchCourseLetterhead(collegeId, resolvedCourseId, true);
    if (!row) return collegeDetails;

    const updated = { ...collegeDetails };
    if (row.metadata) {
      let courseMeta = row.metadata;
      if (typeof courseMeta === 'string') {
        try {
          courseMeta = JSON.parse(courseMeta);
        } catch (_) {
          courseMeta = null;
        }
      }
      if (courseMeta && typeof courseMeta === 'object') {
        updated.metadata = { ...(updated.metadata || {}), ...courseMeta };
        if (courseMeta.header_content && String(courseMeta.header_content).trim()) {
          updated.header_content = courseMeta.header_content;
          updated.has_course_header_content = true;
        }
        if (courseMeta.header_config) {
          updated.header_config = courseMeta.header_config;
        }
      }
    }

    if (row.header_image) {
      updated.header_image = row.header_image;
      updated.header_image_type = row.header_image_type;
      updated.header_image_url = `/api/colleges/${collegeId}/courses/${resolvedCourseId}/header-image`;
      updated.has_course_header_image = true;
    }
    if (row.footer_image) {
      updated.footer_image = row.footer_image;
      updated.footer_image_type = row.footer_image_type;
      updated.footer_image_url = `/api/colleges/${collegeId}/courses/${resolvedCourseId}/footer-image`;
      updated.has_course_footer_image = true;
    }
    if (row.principal_signature) {
      updated.principal_signature = row.principal_signature;
      updated.principal_signature_type = row.principal_signature_type;
    }

    return updated;
  } catch (err) {
    console.warn('applyCourseLetterheadOverride warning:', err.message);
    return collegeDetails;
  }
};

module.exports = {
  fetchColleges,
  fetchCollegeById,
  validateCollegeExists,
  isCollegeNameUnique,
  isCollegeCodeUnique,
  createCollege,
  updateCollege,
  deleteCollege,
  getCollegeCourses,
  fetchCourseLetterheadsByCollege,
  fetchCourseLetterhead,
  upsertCourseLetterheadMetadata,
  updateCourseLetterheadAsset,
  deleteCourseLetterhead,
  applyCourseLetterheadOverride
};

