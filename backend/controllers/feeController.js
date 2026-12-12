const FeeHead = require('../MongoDb-Models/FeeHead');
const StudentFee = require('../MongoDb-Models/StudentFee');
const FeeStructure = require('../MongoDb-Models/FeeStructure'); // Added FeeStructure
const Transaction = require('../MongoDb-Models/Transaction');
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
         s.current_year, s.current_semester, s.stud_type,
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

    // 4. Fetch Transactions across all student identifiers
    const rawTransactions = await Transaction.find({
      studentId: { $in: studentIdRegexes }
    }).sort({ paymentDate: -1 }).populate('feeHead').lean();

    const transactions = rawTransactions.map((t) => {
      const normalizedYear = parseStudentYearNumber(t.studentYear, t.academicYear, student.batch);
      return {
        ...t,
        studentYear: normalizedYear ? String(normalizedYear) : t.studentYear
      };
    });

    // 5. Fetch Individual Fees & Merge with FeeStructures
    let totalFee = 0;
    const feesList = [];

    const rawIndividualFees = await StudentFee.find({
      studentId: { $in: studentIdRegexes },
      status: { $nin: ['inactive', 'cancelled'] }
    }).populate('feeHead').lean();

    const individualFees = rawIndividualFees.map((f) => {
      const normalizedYear = parseStudentYearNumber(f.studentYear, f.academicYear, student.batch) || activeYear;
      return {
        ...f,
        studentYear: normalizedYear
      };
    });

    // Key format: feeHeadId-studentYear-semester
    const individualFeeKeys = new Set();
    individualFees.forEach((f) => {
      if (f.feeHead && f.feeHead._id) {
        const sem = f.semester ? f.semester.toString() : '0';
        const key = `${f.feeHead._id.toString()}-${f.studentYear}-${sem}`;
        individualFeeKeys.add(key);
      }
    });

    // Deduplicate FeeStructures by feeHead-studentYear-semester in case multiple categories matched
    const seenStructureKeys = new Set();
    feeStructures.forEach((fs) => {
      if (fs.feeHead && fs.feeHead._id) {
        const yr = parseStudentYearNumber(fs.studentYear, fs.academicYear, student.batch) || fs.studentYear;
        const sem = fs.semester ? fs.semester.toString() : '0';
        const key = `${fs.feeHead._id.toString()}-${yr}-${sem}`;

        if (!individualFeeKeys.has(key) && !seenStructureKeys.has(key)) {
          seenStructureKeys.add(key);
          totalFee += Number(fs.amount) || 0;
          feesList.push({
            _id: fs._id,
            feeHead: fs.feeHead,
            amount: fs.amount,
            studentYear: yr,
            semester: fs.semester,
            remarks: fs.description || 'Fee Structure',
            isStructure: true
          });
        }
      }
    });

    individualFees.forEach((f) => {
      totalFee += Number(f.amount) || 0;
      feesList.push(f);
    });

    let totalPaid = 0;
    transactions.forEach((t) => {
      if (t.status && t.status !== 'active') return;
      const amount = Number(t.amount) || 0;
      if (t.transactionType === 'DEBIT') {
        totalPaid += amount;
      } else if (t.transactionType === 'CREDIT') {
        totalPaid -= amount;
      }
    });

    const dueAmount = totalFee - totalPaid;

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
        dueAmount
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
