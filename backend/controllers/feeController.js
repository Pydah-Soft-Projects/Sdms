const FeeHead = require('../MongoDb-Models/FeeHead');
const StudentFee = require('../MongoDb-Models/StudentFee');
const FeeStructure = require('../MongoDb-Models/FeeStructure'); // Added FeeStructure
const Transaction = require('../MongoDb-Models/Transaction');
const DefaultLateFeeConfig = require('../MongoDb-Models/DefaultLateFeeConfig');
const ServiceLateFeeConfig = require('../MongoDb-Models/ServiceLateFeeConfig');
const {
  isDeclarationConcessionTxn,
  resolveEffectiveTerms,
  allocateTermBalances
} = require('../utils/termConcessionAllocation');
const mongoose = require('mongoose');
const { masterPool } = require('../config/database'); // Import MySQL pool
const { buildStructureFromDbRow } = require('../utils/courseAcademicStructure');

const escapeRegex = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseStudentYearNumber = (rawYear, academicYear, batch) => {
  if (rawYear !== undefined && rawYear !== null && rawYear !== '') {
    if (typeof rawYear === 'number' && !Number.isNaN(rawYear) && rawYear > 0) {
      return rawYear;
    }
    const match = String(rawYear).match(/\d+/);
    if (match) {
      const parsed = Number(match[0]);
      if (parsed > 0) return parsed;
    }
  }
  if (academicYear && batch) {
    const ayMatch = String(academicYear).match(/(\d{4})/);
    const batchMatch = String(batch).match(/(\d{4})/);
    if (ayMatch && batchMatch) {
      const derived = Number(ayMatch[1]) - Number(batchMatch[1]) + 1;
      if (derived >= 1 && derived <= 10) return derived;
    }
  }
  return null;
};

// Helper to format currency
const formatCurrency = (amount) => {
  return Number(amount || 0).toFixed(2);
};

// Get Filter Options for Fee Dashboard
exports.getFilterOptions = async (req, res) => {
  try {
    const academicYears = await StudentFee.distinct('academicYear');
    const colleges = await StudentFee.distinct('college');
    const courses = await StudentFee.distinct('course');
    const branches = await StudentFee.distinct('branch');

    res.json({
      success: true,
      filters: {
        academicYears,
        colleges,
        courses,
        branches
      }
    });
  } catch (error) {
    console.error('Error fetching filter options:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch filter options' });
  }
};

// Get All Fee Headers
exports.getFeeHeaders = async (req, res) => {
  try {
    const headers = await FeeHead.find().sort({ name: 1 });
    res.json({ success: true, headers });
  } catch (error) {
    console.error('Error fetching fee headers:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch fee headers' });
  }
};

// Create a new Fee Header
exports.createFeeHeader = async (req, res) => {
  try {
    const { name, code, description } = req.body;

    const existing = await FeeHead.findOne({ $or: [{ name }, { code }] });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Fee Head with this name or code already exists' });
    }

    const newHeader = new FeeHead({ name, code, description });
    await newHeader.save();

    res.status(201).json({ success: true, header: newHeader, message: 'Fee Head created successfully' });
  } catch (error) {
    console.error('Error creating fee header:', error);
    res.status(500).json({ success: false, message: 'Failed to create fee header' });
  }
};

// Update Fee Header
exports.updateFeeHeader = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, description } = req.body;

    const updatedHeader = await FeeHead.findByIdAndUpdate(
      id,
      { name, code, description },
      { new: true, runValidators: true }
    );

    if (!updatedHeader) {
      return res.status(404).json({ success: false, message: 'Fee Head not found' });
    }

    res.json({ success: true, header: updatedHeader, message: 'Fee Head updated successfully' });
  } catch (error) {
    console.error('Error updating fee header:', error);
    res.status(500).json({ success: false, message: 'Failed to update fee header' });
  }
};

// Delete Fee Header
exports.deleteFeeHeader = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if used in StudentFee
    const usageCount = await StudentFee.countDocuments({ feeHead: id });
    if (usageCount > 0) {
      return res.status(400).json({ success: false, message: 'Cannot delete Fee Head as it is assigned to students' });
    }

    const deleted = await FeeHead.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Fee Head not found' });
    }

    res.json({ success: true, message: 'Fee Head deleted successfully' });
  } catch (error) {
    console.error('Error deleting fee header:', error);
    res.status(500).json({ success: false, message: 'Failed to delete fee header' });
  }
};

