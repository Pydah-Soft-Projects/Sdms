const { masterPool, academicPool } = require('../config/database');

const DAY_MAP = {
    'mon': 'Monday', 'monday': 'Monday',
    'tue': 'Tuesday', 'tues': 'Tuesday', 'tuesday': 'Tuesday',
    'wed': 'Wednesday', 'wednesday': 'Wednesday',
    'thu': 'Thursday', 'thur': 'Thursday', 'thurs': 'Thursday', 'thursday': 'Thursday',
    'fri': 'Friday', 'friday': 'Friday',
    'sat': 'Saturday', 'saturday': 'Saturday',
    'sun': 'Sunday', 'sunday': 'Sunday'
};

const normalizeDay = (day) => {
    if (!day) return '';
    const clean = String(day).trim().toLowerCase();
    return DAY_MAP[clean] || day;
};

const TIMETABLE_CACHE_TTL_MS = 60 * 1000;
const timetableCache = new Map();
const timetableInFlight = new Map();

/**
 * Timetable data fetcher - Strictly from Academic Portal DB (academic_portal)
 */
async function fetchTimetableData(params) {
    const key = JSON.stringify({
        branch_id: params?.branch_id || null,
        branch: params?.branch || null,
        year: params?.year || null,
        semester: params?.semester || null,
        section: params?.section || null,
        batch: params?.batch || null,
        faculty_id: params?.faculty_id || null,
        faculty_name: params?.faculty_name || null,
    });
    const now = Date.now();
    const cached = timetableCache.get(key);
    if (cached && now - cached.ts < TIMETABLE_CACHE_TTL_MS) {
        return cached.value;
    }
    if (timetableInFlight.has(key)) {
        return timetableInFlight.get(key);
    }
    const promise = fetchTimetableDataUncached(params)
        .then((res) => {
            timetableCache.set(key, { ts: Date.now(), value: res });
            return res;
        })
        .finally(() => {
            timetableInFlight.delete(key);
        });
    timetableInFlight.set(key, promise);
    return promise;
}

