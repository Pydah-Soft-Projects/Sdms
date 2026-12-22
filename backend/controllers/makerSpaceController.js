const fs = require('fs');
const path = require('path');
const { masterPool } = require('../config/database');

const ALLOWED_VISIT_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];
const ALLOWED_INTERNSHIP_STATUSES = ['pending', 'shortlisted', 'accepted', 'rejected'];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const DEFAULT_MAKER_SPACE_CONTENT = {
  capabilities: [
    '3D printing (FDM and resin)',
    'Laser cutting and engraving',
    'Arduino, Raspberry Pi and IoT kits',
    'Electronics bench with soldering stations',
    'Weekend workshops and safety training'
  ],
  visit_days: [1, 2, 3, 4, 5, 6],
  visit_time_slots: ['10:00 AM', '12:00 PM', '3:00 PM', '5:00 PM'],
  visit_hours: 'Mon–Sat · 9:00 AM–7:00 PM',
  visit_location: 'Startup Factory building, Ground floor',
  upcoming_title: 'Robotics workshop',
  upcoming_date: 'Coming soon',
  internship_roles: ['IoT intern', '3D design intern', 'Electronics lab assistant'],
  internship_availabilities: ['5–10 hrs/week', '10–20 hrs/week', 'Full-time in holidays']
};

let submissionTablesEnsured = false;
let makerSpaceContentTableEnsured = false;