// Get Students with Fee Summary
exports.getStudentsWithFees = async (req, res) => {
  try {
    const { page = 1, limit = 10, college, course, branch, academicYear, search } = req.query;
    const skip = (page - 1) * limit;

    const pipeline = [];

    // Match filters (exclude inactive or cancelled fees)
    const matchStage = {
      status: { $nin: ['inactive', 'cancelled'] }
    };
    if (college) matchStage.college = college;
    if (course) matchStage.course = course;
    if (branch) matchStage.branch = branch;
    if (academicYear) matchStage.academicYear = academicYear;
    if (search) {
      matchStage.$or = [
        { studentName: { $regex: search, $options: 'i' } },
        { studentId: { $regex: search, $options: 'i' } }
      ];
    }

    if (Object.keys(matchStage).length > 0) {
      pipeline.push({ $match: matchStage });
    }

    // Group by student to calculate totals
    pipeline.push({
      $group: {
        _id: '$studentId',
        studentName: { $first: '$studentName' },
        college: { $first: '$college' },
        course: { $first: '$course' },
        branch: { $first: '$branch' },
        academicYear: { $first: '$academicYear' }, // Simplification: taking first found
        totalFee: { $sum: '$amount' }
      }
    });

    // Pagination facet
    const facetPipeline = [
      {
        $facet: {
          metadata: [{ $count: "total" }],
          data: [{ $skip: parseInt(skip) }, { $limit: parseInt(limit) }]
        }
      }
    ];

    pipeline.push(...facetPipeline);

    const result = await StudentFee.aggregate(pipeline);
    const studentsData = result[0].data;
    const totalCount = result[0].metadata[0] ? result[0].metadata[0].total : 0;

    // Fetch payments for these students to calculate paid/due
    const studentIds = studentsData.map(s => s._id);
    const payments = await Transaction.aggregate([
      { $match: { studentId: { $in: studentIds }, transactionType: 'DEBIT' } }, // DEBIT is payment
      { $group: { _id: '$studentId', totalPaid: { $sum: '$amount' } } }
    ]);

    const paymentsMap = {};
    payments.forEach(p => {
      paymentsMap[p._id] = p.totalPaid;
    });

    const formattedStudents = studentsData.map(student => {
      const paid = paymentsMap[student._id] || 0;
      return {
        studentId: student._id,
        name: student.studentName,
        college: student.college,
        course: student.course,
        branch: student.branch,
        totalFee: student.totalFee,
        paidAmount: paid,
        dueAmount: student.totalFee - paid
      };
    });

    res.json({
      success: true,
      students: formattedStudents,
      pagination: {
        total: totalCount,
        page: parseInt(page),
        pages: Math.ceil(totalCount / limit)
      }
    });

  } catch (error) {
    console.error('Error fetching students with fees:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch students' });
  }
};

