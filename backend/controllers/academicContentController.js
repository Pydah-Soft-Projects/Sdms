/**
 * Academic Content Controller (Pydah v2.0)
 * Notes, assignments, tests - list/create/update/delete; student submissions.
 */

const jwt = require('jsonwebtoken');
const http = require('http');
const https = require('https');
const path = require('path');
const fs = require('fs');
const { masterPool, academicPool } = require('../config/database');

function buildScopeCondition(scope) {
  if (!scope || scope.unrestricted) return { condition: '1=1', params: [] };
  const parts = [];
  const params = [];
  if (scope.collegeIds?.length) { parts.push('ac.college_id IN (?)'); params.push(scope.collegeIds); }
  if (!scope.allCourses && scope.courseIds?.length) { parts.push('(ac.course_id IS NULL OR ac.course_id IN (?))'); params.push(scope.courseIds); }
  if (!scope.allBranches && scope.branchIds?.length) { parts.push('(ac.branch_id IS NULL OR ac.branch_id IN (?))'); params.push(scope.branchIds); }
  if (parts.length === 0) return { condition: '1=1', params: [] };
  return { condition: parts.join(' AND '), params };
}

async function resolveStudentId(user) {
  if (!user) return null;
  const identity = user.admission_number || user.admissionNumber || user.pin_no || user.pinNo || user.studentId || user.id;
  if (!identity) return null;
  const [rows] = await masterPool.query(
    `SELECT id FROM students
     WHERE id = ? OR admission_number = ? OR admission_no = ? OR pin_no = ?
     LIMIT 1`,
    [identity, identity, identity, identity]
  );
  return rows?.[0]?.id || null;
}