const ensureMakerSpaceContentTable = async () => {
  if (makerSpaceContentTableEnsured) return;
  await masterPool.query(`
    CREATE TABLE IF NOT EXISTS maker_space_page_content (
      id TINYINT UNSIGNED NOT NULL,
      content_json LONGTEXT NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await masterPool.execute(
    'INSERT IGNORE INTO maker_space_page_content (id, content_json) VALUES (1, ?)',
    [JSON.stringify(DEFAULT_MAKER_SPACE_CONTENT)]
  );
  makerSpaceContentTableEnsured = true;
};

const getMakerSpaceContent = async () => {
  await ensureMakerSpaceContentTable();
  const [rows] = await masterPool.execute(
    'SELECT content_json FROM maker_space_page_content WHERE id = 1'
  );
  if (!rows.length) {
    throw new Error('Maker Space page content is not initialized');
  }
  const content = typeof rows[0].content_json === 'string'
    ? JSON.parse(rows[0].content_json)
    : rows[0].content_json;
  return { ...DEFAULT_MAKER_SPACE_CONTENT, ...content };
};

const normalizeStringList = (value, label, maxCount, maxLength, pattern) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxCount) {
    return { error: `${label} must contain between 1 and ${maxCount} entries` };
  }
  const items = value.map((item) => (typeof item === 'string' ? item.trim() : ''));
  if (items.some((item) => !item || item.length > maxLength || (pattern && !pattern.test(item)))) {
    return { error: `Check each ${label.toLowerCase()} entry` };
  }
  if (new Set(items).size !== items.length) {
    return { error: `${label} entries must be unique` };
  }
  return { value: items };
};

const normalizeMakerSpaceContent = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { error: 'Maker Space page content is required' };
  }

  const capabilities = normalizeStringList(input.capabilities, 'Capabilities', 20, 160);
  const visitTimeSlots = normalizeStringList(
    input.visit_time_slots,
    'Visit time slots',
    20,
    24,
    /^(0?[1-9]|1[0-2]):[0-5]\d\s*(AM|PM)$/i
  );
  const internshipRoles = normalizeStringList(input.internship_roles, 'Internship roles', 20, 120);
  const internshipAvailabilities = normalizeStringList(
    input.internship_availabilities,
    'Internship availability options',
    20,
    80
  );
  const visitDays = Array.isArray(input.visit_days) ? [...new Set(input.visit_days)] : [];
  if (capabilities.error) return capabilities;
  if (visitTimeSlots.error) return visitTimeSlots;
  if (internshipRoles.error) return internshipRoles;
  if (internshipAvailabilities.error) return internshipAvailabilities;
  if (
    visitDays.length === 0 ||
    visitDays.length > WEEKDAYS.length ||
    visitDays.some((day) => !Number.isInteger(day) || !WEEKDAYS.includes(day))
  ) {
    return { error: 'Select at least one valid visit day' };
  }

  const textFields = {
    visit_hours: { label: 'Visit hours', maxLength: 120 },
    visit_location: { label: 'Visit location', maxLength: 180 },
    upcoming_title: { label: 'Upcoming event title', maxLength: 120 },
    upcoming_date: { label: 'Upcoming event date', maxLength: 80 }
  };
  const normalizedText = {};
  for (const [key, field] of Object.entries(textFields)) {
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    if (!value || value.length > field.maxLength) {
      return { error: `${field.label} is required and must be ${field.maxLength} characters or fewer` };
    }
    normalizedText[key] = value;
  }

  const normalizedSlots = visitTimeSlots.value.map((slot) => {
    const [, hour, minute, meridiem] = slot.match(/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i);
    return `${Number(hour)}:${minute} ${meridiem.toUpperCase()}`;
  });

  return {
    data: {
      capabilities: capabilities.value,
      visit_days: visitDays.sort((a, b) => a - b),
      visit_time_slots: normalizedSlots,
      ...normalizedText,
      internship_roles: internshipRoles.value,
      internship_availabilities: internshipAvailabilities.value
    }
  };
};

const ensureSubmissionTables = async () => {
  if (submissionTablesEnsured) return;
  await masterPool.query(`
    CREATE TABLE IF NOT EXISTS maker_space_visits (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      student_id INT DEFAULT NULL,
      admission_number VARCHAR(64) DEFAULT NULL,
      student_name VARCHAR(180) NOT NULL,
      branch VARCHAR(120) DEFAULT NULL,
      current_year TINYINT DEFAULT NULL,
      current_semester TINYINT DEFAULT NULL,
      visit_date DATE NOT NULL,
      time_slot VARCHAR(24) NOT NULL,
      status ENUM('pending', 'confirmed', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
      admin_notes VARCHAR(500) DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      INDEX idx_maker_space_visits_date (visit_date),
      INDEX idx_maker_space_visits_adm (admission_number),
      INDEX idx_maker_space_visits_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await masterPool.query(`
    CREATE TABLE IF NOT EXISTS maker_space_internship_applications (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      student_id INT DEFAULT NULL,
      admission_number VARCHAR(64) DEFAULT NULL,
      student_name VARCHAR(180) NOT NULL,
      branch VARCHAR(120) DEFAULT NULL,
      current_year TINYINT DEFAULT NULL,
      current_semester TINYINT DEFAULT NULL,
      role VARCHAR(120) NOT NULL,
      availability VARCHAR(80) NOT NULL,
      skills VARCHAR(500) DEFAULT NULL,
      portfolio_url VARCHAR(500) DEFAULT NULL,
      motivation TEXT NOT NULL,
      status ENUM('pending', 'shortlisted', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
      admin_notes VARCHAR(500) DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      INDEX idx_maker_space_internships_adm (admission_number),
      INDEX idx_maker_space_internships_status (status),
      INDEX idx_maker_space_internships_created (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  submissionTablesEnsured = true;
};

const resolveStudentIdentity = async (req) => {
  const user = req.user || {};
  const adm = String(user.admission_number || user.admissionNumber || '').trim() || null;
  const studentId = user.id || user.student_id || null;
  let studentName = String(user.student_name || user.name || user.username || '').trim();
  let branch = user.branch || null;
  let currentYear = user.current_year != null ? Number(user.current_year) : null;
  let currentSemester = user.current_semester != null ? Number(user.current_semester) : null;

  if (adm || studentId) {
    try {
      const [rows] = await masterPool.execute(
        adm
          ? 'SELECT id, admission_number, student_name, branch, current_year, current_semester FROM students WHERE admission_number = ? LIMIT 1'
          : 'SELECT id, admission_number, student_name, branch, current_year, current_semester FROM students WHERE id = ? LIMIT 1',
        [adm || studentId]
      );
      if (rows.length > 0) {
        const s = rows[0];
        return {
          student_id: s.id,
          admission_number: s.admission_number || adm,
          student_name: String(s.student_name || studentName || 'Student').trim(),
          branch: s.branch || branch,
          current_year: s.current_year != null ? Number(s.current_year) : currentYear,
          current_semester: s.current_semester != null ? Number(s.current_semester) : currentSemester
        };
      }
    } catch {
      // Fallback to JWT fields if lookup fails
    }
  }

  return {
    student_id: Number.isSafeInteger(Number(studentId)) ? Number(studentId) : null,
    admission_number: adm,
    student_name: studentName || 'Student',
    branch,
    current_year: Number.isFinite(currentYear) ? currentYear : null,
    current_semester: Number.isFinite(currentSemester) ? currentSemester : null
  };
};

const normalizeProjectInput = (body) => {
  const title = String(body.title || '').trim();
  const team = String(body.team || '').trim();
  const description = String(body.description || '').trim();

  if (!title || !team || !description) {
    return { error: 'Project title, team, and description are required' };
  }
  if (title.length > 160 || team.length > 180 || description.length > 4000) {
    return { error: 'Project title, team, or description exceeds the allowed length' };
  }

  return { data: { title, team, description } };
};

const removeUploadedFile = (file) => {
  if (!file?.path || !fs.existsSync(file.path)) return;
  try {
    fs.unlinkSync(file.path);
  } catch (error) {
    console.error('Failed to remove unused Maker Space image:', error.message);
  }
};

const removeStoredImage = (imageUrl) => {
  if (typeof imageUrl !== 'string' || !imageUrl.startsWith('maker-space/')) return;
  const fileName = path.basename(imageUrl);
  const filePath = path.join(process.cwd(), 'uploads', 'maker-space', fileName);
  if (!fs.existsSync(filePath)) return;
  try {
    fs.unlinkSync(filePath);
  } catch (error) {
    console.error('Failed to remove Maker Space image:', error.message);
  }
};

exports.getPageContent = async (req, res) => {
  try {
    const content = await getMakerSpaceContent();
    res.json({ success: true, data: content });
  } catch (error) {
    console.error('Get Maker Space page content error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch Maker Space page content' });
  }
};

exports.updatePageContent = async (req, res) => {
  const { data, error } = normalizeMakerSpaceContent(req.body);
  if (error) {
    return res.status(400).json({ success: false, message: error });
  }
  try {
    await ensureMakerSpaceContentTable();
    await masterPool.execute(
      'UPDATE maker_space_page_content SET content_json = ? WHERE id = 1',
      [JSON.stringify(data)]
    );
    res.json({ success: true, data });
  } catch (error) {
    console.error('Update Maker Space page content error:', error);
    res.status(500).json({ success: false, message: 'Failed to update Maker Space page content' });
  }
};

exports.getProjects = async (req, res) => {
  try {
    const [projects] = await masterPool.query(
      `SELECT id, title, team, description, image_url, created_at, updated_at
       FROM maker_space_projects
       ORDER BY created_at DESC, id DESC`
    );
    res.json({ success: true, data: projects });
  } catch (error) {
    console.error('Get Maker Space projects error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch Maker Space projects' });
  }
};

exports.createProject = async (req, res) => {
  const { data, error } = normalizeProjectInput(req.body);
  if (error) {
    removeUploadedFile(req.file);
    return res.status(400).json({ success: false, message: error });
  }

  const imageUrl = req.file ? `maker-space/${req.file.filename}` : null;
  try {
    const [result] = await masterPool.execute(
      `INSERT INTO maker_space_projects (title, team, description, image_url)
       VALUES (?, ?, ?, ?)`,
      [data.title, data.team, data.description, imageUrl]
    );
    res.status(201).json({
      success: true,
      data: { id: result.insertId, ...data, image_url: imageUrl }
    });
  } catch (error) {
    removeUploadedFile(req.file);
    console.error('Create Maker Space project error:', error);
    res.status(500).json({ success: false, message: 'Failed to create Maker Space project' });
  }
};

exports.updateProject = async (req, res) => {
  const projectId = Number.parseInt(req.params.id, 10);
  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    removeUploadedFile(req.file);
    return res.status(400).json({ success: false, message: 'Invalid project id' });
  }

  const { data, error } = normalizeProjectInput(req.body);
  if (error) {
    removeUploadedFile(req.file);
    return res.status(400).json({ success: false, message: error });
  }

  try {
    const [existingRows] = await masterPool.execute(
      'SELECT image_url FROM maker_space_projects WHERE id = ?',
      [projectId]
    );
    if (existingRows.length === 0) {
      removeUploadedFile(req.file);
      return res.status(404).json({ success: false, message: 'Maker Space project not found' });
    }

    const oldImageUrl = existingRows[0].image_url;
    const removeImage = req.body.remove_image === 'true';
    const imageUrl = req.file
      ? `maker-space/${req.file.filename}`
      : removeImage
        ? null
        : oldImageUrl;

    await masterPool.execute(
      `UPDATE maker_space_projects
       SET title = ?, team = ?, description = ?, image_url = ?
       WHERE id = ?`,
      [data.title, data.team, data.description, imageUrl, projectId]
    );

    if (imageUrl !== oldImageUrl) removeStoredImage(oldImageUrl);

    res.json({
      success: true,
      data: { id: projectId, ...data, image_url: imageUrl }
    });
  } catch (error) {
    removeUploadedFile(req.file);
    console.error('Update Maker Space project error:', error);
    res.status(500).json({ success: false, message: 'Failed to update Maker Space project' });
  }
};

exports.deleteProject = async (req, res) => {
  const projectId = Number.parseInt(req.params.id, 10);
  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid project id' });
  }

  try {
    const [rows] = await masterPool.execute(
      'SELECT image_url FROM maker_space_projects WHERE id = ?',
      [projectId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Maker Space project not found' });
    }

    await masterPool.execute('DELETE FROM maker_space_projects WHERE id = ?', [projectId]);
    removeStoredImage(rows[0].image_url);
    res.json({ success: true, message: 'Maker Space project deleted successfully' });
  } catch (error) {
    console.error('Delete Maker Space project error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete Maker Space project' });
  }
};

// ── Maker Space Visit Bookings ───────────────────────────────────────────────

exports.createVisit = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const content = await getMakerSpaceContent();
    const visitDate = String(req.body.visit_date || '').trim();
    const timeSlot = String(req.body.time_slot || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) {
      return res.status(400).json({ success: false, message: 'Please choose a valid visit day' });
    }
    const parsedDate = new Date(`${visitDate}T00:00:00`);
    if (Number.isNaN(parsedDate.getTime()) || !content.visit_days.includes(parsedDate.getDay())) {
      return res.status(400).json({ success: false, message: 'Maker Space visits are not open on the selected day' });
    }
    if (!content.visit_time_slots.includes(timeSlot)) {
      return res.status(400).json({ success: false, message: 'Please choose a valid time slot' });
    }

    const student = await resolveStudentIdentity(req);
    const [result] = await masterPool.execute(
      `INSERT INTO maker_space_visits
        (student_id, admission_number, student_name, branch, current_year, current_semester, visit_date, time_slot, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        student.student_id,
        student.admission_number,
        student.student_name,
        student.branch,
        student.current_year,
        student.current_semester,
        visitDate,
        timeSlot
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Visit request submitted and pending approval',
      data: {
        id: result.insertId,
        ...student,
        visit_date: visitDate,
        time_slot: timeSlot,
        status: 'pending'
      }
    });
  } catch (error) {
    console.error('Create Maker Space visit error:', error);
    res.status(500).json({ success: false, message: 'Failed to book visit' });
  }
};

exports.getMyVisits = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const student = await resolveStudentIdentity(req);
    if (!student.admission_number && !student.student_id) {
      return res.json({ success: true, data: [] });
    }
    const [rows] = await masterPool.execute(
      student.admission_number
        ? `SELECT id, admission_number, student_name, branch, current_year, current_semester,
                  DATE_FORMAT(visit_date, '%Y-%m-%d') AS visit_date, time_slot, status, admin_notes, created_at
           FROM maker_space_visits
           WHERE admission_number = ?
           ORDER BY visit_date DESC, created_at DESC`
        : `SELECT id, admission_number, student_name, branch, current_year, current_semester,
                  DATE_FORMAT(visit_date, '%Y-%m-%d') AS visit_date, time_slot, status, admin_notes, created_at
           FROM maker_space_visits
           WHERE student_id = ?
           ORDER BY visit_date DESC, created_at DESC`,
      [student.admission_number || student.student_id]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Get my Maker Space visits error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch your visit bookings' });
  }
};

exports.getAdminVisits = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const [rows] = await masterPool.query(
      `SELECT id, student_id, admission_number, student_name, branch, current_year, current_semester,
              DATE_FORMAT(visit_date, '%Y-%m-%d') AS visit_date, time_slot, status, admin_notes, created_at, updated_at
       FROM maker_space_visits
       ORDER BY created_at DESC, id DESC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Get admin Maker Space visits error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch visit bookings' });
  }
};

exports.updateVisitStatus = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const visitId = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(visitId) || visitId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid visit id' });
    }
    const status = String(req.body.status || '').trim().toLowerCase();
    if (!ALLOWED_VISIT_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid visit status' });
    }
    const adminNotes = req.body.admin_notes != null ? String(req.body.admin_notes).trim().slice(0, 500) : null;
    const [result] = await masterPool.execute(
      'UPDATE maker_space_visits SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?',
      [status, adminNotes, visitId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Visit booking not found' });
    }
    res.json({ success: true, message: 'Visit status updated' });
  } catch (error) {
    console.error('Update Maker Space visit status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update visit status' });
  }
};

// ── Maker Space Internship Applications ──────────────────────────────────────

exports.createInternshipApplication = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const content = await getMakerSpaceContent();
    const role = String(req.body.role || '').trim();
    const availability = String(req.body.availability || '').trim();
    const skills = String(req.body.skills || '').trim().slice(0, 500) || null;
    const rawUrl = String(req.body.portfolio_url || '').trim().slice(0, 500);
    const portfolioUrl = rawUrl || null;
    const motivation = String(req.body.motivation || '').trim();

    if (!content.internship_roles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Please select an internship role' });
    }
    if (!content.internship_availabilities.includes(availability)) {
      return res.status(400).json({ success: false, message: 'Please select the time you can give' });
    }
    if (portfolioUrl && !/^https?:\/\/\S+/i.test(portfolioUrl)) {
      return res.status(400).json({ success: false, message: 'Résumé or portfolio link must start with http:// or https://' });
    }
    if (motivation.length < 30) {
      return res.status(400).json({ success: false, message: 'Please write at least 30 characters about what you want to build or learn' });
    }
    if (motivation.length > 4000) {
      return res.status(400).json({ success: false, message: 'Response exceeds the maximum allowed length' });
    }

    const student = await resolveStudentIdentity(req);
    const [result] = await masterPool.execute(
      `INSERT INTO maker_space_internship_applications
        (student_id, admission_number, student_name, branch, current_year, current_semester, role, availability, skills, portfolio_url, motivation, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        student.student_id,
        student.admission_number,
        student.student_name,
        student.branch,
        student.current_year,
        student.current_semester,
        role,
        availability,
        skills,
        portfolioUrl,
        motivation
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Application submitted',
      data: {
        id: result.insertId,
        ...student,
        role,
        availability,
        skills,
        portfolio_url: portfolioUrl,
        motivation,
        status: 'pending'
      }
    });
  } catch (error) {
    console.error('Create Maker Space internship application error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit application' });
  }
};