// Get Detailed Fee Info for a Single Student
// UPDATED: Fetches student, branch/course duration, and active session from SQL + FeeStructure/StudentFee/Transaction from MongoDB
exports.getStudentFeeDetails = async (req, res) => {
  try {
    const { studentId } = req.params;
    const rawLookup = String(studentId || '').trim();

    // 1. Fetch Student Details + Course/Branch Duration from SQL
    const [students] = await masterPool.query(
      `SELECT 
         s.id, s.admission_number, s.pin_no, s.student_name, s.college, s.course, s.branch, s.batch,
         s.current_year, s.current_semester, s.stud_type, s.is_scholar_applicable,
         COALESCE(s.college_id, colleges.id) as resolved_college_id,
         COALESCE(s.course_id, courses.id) as resolved_course_id,
         COALESCE(s.branch_id, course_branches.id) as resolved_branch_id,
         colleges.code as college_code,
         colleges.name as college_name,
         courses.code as course_code,
         courses.name as course_name,
         courses.total_years,
         courses.semesters_per_year,
         courses.year_semester_config,
         course_branches.name as branch_name,
         course_branches.code as branch_code,
         course_branches.total_years as branch_total_years,
         course_branches.semesters_per_year as branch_semesters_per_year,
         course_branches.year_semester_config as branch_year_semester_config,
         s.student_data
       FROM students s 
       LEFT JOIN colleges ON (s.college_id = colleges.id OR s.college COLLATE utf8mb4_unicode_ci = colleges.name COLLATE utf8mb4_unicode_ci)
       LEFT JOIN courses ON (s.course_id = courses.id OR (s.course COLLATE utf8mb4_unicode_ci = courses.name COLLATE utf8mb4_unicode_ci AND (courses.college_id = colleges.id OR courses.college_id IS NULL)))
       LEFT JOIN course_branches ON (
         s.branch_id = course_branches.id
         OR (
           s.branch COLLATE utf8mb4_unicode_ci = course_branches.name COLLATE utf8mb4_unicode_ci
           AND (course_branches.course_id = COALESCE(s.course_id, courses.id) OR course_branches.course_id IS NULL)
         )
       )
       WHERE s.admission_number = ? OR s.pin_no = ? OR s.id = ?
       LIMIT 1`,
      [rawLookup, rawLookup, /^\d+$/.test(rawLookup) ? Number(rawLookup) : 0]
    );

    if (!students || students.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found in database' });
    }

    const student = students[0];
    const primaryAdmissionNo = student.admission_number || rawLookup;

    // Resolve authoritative course/branch duration & active year
    const academicStructure = buildStructureFromDbRow(student);
    const totalYears = academicStructure.totalYears;
    const rawCurrentYear = Number(student.current_year) || 1;
    const activeYear = Math.min(Math.max(1, rawCurrentYear), totalYears);

    // Parse student_data for fallback college / category / batch metadata
    let collegeName = student.college_name || student.college || 'Pydah Group';
    let studentDataObj = {};
    if (student.student_data) {
      try {
        studentDataObj = typeof student.student_data === 'string'
          ? JSON.parse(student.student_data)
          : (student.student_data || {});
        if (studentDataObj.college) collegeName = studentDataObj.college;
        else if (studentDataObj.College) collegeName = studentDataObj.College;
      } catch (e) {
        console.error('Error parsing student_data:', e);
      }
    }

    // Resolve active session label (academic year) from semesters/academic_years or batch+current_year
    let activeSession = null;
    try {
      const [semRows] = await masterPool.query(
        `SELECT ay.year_label
         FROM semesters sem
         LEFT JOIN academic_years ay ON sem.academic_year_id = ay.id
         WHERE sem.course_id = ?
           AND sem.year_of_study = ?
           AND (sem.batch = ? OR sem.batch IS NULL)
         ORDER BY sem.batch DESC, sem.semester_number DESC
         LIMIT 1`,
        [student.resolved_course_id || 0, activeYear, student.batch || '']
      );
      if (semRows && semRows.length > 0 && semRows[0].year_label) {
        activeSession = semRows[0].year_label;
      }
    } catch (_) {}

    if (!activeSession && student.batch) {
      const batchMatch = String(student.batch).match(/(\d{4})/);
      if (batchMatch) {
        const startYr = Number(batchMatch[1]) + activeYear - 1;
        activeSession = `${startYr}-${startYr + 1}`;
      }
    }

    // Collect all known student identifiers (admission_number, pin_no, roll_number, internal id)
    const studentIdSet = new Set(
      [rawLookup, student.admission_number, student.pin_no, String(student.id)]
        .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
        .filter(Boolean)
    );
    try {
      const [rollRows] = await masterPool.query(
        'SELECT roll_number FROM student_roll_numbers WHERE student_id = ? LIMIT 1',
        [student.id]
      );
      if (rollRows && rollRows.length > 0 && rollRows[0].roll_number) {
        studentIdSet.add(String(rollRows[0].roll_number).trim());
      }
    } catch (_) {}

    const studentIdRegexes = Array.from(studentIdSet).map(
      (idVal) => new RegExp(`^${escapeRegex(idVal)}$`, 'i')
    );

    // 2. --- JIT CLUB FEE SYNC ---
    try {
      const internalStudentId = student.id;
      if (internalStudentId) {
        const [approvedClubs] = await masterPool.query(`
                SELECT c.name, c.membership_fee 
                FROM club_members cm
                JOIN clubs c ON cm.club_id = c.id
                WHERE cm.student_id = ? AND (cm.status = 'approved' OR cm.status = 'pending') AND c.membership_fee > 0
            `, [internalStudentId]);

        if (approvedClubs.length > 0) {
          let feeHead = await FeeHead.findOne({ name: 'Club Fee' });
          if (!feeHead) {
            feeHead = await FeeHead.create({
              name: 'Club Fee',
              code: 'CF',
              description: 'Club Fee',
              type: 'Individual',
              frequency: 'One-time',
              isActive: true
            });
          } else if (feeHead.description !== 'Club Fee') {
            feeHead.description = 'Club Fee';
            await feeHead.save();
          }

          for (const club of approvedClubs) {
            const expectedRemarks = club.name;

            const existingFee = await StudentFee.findOne({
              studentId: { $in: studentIdRegexes },
              feeHead: feeHead._id,
              remarks: { $in: [expectedRemarks, `Club Fee: ${club.name}`] }
            });

            if (existingFee && existingFee.remarks !== expectedRemarks) {
              existingFee.remarks = expectedRemarks;
              await existingFee.save();
            } else if (!existingFee) {
              await StudentFee.create({
                studentId: primaryAdmissionNo,
                studentName: student.student_name || 'Student',
                feeHead: feeHead._id,
                college: collegeName || 'NA',
                course: student.course || 'NA',
                branch: student.branch || 'NA',
                academicYear: activeSession || '2024-2025',
                studentYear: activeYear,
                semester: student.current_semester || 1,
                amount: Number(club.membership_fee),
                remarks: expectedRemarks
              });
              console.log(`[JIT SYNC] Created Club Fee for ${primaryAdmissionNo}: ${club.name}`);
            }
          }
        }
      }
    } catch (jitError) {
      console.error('[JIT Error] Failed to sync club fees:', jitError);
    }

    // 3. Fetch Applicable Fee Structures (case-insensitive across course/branch/batch variants for years 1..activeYear)
    const courseVariants = Array.from(
      new Set([student.course, student.course_name, student.course_code].map((v) => String(v || '').trim()).filter(Boolean))
    );
    const branchVariants = Array.from(
      new Set([student.branch, student.branch_name, student.branch_code].map((v) => String(v || '').trim()).filter(Boolean))
    );
    const batchRaw = String(student.batch || '').trim();
    const batchMatch = batchRaw.match(/(\d{4})/);
    const batchRegexes = [];
    if (batchRaw) {
      batchRegexes.push(new RegExp(`^${escapeRegex(batchRaw)}$`, 'i'));
    }
    if (batchMatch) {
      const startYear = batchMatch[1];
      batchRegexes.push(new RegExp(`^${escapeRegex(startYear)}(?:\\s*-\\s*\\d{2,4})?$`, 'i'));
    }

    let feeStructures = [];
    if (courseVariants.length > 0 && branchVariants.length > 0 && batchRegexes.length > 0) {
      const structureQuery = {
        course: { $in: courseVariants.map((c) => new RegExp(`^${escapeRegex(c)}$`, 'i')) },
        branch: { $in: branchVariants.map((b) => new RegExp(`^${escapeRegex(b)}$`, 'i')) },
        batch: { $in: batchRegexes },
        studentYear: { $lte: activeYear }
      };

      const rawStructures = await FeeStructure.find(structureQuery).populate('feeHead').lean();

      // Prefer matching college and student category (stud_type) when multiple structures exist
      const collegeCandidates = new Set(
        [collegeName, student.college, student.college_name, student.college_code]
          .map((v) => String(v || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const hasCollegeMatch = rawStructures.some((fs) =>
        collegeCandidates.has(String(fs.college || '').trim().toLowerCase())
      );
      const collegeFiltered = hasCollegeMatch
        ? rawStructures.filter((fs) => collegeCandidates.has(String(fs.college || '').trim().toLowerCase()))
        : rawStructures;

      const studentCategory = String(
        student.stud_type || studentDataObj.stud_type || studentDataObj.category || ''
      ).trim().toLowerCase();

      if (studentCategory) {
        const yearsWithCategoryMatch = new Set(
          collegeFiltered
            .filter((fs) => String(fs.category || '').trim().toLowerCase() === studentCategory)
            .map((fs) => Number(fs.studentYear))
        );
        feeStructures = collegeFiltered.filter((fs) => {
          const yr = Number(fs.studentYear);
          if (!yearsWithCategoryMatch.has(yr)) return true;
          return String(fs.category || '').trim().toLowerCase() === studentCategory;
        });
      } else {
        feeStructures = collegeFiltered;
      }
    }

    // 4. Fetch Transactions, Individual Fees, Term Configs, and Semester Start Dates
    const [rawTransactions, rawIndividualFees, serviceConfigs, defaultConfigs] = await Promise.all([
      Transaction.find({
        studentId: { $in: studentIdRegexes }
      }).sort({ paymentDate: -1 }).populate('feeHead').lean(),
      StudentFee.find({
        studentId: { $in: studentIdRegexes },
        status: { $nin: ['inactive', 'cancelled'] }
      }).populate('feeHead').lean(),
      ServiceLateFeeConfig.find({ isActive: true }).lean(),
      DefaultLateFeeConfig.find({ isActive: true }).lean()
    ]);

    const resolvedCollege = student.college_name || student.college || (collegeName !== 'Pydah Group' ? collegeName : null);
    let semesterRows = [];
    try {
      const batchKey = batchMatch ? batchMatch[1] : String(student.batch || '').split('-')[0].trim();
      if (courseVariants.length > 0) {
        let semQuery = `
          SELECT s.semester_number, s.start_date, s.year_of_study, c.name AS course_name, cl.name AS college_name, s.batch
          FROM semesters s
          JOIN courses c ON s.course_id = c.id
          JOIN colleges cl ON s.college_id = cl.id
          WHERE s.start_date IS NOT NULL AND c.name IN (${courseVariants.map(() => '?').join(',')})
        `;
        const semParams = [...courseVariants];
        if (resolvedCollege) {
          semQuery += ' AND cl.name = ?';
          semParams.push(resolvedCollege);
        }
        if (batchKey) {
          semQuery += ' AND s.batch = ?';
          semParams.push(batchKey);
        }
        [semesterRows] = await masterPool.query(semQuery, semParams);
      }
    } catch (semErr) {
      console.warn('[FeeDetails] Unable to load semesters start_date:', semErr.message);
    }

    // Fetch student scholarship eligibility records (mirrors Fees Due Reports)
    let scholarshipRows = [];
    try {
      if (student.id) {
        const [schRows] = await masterPool.query(
          'SELECT student_id, student_year, student_semester, eligible FROM student_scholarship WHERE student_id = ?',
          [student.id]
        );
        scholarshipRows = schRows || [];
      }
    } catch (schErr) {
      console.warn('[FeeDetails] Unable to load student_scholarship:', schErr.message);
    }

    const getScholarshipStatus = (year, semester) => {
      const yr = Number(year);
      const currentYearRecords = scholarshipRows.filter((r) => Number(r.student_year) === yr);

      if (currentYearRecords.length > 0) {
        if (semester) {
          const sem = Number(semester);
          const match = currentYearRecords.find((r) => Number(r.student_semester) === sem);
          if (match) return match.eligible;
          const yearlyMatch = currentYearRecords.find((r) => !r.student_semester);
          if (yearlyMatch) return yearlyMatch.eligible;
          return null;
        }
        const hasEligible = currentYearRecords.some(
          (r) => String(r.eligible || '').toLowerCase() === 'eligible'
        );
        return hasEligible ? 'eligible' : currentYearRecords[0].eligible;
      }

      const prevYear = yr - 1;
      if (prevYear > 0) {
        const prevYearMatch = scholarshipRows.find(
          (r) => Number(r.student_year) === prevYear && Number(r.student_semester) === 2
        );
        if (prevYearMatch) return prevYearMatch.eligible;

        const prevYearYearlyMatch = scholarshipRows.find(
          (r) => Number(r.student_year) === prevYear && !r.student_semester
        );
        if (prevYearYearlyMatch) return prevYearYearlyMatch.eligible;
      }

      return student.is_scholar_applicable ? 'eligible' : null;
    };

    const transactions = rawTransactions.map((t) => {
      const normalizedYear = parseStudentYearNumber(t.studentYear, t.academicYear, student.batch);
      return {
        ...t,
        studentYear: normalizedYear ? String(normalizedYear) : t.studentYear
      };
    });

    const individualFees = rawIndividualFees.map((f) => {
      const normalizedYear = parseStudentYearNumber(f.studentYear, f.academicYear, student.batch) || activeYear;
      return {
        ...f,
        studentYear: normalizedYear
      };
    });

    // Build lookup maps for structures and service term configs
    const structureMap = {};
    feeStructures.forEach((fs) => {
      if (!fs.feeHead || !fs.feeHead._id) return;
      const yr = parseStudentYearNumber(fs.studentYear, fs.academicYear, student.batch) || fs.studentYear;
      const key = `${fs.feeHead._id.toString()}-${yr}-${fs.semester || 'null'}`;
      if (!structureMap[key]) structureMap[key] = fs;
    });

    const serviceTermsMap = {};
    (serviceConfigs || []).forEach((cfg) => {
      if (!cfg.applicableFeeHead || !cfg.academicYear) return;
      const termsCount = Number(cfg.defaultTermsCount) || (cfg.defaultTerms || []).length || 1;
      const rule = (cfg.lateFeeRules || []).find((r) => Number(r.termsCount) === termsCount);
      const fallbackDefault = (defaultConfigs || []).find((c) => Number(c.termsCount) === termsCount);
      const terms = (cfg.defaultTerms || [])
        .filter((t) => t && Number(t.percentage) > 0)
        .map((t, idx) => {
          const termNum = Number(t.termNumber) || idx + 1;
          const rt = rule?.terms?.find((item) => Number(item.termNumber) === termNum);
          const dt = fallbackDefault?.terms?.find((item) => Number(item.termNumber) === termNum);
          return {
            termNumber: termNum,
            percentage: Number(t.percentage) || 0,
            dueDateMode: rt?.dueDateMode || dt?.dueDateMode || 'offset',
            referenceSemester: rt?.referenceSemester || dt?.referenceSemester || 1,
            dueOffsetDays: (rt?.dueOffsetDays !== undefined && rt?.dueOffsetDays !== null)
              ? Number(rt.dueOffsetDays)
              : (Number(dt?.dueOffsetDays) || 0),
            fixedDueDate: rt?.fixedDueDate || dt?.fixedDueDate || null,
            dueDescription: rt?.dueDescription || dt?.dueDescription || `Term ${termNum}`
          };
        });
      if (terms.length > 0) {
        serviceTermsMap[`${cfg.applicableFeeHead.toString()}|${String(cfg.academicYear).trim()}`] = terms;
      }
    });

    const formatLocalDate = (d) => {
      if (!d) return null;
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return null;
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const day = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    const resolveTermDueDate = (term, isServiceRule, studentYear, struct) => {
      if (isServiceRule && !term.dueDateMode) return null;
      const mode = term.dueDateMode === 'fixed' ? 'fixed' : 'offset';
      if (mode === 'fixed') {
        return term.fixedDueDate || null;
      }
      const batchVal = struct ? struct.batch : student.batch;
      const batchKey = String(batchVal || '').split('-')[0].trim();
      if (!batchKey) return null;
      const targetSem = isServiceRule
        ? (Number(term.referenceSemester) || 1)
        : (Number(term.referenceSemester) || Number(struct?.semester) || 1);

      const semMatch = (semesterRows || []).find((s) =>
        Number(s.semester_number) === targetSem &&
        (!resolvedCollege || s.college_name === resolvedCollege) &&
        courseVariants.some((cv) => cv.toLowerCase() === String(s.course_name || '').toLowerCase()) &&
        String(s.batch) === batchKey &&
        Number(s.year_of_study) === Number(studentYear)
      );
      if (!semMatch || !semMatch.start_date) return null;
      const dueDate = new Date(semMatch.start_date);
      dueDate.setDate(dueDate.getDate() + (Number(term.dueOffsetDays) || 0));
      dueDate.setHours(0, 0, 0, 0);
      return dueDate;
    };

    // 5. Merge Individual Fees & Deduplicated FeeStructures
    const individualFeeKeys = new Set();
    individualFees.forEach((f) => {
      if (f.feeHead && f.feeHead._id) {
        const sem = f.semester ? f.semester.toString() : '0';
        individualFeeKeys.add(`${f.feeHead._id.toString()}-${f.studentYear}-${sem}`);
      }
    });

    const rawFeesList = [];
    const seenStructureKeys = new Set();
    feeStructures.forEach((fs) => {
      if (fs.feeHead && fs.feeHead._id) {
        const yr = parseStudentYearNumber(fs.studentYear, fs.academicYear, student.batch) || fs.studentYear;
        const sem = fs.semester ? fs.semester.toString() : '0';
        const key = `${fs.feeHead._id.toString()}-${yr}-${sem}`;
        if (!individualFeeKeys.has(key) && !seenStructureKeys.has(key)) {
          seenStructureKeys.add(key);
          rawFeesList.push({
            _id: fs._id,
            feeHead: fs.feeHead,
            amount: Number(fs.amount) || 0,
            academicYear: student.batch,
            studentYear: Number(yr) || 1,
            semester: fs.semester || null,
            remarks: fs.description || 'Fee Structure',
            isActive: true,
            status: 'active',
            isStructure: true,
            terms: fs.terms || []
          });
        }
      }
    });

    individualFees.forEach((f) => {
      rawFeesList.push({
        ...f,
        amount: Number(f.amount) || 0,
        studentYear: Number(f.studentYear) || 1
      });
    });

    // 6. Match active transactions to fee items
    const itemStats = rawFeesList.map((item) => ({
      item,
      totalAmount: Number(item.amount) || 0,
      paidAmount: 0,
      concessionAmount: 0,
      declarationConcessionAmount: 0,
      applicationConcessionAmount: 0
    }));

    let globalCreditPool = 0;
    const activeTxns = transactions.filter((t) => !t.status || t.status === 'active');

    activeTxns.forEach((t) => {
      const amt = Number(t.amount) || 0;
      const tHeadId = t.feeHead?._id ? t.feeHead._id.toString() : (t.feeHead ? t.feeHead.toString() : null);
      if (!tHeadId) {
        if (t.transactionType === 'CREDIT') {
          globalCreditPool += amt;
        }
        return;
      }

      const tYear = Number(t.studentYear) || 1;
      const tSem = t.semester ? Number(t.semester) : null;
      const tRemarks = String(t.remarks || '').trim();

      let target = itemStats.find((s) => {
        const sHeadId = s.item.feeHead?._id ? s.item.feeHead._id.toString() : String(s.item.feeHead || '');
        if (sHeadId !== tHeadId || Number(s.item.studentYear) !== tYear) return false;
        if (tSem && s.item.semester && Number(s.item.semester) !== tSem) return false;
        if (tRemarks && s.item.remarks && String(s.item.remarks).trim() === tRemarks) return true;
        return false;
      });
      if (!target) {
        target = itemStats.find((s) => {
          const sHeadId = s.item.feeHead?._id ? s.item.feeHead._id.toString() : String(s.item.feeHead || '');
          return sHeadId === tHeadId && Number(s.item.studentYear) === tYear && (!tSem || !s.item.semester || Number(s.item.semester) === tSem);
        });
      }
      if (!target) {
        target = itemStats.find((s) => {
          const sHeadId = s.item.feeHead?._id ? s.item.feeHead._id.toString() : String(s.item.feeHead || '');
          return sHeadId === tHeadId && Number(s.item.studentYear) === tYear;
        });
      }
      if (!target) return;

      if (t.transactionType === 'DEBIT') {
        if (tRemarks === 'Extra Demand as per declaration') {
          target.totalAmount += amt;
        } else {
          target.paidAmount += amt;
        }
      } else if (t.transactionType === 'CREDIT') {
        target.concessionAmount += amt;
        if (isDeclarationConcessionTxn(t)) {
          target.declarationConcessionAmount += amt;
        } else {
          target.applicationConcessionAmount += amt;
        }
      }
    });

    if (globalCreditPool > 0) {
      const sortedForGlobal = [...itemStats].sort((a, b) => Number(a.item.studentYear) - Number(b.item.studentYear));
      sortedForGlobal.forEach((s) => {
        const remDue = Math.max(0, s.totalAmount - s.paidAmount - s.concessionAmount);
        if (remDue > 0 && globalCreditPool > 0) {
          const take = Math.min(remDue, globalCreditPool);
          s.concessionAmount += take;
          s.applicationConcessionAmount += take;
          globalCreditPool -= take;
        }
      });
    }

    // 7. Compute termBalances, dueDates, isActiveTerm, activeDue, previousDue
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const asOnDate = formatLocalDate(today);

    let totalFee = 0;
    let totalPaid = 0;
    let totalConcession = 0;
    let totalDueAmount = 0;
    let totalScholarshipExempted = 0;
    let previousDue = 0;
    let currentYearActiveDue = 0;
    const currentYearTermDuesMap = {};
    const currentYearTermDatesMap = {};

    const batchStartYr = batchMatch ? Number(batchMatch[1]) : null;
    const resolveAcademicYearForStudentYear = (yr) => {
      const y = Number(yr) || 1;
      if (y === activeYear && activeSession) return activeSession;
      if (batchStartYr) return `${batchStartYr + y - 1}-${batchStartYr + y}`;
      return activeSession || String(student.batch || '').trim();
    };

    const feesList = itemStats.map((s) => {
      const item = s.item;
      const headIdStr = item.feeHead?._id ? item.feeHead._id.toString() : String(item.feeHead || '');
      const headCode = String(item.feeHead?.code || '').toUpperCase();
      const headName = String(item.feeHead?.name || '').toUpperCase();
      const isHostel = headCode === 'HST01' || headName.includes('HOSTEL');
      const isTransport = headCode === 'TRN' || headCode === 'TRN01' || headName.includes('TRANSPORT');
      const isService = isHostel || isTransport;

      const structKey = `${headIdStr}-${item.studentYear}-${item.semester || 'null'}`;
      const matchedStructure = structureMap[structKey];
      const itemSessionAY = /^\d{4}-\d{4}$/.test(String(item.academicYear || '').trim())
        ? String(item.academicYear).trim()
        : resolveAcademicYearForStudentYear(item.studentYear);
      const serviceTerms = isService
        ? (serviceTermsMap[`${headIdStr}|${itemSessionAY}`] ||
           (Number(item.studentYear) === activeYear && activeSession
             ? serviceTermsMap[`${headIdStr}|${activeSession}`]
             : null))
        : null;
      const rawTerms = serviceTerms || (Array.isArray(item.terms) && item.terms.length > 0 ? item.terms : matchedStructure?.terms);
      const effectiveTerms = resolveEffectiveTerms(rawTerms, s.totalAmount);
      const defCfg = (defaultConfigs || []).find((c) => Number(c.termsCount) === effectiveTerms.length);

      const resolvedTerms = [...effectiveTerms]
        .sort((a, b) => Number(a.termNumber) - Number(b.termNumber))
        .map((st, idx) => {
          const dt = defCfg ? (defCfg.terms || []).find((t) => Number(t.termNumber) === Number(st.termNumber)) : null;
          const timingTerm = {
            ...st,
            dueDateMode: st.dueDateMode || dt?.dueDateMode || 'offset',
            referenceSemester: st.referenceSemester || dt?.referenceSemester || 1,
            dueOffsetDays: (st.dueOffsetDays !== undefined && st.dueOffsetDays !== 0)
              ? Number(st.dueOffsetDays)
              : (Number(dt?.dueOffsetDays) || 0),
            fixedDueDate: st.fixedDueDate || dt?.fixedDueDate || null
          };
          const dueDateVal = (isService && !serviceTerms)
            ? null
            : resolveTermDueDate(timingTerm, isService, item.studentYear, matchedStructure);

          let isTermActive = false;
          if (dueDateVal) {
            const dd = new Date(dueDateVal);
            dd.setHours(0, 0, 0, 0);
            isTermActive = today >= dd;
          }

          return {
            ...st,
            termNumber: Number(st.termNumber) || idx + 1,
            dueDate: dueDateVal ? formatLocalDate(dueDateVal) : null,
            isActiveTerm: isTermActive
          };
        });

      const allocation = allocateTermBalances({
        totalAmount: s.totalAmount,
        terms: resolvedTerms,
        paidAmount: s.paidAmount,
        declarationConcession: s.declarationConcessionAmount,
        applicationConcession: s.applicationConcessionAmount
      });

      const termBalances = (allocation.terms || []).map((tb) => {
        const orig = resolvedTerms.find((t) => Number(t.termNumber) === Number(tb.termNumber));
        return {
          ...tb,
          dueDate: orig?.dueDate || null,
          isActiveTerm: Boolean(orig?.isActiveTerm)
        };
      });

      const rawItemDue = Math.max(0, s.totalAmount - s.paidAmount - s.concessionAmount);
      const isItemActive = item.isActive !== false && item.status !== 'cancelled';

      const studentScholarStatus = getScholarshipStatus(item.studentYear, item.semester) || 'not_eligible';
      const isStudentScholarEligible = String(studentScholarStatus).toLowerCase() === 'eligible';
      const isScholarshipApplicable = Boolean(
        item.isScholarshipApplicable || matchedStructure?.isScholarshipApplicable
      );
      const isScholarshipExempted = isStudentScholarEligible && isScholarshipApplicable && !isService;
      const itemDue = isScholarshipExempted ? 0 : rawItemDue;

      const effectiveTermBalances = isScholarshipExempted
        ? termBalances.map((tb) => ({ ...tb, balance: 0 }))
        : termBalances;

      if (isItemActive) {
        totalFee += s.totalAmount;
        totalPaid += s.paidAmount;
        totalConcession += s.concessionAmount;
        if (isScholarshipExempted) {
          totalScholarshipExempted += rawItemDue;
        } else {
          totalDueAmount += itemDue;
        }

        const yr = Number(item.studentYear) || 1;
        if (!isScholarshipExempted) {
          if (yr < activeYear) {
            previousDue += itemDue;
          } else if (yr === activeYear) {
            effectiveTermBalances.forEach((tb) => {
              const tNum = Number(tb.termNumber) || 1;
              currentYearTermDuesMap[tNum] = (currentYearTermDuesMap[tNum] || 0) + (Number(tb.balance) || 0);
              if (tb.dueDate && !currentYearTermDatesMap[tNum]) {
                currentYearTermDatesMap[tNum] = tb.dueDate;
              }
              if (tb.isActiveTerm) {
                currentYearActiveDue += (Number(tb.balance) || 0);
              }
            });
          }
        }
      }

      return {
        ...item,
        amount: s.totalAmount,
        totalAmount: s.totalAmount,
        paidAmount: s.paidAmount,
        concessionAmount: s.concessionAmount,
        dueAmount: itemDue,
        rawDueAmount: rawItemDue,
        isScholarshipApplicable,
        studentScholarStatus,
        isScholarshipExempted,
        scholarshipExemptedAmount: isScholarshipExempted ? rawItemDue : 0,
        terms: effectiveTermBalances.map((tb) => ({
          termNumber: tb.termNumber,
          percentage: tb.percentage,
          amount: tb.termTarget,
          dueDate: tb.dueDate,
          isActiveTerm: tb.isActiveTerm
        })),
        termBalances: effectiveTermBalances
      };
    });

    const maxTermNum = Math.max(1, ...Object.keys(currentYearTermDuesMap).map(Number));
    const termDues = [];
    const termDueDates = [];
    for (let i = 1; i <= maxTermNum; i++) {
      termDues.push(currentYearTermDuesMap[i] || 0);
      termDueDates.push(currentYearTermDatesMap[i] || null);
    }

    const activeDue = Math.max(0, previousDue + currentYearActiveDue);

    res.json({
      success: true,
      studentId: primaryAdmissionNo,
      studentDetails: {
        name: student.student_name,
        admissionNumber: primaryAdmissionNo,
        pinNo: student.pin_no || null,
        course: student.course,
        branch: student.branch || student.branch_name,
        branchCode: student.branch_code || null,
        batch: student.batch,
        currentYear: activeYear,
        currentSemester: student.current_semester || 1,
        totalYears,
        courseDuration: totalYears,
        semestersPerYear: academicStructure.semestersPerYear,
        activeSession,
        collegeCode: student.college_code || student.resolved_college_id,
        courseCode: student.course_code || student.resolved_course_id,
        collegeName: student.college_name || collegeName,
      },
      summary: {
        totalFee,
        totalPaid,
        totalConcession,
        dueAmount: totalDueAmount,
        previousDue,
        activeDue,
        scholarshipExemptedAmount: totalScholarshipExempted,
        scholarshipStatus: getScholarshipStatus(activeYear, student.current_semester) || 'not_eligible',
        termDues,
        termDueDates,
        asOnDate
      },
      fees: feesList,
      transactions
    });

  } catch (error) {
    console.error('Error fetching student fee details:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch student fee details' });
  }
};

// Update Student Fees (Manual Add/Edit)
exports.updateStudentFees = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { feeHeadId, amount, academicYear, studentYear, semester, remarks } = req.body;

    // Validation...

    const feeHead = await FeeHead.findById(feeHeadId);
    if (!feeHead) return res.status(404).json({ success: false, message: 'Fee Head not found' });

    // We need college/course/etc for the student. Assuming it's passed or we fetch it.
    const { college, course, branch, studentName } = req.body;

    const newFee = new StudentFee({
      studentId,
      studentName,
      feeHead: feeHeadId,
      college,
      course,
      branch,
      academicYear,
      studentYear,
      semester,
      amount,
      remarks
    });

    await newFee.save();
    res.json({ success: true, message: 'Fee added successfully', fee: newFee });

  } catch (error) {
    console.error('Error updating student fees:', error);
    res.status(500).json({ success: false, message: 'Failed to update student fees' });
  }
};