exports.list = async (req, res) => {
  try {
    const { type, college_id, course_id, subject_id, student_id } = req.query;
    const scope = req.userScope || {};
    const { condition, params } = buildScopeCondition(scope);
    let sql = `SELECT ac.id, ac.type, ac.title, ac.description, ac.file_url, ac.subject_id, ac.college_id, ac.course_id, ac.branch_id,
               ac.posted_by, ac.due_date, ac.max_marks, ac.is_published, ac.created_at,
               s.name AS subject_name
               FROM academic_content ac
               LEFT JOIN subjects s ON s.id = ac.subject_id
               WHERE ac.is_published = 1 AND (${condition})`;
    const queryParams = [...(params || [])];
    if (type) { sql += ' AND ac.type = ?'; queryParams.push(type); }
    if (college_id) { sql += ' AND ac.college_id = ?'; queryParams.push(college_id); }
    if (course_id) { sql += ' AND ac.course_id = ?'; queryParams.push(course_id); }
    if (subject_id) { sql += ' AND ac.subject_id = ?'; queryParams.push(subject_id); }
    sql += ' ORDER BY ac.due_date IS NULL ASC, ac.due_date ASC, ac.created_at DESC';

    const [rows] = await masterPool.query(sql, queryParams);
    let data = rows || [];

    const isStudent = String(req.user?.role || '').toLowerCase() === 'student';
    const submissionStudentId = isStudent ? await resolveStudentId(req.user) : student_id;
    if (submissionStudentId) {
      const [subs] = await masterPool.query(
        'SELECT content_id, file_url, marks, max_marks, submitted_at FROM content_submissions WHERE student_id = ?',
        [submissionStudentId]
      );
      const byContent = {};
      subs.forEach((r) => { byContent[r.content_id] = r; });
      data = data.map((r) => ({ ...r, submission: byContent[r.id] || null }));
    }

    let subjectsList = [];

    // Also fetch uploaded study materials & student's subjects from Academic Portal
    if (!type || type === 'note' || type === 'material') {
      let branchId = req.query.branch_id || req.user?.branch_id || req.user?.branchId || null;
      let branchName = req.query.branch || req.user?.branch || req.user?.branch_name || null;
      let year = req.query.year || req.user?.current_year || req.user?.year || null;
      let semester = req.query.semester || req.user?.current_semester || req.user?.semester || null;
      let section = req.query.section || req.user?.section || null;
      let studentNumericId = student_id || req.user?.studentId || null;

      if (req.user && (!branchId || !year || !semester || !studentNumericId)) {
        const lookupVal =
          req.user.studentId ||
          req.user.admission_number ||
          req.user.admissionNumber ||
          req.user.pin_no ||
          req.user.pinNo ||
          req.user.id ||
          req.user.username;
        if (lookupVal) {
          try {
            const [students] = await masterPool.query(
              `SELECT s.id, s.branch_id, s.branch, s.current_year, s.current_semester, s.section, cb.id AS resolved_branch_id
               FROM students s
               LEFT JOIN course_branches cb ON (cb.name = s.branch OR cb.code = s.branch)
               WHERE s.id = ? OR s.pin_no = ? OR s.admission_number = ? OR s.admission_no = ? LIMIT 1`,
              [lookupVal, lookupVal, lookupVal, lookupVal]
            );
            if (students && students.length > 0) {
              studentNumericId = studentNumericId || students[0].id;
              branchId = branchId || students[0].branch_id || students[0].resolved_branch_id;
              branchName = branchName || students[0].branch;
              year = year || students[0].current_year;
              semester = semester || students[0].current_semester;
              section = section || students[0].section;
            }
          } catch (stErr) {}
        }
      }

      if (!branchId && branchName) {
        try {
          const [bRows] = await masterPool.query(
            'SELECT id FROM course_branches WHERE name = ? OR code = ? LIMIT 1',
            [branchName, branchName]
          );
          if (bRows && bRows.length > 0) branchId = bRows[0].id;
        } catch (bErr) {}
      }

      // 1. Resolve all subjects the student has (Academic Portal timetable first, then SDMS subjects fallback)
      if (process.env.ACADEMIC_DB_HOST && branchId && year && semester) {
        try {
          let plans = [];
          if (section) {
            [plans] = await academicPool.query(
              `SELECT id FROM ap_timetable_plans
               WHERE branch_id = ? AND year_of_study = ? AND semester_number = ? AND section_name = ?
               ORDER BY (status = 'published') DESC, version_no DESC, id DESC LIMIT 1`,
              [branchId, year, semester, section]
            );
          }
          if (!plans || plans.length === 0) {
            [plans] = await academicPool.query(
              `SELECT id FROM ap_timetable_plans
               WHERE branch_id = ? AND year_of_study = ? AND semester_number = ?
               ORDER BY (status = 'published') DESC, version_no DESC, id DESC LIMIT 1`,
              [branchId, year, semester]
            );
          }
          if (plans && plans.length > 0) {
            const [apSubjRows] = await academicPool.query(
              `SELECT DISTINCT e.subject_id, e.subject_code, e.subject_name, e.entry_type, e.student_ids
               FROM ap_timetable_entries e
               WHERE e.plan_id = ? AND (e.subject_id IS NOT NULL OR (e.subject_name IS NOT NULL AND e.subject_name != ''))`,
              [plans[0].id]
            );
            const subjSeen = new Set();
            for (const r of apSubjRows || []) {
              if (studentNumericId && r.student_ids) {
                try {
                  const sids = typeof r.student_ids === 'string' ? JSON.parse(r.student_ids) : r.student_ids;
                  if (Array.isArray(sids) && !sids.includes(Number(studentNumericId))) continue;
                } catch (e) {}
              }
              const cleanName = String(r.subject_name || '').replace(/^"+|"+$/g, '').trim();
              const cleanCode = String(r.subject_code || '').trim();
              if (!cleanName) continue;
              const dedupKey = cleanCode ? `${cleanCode.toUpperCase()}::${cleanName.toLowerCase()}` : cleanName.toLowerCase();
              if (!subjSeen.has(dedupKey)) {
                subjSeen.add(dedupKey);
                subjectsList.push({
                  subject_id: r.subject_id || null,
                  subject_code: cleanCode,
                  subject_name: cleanName,
                  subject_type: r.entry_type || 'theory'
                });
              }
            }
          }
        } catch (apSubjErr) {
          console.warn('Academic Portal subjects fetch warning:', apSubjErr.message);
        }
      }

      if (subjectsList.length === 0 && branchId && year && semester) {
        try {
          const [masterSubjs] = await masterPool.query(
            `SELECT id AS subject_id, code AS subject_code, name AS subject_name, subject_type
             FROM subjects
             WHERE branch_id = ? AND year_of_study = ? AND semester_number = ? AND is_active = 1
             ORDER BY subject_order ASC, name ASC`,
            [branchId, year, semester]
          );
          subjectsList = (masterSubjs || []).map((s) => ({
            subject_id: s.subject_id,
            subject_code: String(s.subject_code || '').trim(),
            subject_name: String(s.subject_name || '').replace(/^"+|"+$/g, '').trim(),
            subject_type: s.subject_type || 'theory'
          }));
        } catch (msErr) {}
      }

      // 2. Fetch Academic Portal uploaded materials BY SUBJECT ONLY
      if (process.env.ACADEMIC_DB_HOST) {
        try {
          let apSql = `SELECT m.* FROM ap_subject_materials m WHERE 1=1`;
          const apParams = [];

          if (subject_id) {
            apSql += ' AND m.subject_id = ?';
            apParams.push(subject_id);
          } else if (subjectsList.length > 0) {
            const subjectIds = Array.from(new Set(subjectsList.map((s) => s.subject_id).filter(Boolean)));
            const subjectCodes = Array.from(new Set(subjectsList.map((s) => s.subject_code?.toUpperCase()).filter(Boolean)));
            const subjectNames = Array.from(new Set(subjectsList.map((s) => s.subject_name?.toUpperCase()).filter(Boolean)));

            const subjectConds = [];
            if (subjectIds.length > 0) {
              subjectConds.push('m.subject_id IN (?)');
              apParams.push(subjectIds);
            }
            if (subjectCodes.length > 0) {
              subjectConds.push('UPPER(TRIM(m.subject_code)) IN (?)');
              apParams.push(subjectCodes);
            }
            if (subjectNames.length > 0) {
              subjectConds.push("UPPER(TRIM(REPLACE(m.subject_name, '\"', ''))) IN (?)");
              apParams.push(subjectNames);
            }

            if (subjectConds.length > 0) {
              apSql += ` AND (${subjectConds.join(' OR ')})`;
            }
          }

          apSql += ' ORDER BY m.created_at DESC';

          const [apMaterials] = await academicPool.query(apSql, apParams);
          const mappedMaterials = (apMaterials || []).map((m) => ({
            id: `ap_mat_${m.id}`,
            ap_material_id: m.id,
            source: 'academic_portal',
            type: 'note',
            content_type: 'material',
            title: m.title || m.file_name || 'Study Material',
            description: m.description || '',
            file_url: m.s3_url || '',
            file_name: m.file_name || '',
            mime_type: m.mime_type || '',
            file_size: m.file_size || 0,
            subject_id: m.subject_id,
            subject_code: m.subject_code || '',
            subject_name: String(m.subject_name || 'General').replace(/^"+|"+$/g, '').trim() || 'General',
            faculty_name: m.faculty_name || '',
            year_of_study: m.year_of_study,
            semester_number: m.semester_number,
            section_name: m.section_name || '',
            branch_id: m.branch_id,
            branch_name: m.branch_name || '',
            created_at: m.created_at
          }));

          data = [...mappedMaterials, ...data];
        } catch (apErr) {
          console.warn('Academic Portal materials fetch warning:', apErr.message);
        }
      }
    }

    res.json({ success: true, data, subjects: subjectsList });
  } catch (error) {
    console.error('academicContent list error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch content' });
  }
};