async function fetchTimetableDataUncached({ college_id, course_id, branch_id, branch, year, semester, section, batch, faculty_id, faculty_name, student_id }) {
    try {
        if (!process.env.ACADEMIC_DB_HOST) {
            console.log('[Academic Portal Timetable] ℹ️ Academic Portal DB is not configured in .env (ACADEMIC_DB_HOST missing) -> Returning Timetable not configured');
            return {
                success: false,
                data: [],
                plan: null,
                slots: [],
                source: 'academic_portal',
                message: 'Timetable not configured'
            };
        }

        const targetDb = process.env.ACADEMIC_DB_NAME;
        const targetHost = process.env.ACADEMIC_DB_HOST;
        console.log(
            `[Academic Portal Timetable] Fetching (${faculty_id ? `Faculty: ${faculty_id}` : `Branch: ${branch || branch_id}, Year: ${year}, Sem: ${semester}, Sec: ${section || 'N/A'}`}) from ${targetDb} @ ${targetHost}`
        );
        if (!branch_id && branch) {
            try {
                const [bRows] = await masterPool.query(
                    'SELECT id FROM course_branches WHERE name = ? OR code = ? LIMIT 1',
                    [branch, branch]
                );
                if (bRows && bRows.length > 0) branch_id = bRows[0].id;
            } catch (e) {}
        }
        // 1. Faculty Timetable Lookup in Academic Portal DB
        if (faculty_id || faculty_name) {
            let staffId = faculty_id;
            let staffDisplayName = faculty_name;

            try {
                const [staffRows] = await academicPool.query(
                    `SELECT id, display_name, employee_code FROM ap_staff_link 
                     WHERE id = ? OR hrms_employee_id = ? OR employee_code = ? OR display_name = ? LIMIT 1`,
                    [faculty_id, faculty_id, faculty_id, faculty_name || faculty_id]
                );
                if (staffRows && staffRows.length > 0) {
                    staffId = staffRows[0].id;
                    staffDisplayName = staffRows[0].display_name;
                }
            } catch (staffErr) {
                console.warn('Academic Portal staff link lookup warning:', staffErr.message);
            }

            const [facultyEntries] = await academicPool.query(
                `SELECT 
                    e.*,
                    COALESCE(NULLIF(TRIM(e.subject_name), ''), NULLIF(TRIM(e.custom_label), '')) as subject_name,
                    p.branch_id,
                    p.year_of_study,
                    p.semester_number,
                    p.section_name,
                    p.academic_year_label,
                    sl.display_name as faculty_name,
                    sl.display_name as teacher_name,
                    sl.display_name as faculty,
                    sl.display_name as staff_name,
                    ts.slot_order,
                    COALESCE(ts.slot_order, e.period_slot_id, e.timing_slot_id) as slot_order_id,
                    ts.label as slot_label,
                    ts.start_time,
                    ts.end_time,
                    COALESCE(e.entry_type, 'subject') as type,
                    COALESCE(e.span, 1) as span
                 FROM ap_timetable_entries e
                 JOIN ap_timetable_plans p ON p.id = e.plan_id
                 LEFT JOIN ap_timing_template_slots ts ON (ts.id = e.period_slot_id OR ts.id = e.timing_slot_id)
                 LEFT JOIN ap_staff_link sl ON sl.id = e.faculty_staff_link_id
                 WHERE (e.faculty_staff_link_id = ? OR sl.display_name = ?)
                 ORDER BY FIELD(e.day_of_week, 'MON', 'TUE', 'WED', 'THUR', 'THU', 'FRI', 'SAT', 'SUN', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'), ts.slot_order`,
                [staffId, staffDisplayName || '']
            );

            return {
                success: true,
                data: facultyEntries || [],
                source: 'academic_portal'
            };
        }

        // 2. Student & Branch Timetable Lookup in Academic Portal DB (strict scope, no fallbacks)
        if (branch_id && year && semester) {
            const [candidatePlans] = await academicPool.query(
                `SELECT id, timing_template_id, college_id, course_id, branch_id, batch, year_of_study, semester_number, section_name, status, version_no, academic_year_label
                 FROM ap_timetable_plans
                 WHERE branch_id = ? AND year_of_study = ? AND semester_number = ?
                 ORDER BY (status = 'published') DESC, version_no DESC, id DESC`,
                [branch_id, year, semester]
            );

            const normSec = (val) =>
                String(val || '')
                    .trim()
                    .toUpperCase()
                    .replace(/^(SECTION|SEC)\s+/i, '');

            const extractBatchYear = (val) => {
                const m = String(val || '').match(/\d{4}/);
                return m ? m[0] : null;
            };

            const isBatchMatch = (planBatch, studentBatch) => {
                const pb = String(planBatch || '').trim();
                const sb = String(studentBatch || '').trim();
                if (!pb || pb.toUpperCase() === 'ALL' || !sb || sb.toUpperCase() === 'ALL') return true;
                if (pb === sb || sb.includes(pb) || pb.includes(sb)) return true;
                const pbYear = extractBatchYear(pb);
                const sbYear = extractBatchYear(sb);
                return Boolean(pbYear && sbYear && pbYear === sbYear);
            };

            const studentSec = normSec(section);
            const scopedPlans = (candidatePlans || []).filter((p) => {
                const status = String(p.status || '').trim().toLowerCase();
                if (status && status !== 'published' && status !== 'active') return false;
                if (college_id && p.college_id && Number(p.college_id) !== Number(college_id)) return false;
                if (course_id && p.course_id && Number(p.course_id) !== Number(course_id)) return false;
                if (!isBatchMatch(p.batch, batch)) return false;
                return true;
            });

            let plans = [];
            if (studentSec && studentSec !== 'ALL') {
                const exactSecPlan = scopedPlans.find((p) => normSec(p.section_name) === studentSec);
                if (exactSecPlan) {
                    plans = [exactSecPlan];
                } else {
                    const unsectionedPlan = scopedPlans.find((p) => {
                        const ps = normSec(p.section_name);
                        return !ps || ps === 'ALL';
                    });
                    if (unsectionedPlan) plans = [unsectionedPlan];
                }
            } else {
                const unsectionedPlan = scopedPlans.find((p) => {
                    const ps = normSec(p.section_name);
                    return !ps || ps === 'ALL';
                });
                if (unsectionedPlan) plans = [unsectionedPlan];
            }

            if (plans && plans.length > 0) {
                const plan = plans[0];
                const [apRows] = await academicPool.query(
                    `SELECT 
                        e.*,
                        COALESCE(NULLIF(TRIM(e.subject_name), ''), NULLIF(TRIM(e.custom_label), '')) as subject_name,
                        sl.display_name as faculty_name,
                        sl.display_name as teacher_name,
                        sl.display_name as faculty,
                        sl.display_name as staff_name,
                        ts.slot_order,
                        COALESCE(ts.slot_order, e.period_slot_id, e.timing_slot_id) as slot_order_id,
                        ts.label as slot_label,
                        ts.start_time,
                        ts.end_time,
                        COALESCE(e.entry_type, 'subject') as type,
                        COALESCE(e.span, 1) as span
                     FROM ap_timetable_entries e
                     LEFT JOIN ap_timing_template_slots ts ON (ts.id = e.period_slot_id OR ts.id = e.timing_slot_id)
                     LEFT JOIN ap_staff_link sl ON sl.id = e.faculty_staff_link_id
                     WHERE e.plan_id = ?
                     ORDER BY FIELD(e.day_of_week, 'MON', 'TUE', 'WED', 'THUR', 'THU', 'FRI', 'SAT', 'SUN', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'), ts.slot_order`,
                    [plan.id]
                );

                let filteredRows = apRows || [];
                if (student_id) {
                    filteredRows = filteredRows.filter(r => {
                        if (!r.student_ids) return true; // Class-wide entries apply to all students
                        try {
                            const sids = typeof r.student_ids === 'string' ? JSON.parse(r.student_ids) : r.student_ids;
                            return Array.isArray(sids) ? sids.includes(Number(student_id)) : true;
                        } catch (e) {
                            return true;
                        }
                    });
                }

                // Also fetch timing template slots directly from Academic Portal
                let planSlots = [];
                if (plan.timing_template_id) {
                    try {
                        const [tSlots] = await academicPool.query(
                            `SELECT DISTINCT slot_order as id, slot_order, label as slot_name, label as name, MIN(start_time) as start_time, MAX(end_time) as end_time, slot_type, slot_order as sort_order
                             FROM ap_timing_template_slots
                             WHERE template_id = ?
                             GROUP BY slot_order, label, slot_type
                             ORDER BY slot_order ASC`,
                            [plan.timing_template_id]
                        );
                        planSlots = tSlots || [];
                    } catch (tsErr) {
                        console.warn('Academic Portal plan template slots fetch notice:', tsErr.message);
                    }
                }

                console.log(`[Academic Portal Timetable] ✅ Loaded Plan ${plan.id} (${filteredRows.length} entries, ${planSlots.length} slots)`);
                return {
                    success: true,
                    data: filteredRows,
                    plan: plan,
                    slots: planSlots,
                    source: 'academic_portal'
                };
            }

            return {
                success: true,
                data: [],
                plan: null,
                slots: [],
                source: 'academic_portal',
                message: 'Timetable not configured'
            };
        }

        return {
            success: false,
            data: [],
            source: 'academic_portal',
            message: 'Timetable not configured'
        };
    } catch (apErr) {
        console.error('Academic Portal timetable fetch error:', apErr);
        return {
            success: false,
            data: [],
            source: 'academic_portal',
            error: apErr.message,
            message: 'Timetable not configured'
        };
    }
}