exports.getMyInternshipApplications = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const student = await resolveStudentIdentity(req);
    if (!student.admission_number && !student.student_id) {
      return res.json({ success: true, data: [] });
    }
    const [rows] = await masterPool.execute(
      student.admission_number
        ? `SELECT id, admission_number, student_name, branch, current_year, current_semester,
                  role, availability, skills, portfolio_url, motivation, status, admin_notes, created_at
           FROM maker_space_internship_applications
           WHERE admission_number = ?
           ORDER BY created_at DESC, id DESC`
        : `SELECT id, admission_number, student_name, branch, current_year, current_semester,
                  role, availability, skills, portfolio_url, motivation, status, admin_notes, created_at
           FROM maker_space_internship_applications
           WHERE student_id = ?
           ORDER BY created_at DESC, id DESC`,
      [student.admission_number || student.student_id]
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Get my Maker Space internship applications error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch your applications' });
  }
};

exports.getAdminInternshipApplications = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const [rows] = await masterPool.query(
      `SELECT id, student_id, admission_number, student_name, branch, current_year, current_semester,
              role, availability, skills, portfolio_url, motivation, status, admin_notes, created_at, updated_at
       FROM maker_space_internship_applications
       ORDER BY created_at DESC, id DESC`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Get admin Maker Space internship applications error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch internship applications' });
  }
};

exports.updateInternshipStatus = async (req, res) => {
  try {
    await ensureSubmissionTables();
    const appId = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(appId) || appId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid application id' });
    }
    const status = String(req.body.status || '').trim().toLowerCase();
    if (!ALLOWED_INTERNSHIP_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid application status' });
    }
    const adminNotes = req.body.admin_notes != null ? String(req.body.admin_notes).trim().slice(0, 500) : null;
    const [result] = await masterPool.execute(
      'UPDATE maker_space_internship_applications SET status = ?, admin_notes = COALESCE(?, admin_notes) WHERE id = ?',
      [status, adminNotes, appId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Internship application not found' });
    }
    res.json({ success: true, message: 'Application status updated' });
  } catch (error) {
    console.error('Update Maker Space internship status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update application status' });
  }
};