exports.create = async (req, res) => {
  try {
    const { type, title, description, file_url, subject_id, college_id, course_id, branch_id, due_date, max_marks } = req.body || {};
    const posted_by = req.user?.id || req.admin?.id;
    if (!type || !title || !college_id) {
      return res.status(400).json({ success: false, message: 'type, title, college_id required' });
    }
    if (!['note', 'assignment', 'test'].includes(type)) {
      return res.status(400).json({ success: false, message: 'type must be note, assignment, or test' });
    }
    const scope = req.userScope || {};
    if (!scope.unrestricted && scope.collegeIds?.length && !scope.collegeIds.includes(Number(college_id))) {
      return res.status(403).json({ success: false, message: 'Not allowed for this college' });
    }
    const [r] = await masterPool.query(
      `INSERT INTO academic_content (type, title, description, file_url, subject_id, college_id, course_id, branch_id, posted_by, due_date, max_marks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [type, title, description || null, file_url || null, subject_id || null, college_id, course_id || null, branch_id || null, posted_by, due_date || null, max_marks || null]
    );
    res.status(201).json({ success: true, data: { id: r.insertId, type, title } });
  } catch (error) {
    console.error('academicContent create error:', error);
    res.status(500).json({ success: false, message: 'Failed to create content' });
  }
};

exports.getById = async (req, res) => {
  try {
    const { id } = req.params;
    const scope = req.userScope || {};
    const { condition, params } = buildScopeCondition(scope);
    const [rows] = await masterPool.query(
      `SELECT ac.*, s.name AS subject_name FROM academic_content ac LEFT JOIN subjects s ON s.id = ac.subject_id
       WHERE ac.id = ? AND (${condition})`,
      [id, ...(params || [])]
    );
    if (!rows?.length) return res.status(404).json({ success: false, message: 'Content not found' });
    res.json({ success: true, data: rows[0] });
  } catch (error) {
    console.error('academicContent getById error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch content' });
  }
};

exports.update = async (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, file_url, due_date, max_marks, is_published } = req.body || {};
    const scope = req.userScope || {};
    const { condition, params } = buildScopeCondition(scope);
    const [existing] = await masterPool.query(
      `SELECT id FROM academic_content WHERE id = ? AND (${condition})`,
      [id, ...(params || [])]
    );
    if (!existing?.length) return res.status(404).json({ success: false, message: 'Content not found' });
    const updates = [];
    const values = [];
    if (title !== undefined) { updates.push('title = ?'); values.push(title); }
    if (description !== undefined) { updates.push('description = ?'); values.push(description); }
    if (file_url !== undefined) { updates.push('file_url = ?'); values.push(file_url); }
    if (due_date !== undefined) { updates.push('due_date = ?'); values.push(due_date); }
    if (max_marks !== undefined) { updates.push('max_marks = ?'); values.push(max_marks); }
    if (is_published !== undefined) { updates.push('is_published = ?'); values.push(!!is_published); }
    if (updates.length === 0) return res.json({ success: true });
    values.push(id);
    await masterPool.query(`UPDATE academic_content SET ${updates.join(', ')} WHERE id = ?`, values);
    res.json({ success: true, message: 'Updated' });
  } catch (error) {
    console.error('academicContent update error:', error);
    res.status(500).json({ success: false, message: 'Failed to update content' });
  }
};

exports.remove = async (req, res) => {
  try {
    const { id } = req.params;
    const scope = req.userScope || {};
    const { condition, params } = buildScopeCondition(scope);
    const [r] = await masterPool.query(
      `DELETE FROM academic_content WHERE id = ? AND (${condition})`,
      [id, ...(params || [])]
    );
    if (r.affectedRows === 0) return res.status(404).json({ success: false, message: 'Content not found' });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    console.error('academicContent remove error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete content' });
  }
};

exports.submit = async (req, res) => {
  let uploadedFilePath = req.file?.path;
  const removeUpload = () => {
    if (!uploadedFilePath || !fs.existsSync(uploadedFilePath)) return;
    try {
      fs.unlinkSync(uploadedFilePath);
    } catch (cleanupError) {
      console.error('Failed to remove unsubmitted assignment file:', cleanupError.message);
    }
  };
  try {
    const { id } = req.params;
    const { file_url } = req.body || {};
    const user = req.user || req.admin;
    if (String(user?.role || '').toLowerCase() !== 'student') {
      removeUpload();
      return res.status(403).json({ success: false, message: 'Student only' });
    }
    const student_id = await resolveStudentId(user);
    if (!student_id) {
      removeUpload();
      return res.status(403).json({ success: false, message: 'Student not found' });
    }
    const { condition, params } = buildScopeCondition(req.userScope || {});
    const [content] = await masterPool.query(
      `SELECT ac.id, ac.type, ac.max_marks FROM academic_content ac
       WHERE ac.id = ? AND ac.is_published = 1 AND (${condition})`,
      [id, ...(params || [])]
    );
    if (!content.length) {
      removeUpload();
      return res.status(404).json({ success: false, message: 'Content not found' });
    }
    if (!['assignment', 'test'].includes(String(content[0].type).toLowerCase())) {
      removeUpload();
      return res.status(400).json({ success: false, message: 'Only assignments and tests accept submissions' });
    }
    const submittedFileUrl = req.file
      ? `/uploads/assignment-submissions/${req.file.filename}`
      : typeof file_url === 'string'
        ? file_url.trim()
        : '';
    if (!submittedFileUrl) {
      removeUpload();
      return res.status(400).json({ success: false, message: 'An assignment file is required' });
    }
    const submission_type = content[0].type === 'test' ? 'test' : 'assignment';
    await masterPool.query(
      `INSERT INTO content_submissions (content_id, student_id, submission_type, file_url, marks, max_marks)
       VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE file_url = VALUES(file_url), submitted_at = NOW(), marks = COALESCE(VALUES(marks), marks)`,
      [id, student_id, submission_type, submittedFileUrl, null, content[0].max_marks || null]
    );
    res.json({ success: true, message: 'Submitted' });
  } catch (error) {
    removeUpload();
    console.error('academicContent submit error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit' });
  }
};

/**
 * Direct file download with Content-Disposition: attachment
 * GET /api/academic-content/download?id=<itemId>&token=<jwt>
 */
exports.downloadMaterial = async (req, res) => {
  try {
    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const token = bearerToken || (req.query.token ? String(req.query.token).trim() : '');
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    try {
      jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    const rawId = String(req.query.id || '').trim();
    if (!rawId) {
      return res.status(400).json({ success: false, message: 'Material id is required' });
    }

    let fileUrl = '';
    let fileName = 'material';
    let mimeType = 'application/octet-stream';

    if (rawId.startsWith('ap_mat_')) {
      const matId = Number(rawId.replace('ap_mat_', ''));
      if (!matId) {
        return res.status(400).json({ success: false, message: 'Invalid material id' });
      }
      const [rows] = await academicPool.query(
        'SELECT s3_url, file_name, title, mime_type FROM ap_subject_materials WHERE id = ? LIMIT 1',
        [matId]
      );
      if (!rows || rows.length === 0 || !rows[0].s3_url) {
        return res.status(404).json({ success: false, message: 'Material file not found' });
      }
      fileUrl = rows[0].s3_url;
      fileName = rows[0].file_name || rows[0].title || 'material';
      mimeType = rows[0].mime_type || 'application/octet-stream';
    } else {
      const [rows] = await masterPool.query(
        'SELECT file_url, title FROM academic_content WHERE id = ? AND is_published = 1 LIMIT 1',
        [rawId]
      );
      if (!rows || rows.length === 0 || !rows[0].file_url) {
        return res.status(404).json({ success: false, message: 'Content file not found' });
      }
      fileUrl = rows[0].file_url;
      fileName = path.basename(fileUrl.split('?')[0]) || rows[0].title || 'material';
    }

    const safeFileName = String(fileName).replace(/["\r\n]/g, '_');

    if (fileUrl.startsWith('/uploads/')) {
      const localPath = path.join(process.cwd(), fileUrl);
      if (!fs.existsSync(localPath)) {
        return res.status(404).json({ success: false, message: 'File not found on server' });
      }
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.setHeader('Content-Type', mimeType);
      return fs.createReadStream(localPath).pipe(res);
    }

    const client = fileUrl.startsWith('https://') ? https : http;
    client
      .get(fileUrl, (upstream) => {
        if (upstream.statusCode && upstream.statusCode >= 400) {
          return res.status(upstream.statusCode).json({ success: false, message: 'Failed to fetch remote file' });
        }
        res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
        res.setHeader('Content-Type', upstream.headers['content-type'] || mimeType);
        if (upstream.headers['content-length']) {
          res.setHeader('Content-Length', upstream.headers['content-length']);
        }
        upstream.pipe(res);
      })
      .on('error', (err) => {
        console.error('Material download stream error:', err.message);
        if (!res.headersSent) {
          res.status(502).json({ success: false, message: 'Failed to download file' });
        }
      });
  } catch (error) {
    console.error('academicContent download error:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to download material' });
    }
  }
};