exports.fetchTimetableData = fetchTimetableData;

exports.list = async (req, res) => {
    try {
        let { branch_id, branch, year, semester, faculty_id, section } = req.query;

        // Auto-detect student profile if user is authenticated and parameters are missing
        if (req.user && (!branch_id || !year || !semester)) {
            const lookupVal = req.user.id || req.user.pinNo || req.user.pin_no || req.user.admissionNumber || req.user.admission_number || req.user.username;
            if (lookupVal) {
                try {
                    const [students] = await masterPool.query(
                        `SELECT s.branch_id, s.current_year, s.current_semester, s.section, cb.name as branch_name 
                         FROM students s 
                         LEFT JOIN course_branches cb ON cb.id = s.branch_id
                         WHERE s.id = ? OR s.pin_no = ? OR s.admission_number = ? LIMIT 1`,
                        [lookupVal, lookupVal, lookupVal]
                    );
                    if (students && students.length > 0) {
                        branch_id = branch_id || students[0].branch_id;
                        branch = branch || students[0].branch_name;
                        year = year || students[0].current_year;
                        semester = semester || students[0].current_semester || 1;
                        section = section || students[0].section;
                    }
                } catch (e) {}
            }
        }

        const result = await fetchTimetableData({ branch_id, branch, year, semester, faculty_id, section });
        res.json({ success: true, data: result.data || [], slots: result.slots || [], source: result.source, plan: result.plan });
    } catch (error) {
        console.error('timetable list error:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch timetable' });
    }
};

/**
 * Get My Timetable (Context-Aware for Logged-in Student or Faculty)
 */
exports.getMyTimetable = async (req, res) => {
    try {
        const user = req.user;
        if (!user) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }

        const role = String(user.role || '').toLowerCase();
        let collegeId = req.query.college_id || user.college_id || user.collegeId;
        let courseId = req.query.course_id || user.course_id || user.courseId;
        let branchId = req.query.branch_id || user.branchId || user.branch_id;
        let year = req.query.year || user.current_year || user.year || user.year_of_study;
        let semester = req.query.semester || user.current_semester || user.semester || user.semester_number;
        let section = req.query.section || user.section;
        let batch = req.query.batch || user.batch;
        let branch = req.query.branch || user.branch;
        let studentRecord = null;
        let facultyId = null;

        // If user is student, parent, or role is undefined, lookup student profile
        if (role === 'student' || role === 'parent' || (!branchId && !year && !['admin', 'super_admin'].includes(role))) {
            const lookupVal = user.id || user.pinNo || user.pin_no || user.admissionNumber || user.admission_number || user.username;
            if (lookupVal) {
                const [students] = await masterPool.query(
                    `SELECT s.id, s.student_name, s.pin_no, s.admission_number, s.college_id, s.course_id, s.branch_id, s.current_year, s.current_semester, s.section, s.batch,
                            s.branch, cb.name as branch_name, c.name as course_name
                     FROM students s
                     LEFT JOIN course_branches cb ON cb.id = s.branch_id
                     LEFT JOIN courses c ON c.id = s.course_id
                     WHERE s.id = ? OR s.pin_no = ? OR s.admission_number = ? OR s.admission_no = ? LIMIT 1`,
                    [lookupVal, lookupVal, lookupVal, lookupVal]
                );

                if (students && students.length > 0) {
                    studentRecord = students[0];
                    collegeId = studentRecord.college_id || collegeId;
                    courseId = studentRecord.course_id || courseId;
                    branchId = studentRecord.branch_id || branchId;
                    branch = studentRecord.branch || studentRecord.branch_name || branch;
                    year = req.query.year || studentRecord.current_year || year;
                    semester = req.query.semester || studentRecord.current_semester || semester;
                    section = studentRecord.section || section;
                    batch = studentRecord.batch || batch;
                }
            }
        }

        if (['faculty', 'teacher', 'branch_faculty'].includes(role)) {
            facultyId = user.id;
        }

        const result = await fetchTimetableData({
            college_id: collegeId,
            course_id: courseId,
            branch_id: branchId,
            branch: branch,
            year: year,
            semester: semester,
            section: section,
            batch: batch,
            faculty_id: facultyId,
            student_id: studentRecord ? studentRecord.id : user.id
        });

        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const todayName = dayNames[new Date().getDay()];

        const todaySchedule = (result.data || []).filter(item => {
            const norm = normalizeDay(item.day_of_week);
            return norm === todayName;
        });

        return res.json({
            success: true,
            source: result.source,
            student: studentRecord || {
                id: user.id,
                username: user.username,
                role: user.role,
                branch_id: branchId,
                current_year: year,
                current_semester: semester,
                section: section
            },
            today_day: todayName,
            today_schedule: todaySchedule,
            data: result.data || [],
            slots: result.slots || [],
            plan: result.plan || null,
            message: (result.data && result.data.length > 0) ? 'Timetable fetched successfully' : (result.message || 'Timetable not configured')
        });
    } catch (error) {
        console.error('getMyTimetable error:', error);
        res.status(500).json({ success: false, message: 'Timetable not configured' });
    }
};

exports.updateBulk = async (req, res) => {
    try {
        const { branch_id, year, semester, entries } = req.body;
        if (!branch_id || !year || !semester || !Array.isArray(entries)) {
            return res.status(400).json({ success: false, message: 'branch_id, year, semester, and entries array are required' });
        }

        // Use a transaction for bulk update
        const connection = await masterPool.getConnection();
        await connection.beginTransaction();

        try {
            // Option 1: Delete existing for this context and re-insert
            await connection.query(
                'DELETE FROM timetable_entries WHERE branch_id = ? AND year_of_study = ? AND semester_number = ?',
                [branch_id, year, semester]
            );

            if (entries.length > 0) {
                const values = entries.map(e => [
                    branch_id,
                    year,
                    semester,
                    e.day_of_week,
                    e.period_slot_id,
                    e.subject_id || null,
                    e.type || 'subject',
                    e.custom_label || null,
                    e.span || 1
                ]);

                await connection.query(
                    `INSERT INTO timetable_entries (branch_id, year_of_study, semester_number, day_of_week, period_slot_id, subject_id, type, custom_label, span)
           VALUES ?`,
                    [values]
                );
            }

            await connection.commit();
            res.json({ success: true, message: 'Timetable updated successfully' });
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }
    } catch (error) {
        console.error('timetable bulk update error:', error);
        res.status(500).json({ success: false, message: 'Failed to update timetable' });
    }
};

exports.saveEntry = async (req, res) => {
    try {
        const { branch_id, year, semester, day_of_week, period_slot_id, subject_id, type, custom_label, span } = req.body;

        await masterPool.query(
            `INSERT INTO timetable_entries (branch_id, year_of_study, semester_number, day_of_week, period_slot_id, subject_id, type, custom_label, span)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE 
                subject_id = VALUES(subject_id),
                type = VALUES(type),
                custom_label = VALUES(custom_label),
                span = VALUES(span)`,
            [branch_id, year, semester, day_of_week, period_slot_id, subject_id || null, type || 'subject', custom_label || null, span || 1]
        );

        res.json({ success: true, message: 'Entry saved' });
    } catch (error) {
        console.error('timetable save entry error:', error);
        res.status(500).json({ success: false, message: 'Failed to save entry' });
    }
};

exports.removeEntry = async (req, res) => {
    try {
        const { id } = req.params;
        await masterPool.query('DELETE FROM timetable_entries WHERE id = ?', [id]);
        res.json({ success: true, message: 'Entry removed' });
    } catch (error) {
        console.error('timetable remove entry error:', error);
        res.status(500).json({ success: false, message: 'Failed to remove entry' });
    }
};
