const mongoose = require('mongoose');
const QRCode = require('qrcode');
const { masterPool } = require('../config/database');
const { getHostelConnection } = require('../config/mongoConfig');
const { sendHostelOtpSMS } = require('../services/hostelSmsService');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getISTDayBounds(date = new Date()) {
  const istNow = new Date(date.getTime() + IST_OFFSET_MS);
  const y = istNow.getUTCFullYear();
  const m = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istNow.getUTCDate()).padStart(2, '0');
  const startOfTodayIST = new Date(`${y}-${m}-${d}T00:00:00.000+05:30`);
  const endOfTodayIST = new Date(`${y}-${m}-${d}T23:59:59.999+05:30`);
  return { startOfTodayIST, endOfTodayIST };
}

async function autoExpireLeaves(db, studentId) {
  if (!db || !studentId) return 0;
  try {
    const { startOfTodayIST } = getISTDayBounds();
    const expirableStatuses = ['Pending', 'Pending OTP Verification', 'Warden Verified'];
    const result = await db.collection('leaves').updateMany(
      {
        $or: [{ student: studentId }, { student: String(studentId) }],
        status: { $in: expirableStatuses },
        $or: [
          { applicationType: 'Leave', endDate: { $lt: startOfTodayIST } },
          { applicationType: 'Permission', permissionDate: { $lt: startOfTodayIST } },
          { applicationType: 'Stay in Hostel', stayDate: { $lt: startOfTodayIST } }
        ]
      },
      { $set: { status: 'Expired', updatedAt: new Date() } }
    );
    return result?.modifiedCount || 0;
  } catch (err) {
    console.warn('⚠️ [Hostel] Auto-expire leaves warning:', err.message);
    return 0;
  }
}

/**
 * Helper to ensure the hostel connection is ready and return the connection
 */
async function ensureHostelConnection() {
  const hostelConn = getHostelConnection();
  if (!hostelConn) return null;
  if (hostelConn.readyState === 1 && hostelConn.db) return hostelConn;
  try {
    await hostelConn.asPromise();
    return hostelConn;
  } catch (err) {
    console.error('⚠️ [Hostel] Connection failed:', err.message);
    return null;
  }
}

/**
 * Resolve student identifiers (admission numbers and roll/pin numbers) from request
 */
async function resolveStudentIdentifiers(req) {
  const identifiers = new Set();

  if (req.query) {
    for (const key of ['admission_number', 'roll_number', 'pin_no', 'pinNumber', 'admissionNumber']) {
      if (req.query[key]) {
        const val = String(req.query[key]).trim();
        if (val) {
          identifiers.add(val);
          identifiers.add(val.toUpperCase());
        }
      }
    }
  }

  if (req.user && req.user.admission_number) {
    const val = String(req.user.admission_number).trim();
    if (val) {
      identifiers.add(val);
      identifiers.add(val.toUpperCase());
    }
  }

  if (req.user && req.user.admissionNumber) {
    const val = String(req.user.admissionNumber).trim();
    if (val) {
      identifiers.add(val);
      identifiers.add(val.toUpperCase());
    }
  }

  if (req.user && req.user.roll_number) {
    const val = String(req.user.roll_number).trim();
    if (val) {
      identifiers.add(val);
      identifiers.add(val.toUpperCase());
    }
  }

  if (req.user && req.user.pin_no) {
    const val = String(req.user.pin_no).trim();
    if (val) {
      identifiers.add(val);
      identifiers.add(val.toUpperCase());
    }
  }

  const studentId = req.user?.studentId || req.user?.id;
  if (studentId) {
    try {
      const [rows] = await masterPool.execute(
        'SELECT admission_number, pin_no FROM students WHERE id = ? LIMIT 1',
        [studentId]
      );
      if (rows && rows.length > 0) {
        if (rows[0].admission_number) {
          const adm = String(rows[0].admission_number).trim();
          identifiers.add(adm);
          identifiers.add(adm.toUpperCase());
        }
        if (rows[0].pin_no) {
          const pin = String(rows[0].pin_no).trim();
          identifiers.add(pin);
          identifiers.add(pin.toUpperCase());
        }
      }
    } catch (dbErr) {
      console.warn('⚠️ [Hostel] Could not resolve student from MySQL:', dbErr.message);
    }
  }

  const result = Array.from(identifiers).filter(Boolean);
  // Also add numeric variants for string-represented numeric admission numbers
  result.forEach(id => {
    if (/^\d+$/.test(id)) {
      result.push(Number(id));
    }
  });

  return Array.from(new Set(result));
}

/**
 * GET /api/hostel/my-details
 * Returns whether the student has an account in the hostel, plus full enriched hostel details:
 * room allocation, fee breakdown, payments, leave/outing history, complaints, attendance, and menu.
 */
exports.getMyHostelDetails = async (req, res) => {
  try {
    const identifiers = await resolveStudentIdentifiers(req);

    if (!identifiers || identifiers.length === 0) {
      return res.json({
        success: true,
        hasHostelAccount: false,
        message: 'No student identifier found'
      });
    }

    const hostelConn = await ensureHostelConnection();
    if (!hostelConn || !hostelConn.db) {
      return res.json({
        success: true,
        hasHostelAccount: false,
        message: 'Hostel database is not reachable'
      });
    }

    const db = hostelConn.db;
    const usersColl = db.collection('users');
    const hostelRequestsColl = db.collection('hostelrequests');
    const studentMastersColl = db.collection('studentmasters');

    // 1. Locate student in Hostel users collection
    const searchConditions = [
      { admissionNumber: { $in: identifiers } },
      { rollNumber: { $in: identifiers } }
    ];

    let studentUser = await usersColl.findOne({
      role: 'student',
      $or: searchConditions
    });

    // If not found in users by exact matches, try case-insensitive regex for string identifiers
    if (!studentUser) {
      const stringIds = identifiers.filter(id => typeof id === 'string' && id.length > 2);
      if (stringIds.length > 0) {
        const regexConditions = stringIds.map(id => ({
          admissionNumber: { $regex: new RegExp(`^${id}$`, 'i') }
        })).concat(stringIds.map(id => ({
          rollNumber: { $regex: new RegExp(`^${id}$`, 'i') }
        })));

        studentUser = await usersColl.findOne({
          role: 'student',
          $or: regexConditions
        });
      }
    }

    // 2. Also check hostel requests
    let hostelRequests = await hostelRequestsColl.find({
      $or: [
        { admissionNumber: { $in: identifiers } },
        { sdmsRollNumber: { $in: identifiers } },
        ...(studentUser ? [{ studentMasterId: studentUser._id }] : [])
      ]
    }).sort({ academicYear: -1, createdAt: -1 }).toArray();

    // 3. Also check student masters if user not found yet
    let studentMaster = null;
    if (!studentUser) {
      studentMaster = await studentMastersColl.findOne({
        $or: [
          { admissionNumber: { $in: identifiers } },
          { rollNumber: { $in: identifiers } }
        ]
      });

      if (studentMaster && studentMaster.userId) {
        const masterUserId = typeof studentMaster.userId === 'string'
          ? new mongoose.Types.ObjectId(studentMaster.userId)
          : studentMaster.userId;
        studentUser = await usersColl.findOne({ _id: masterUserId });
      }
    }

    // Determine if student has account in hostel
    const hasHostelAccount = Boolean(studentUser || studentMaster || (hostelRequests && hostelRequests.length > 0));

    if (!hasHostelAccount) {
      return res.json({
        success: true,
        hasHostelAccount: false,
        hasActiveAllocation: false,
        message: 'No hostel record found for this student'
      });
    }

    const userId = studentUser?._id || studentMaster?.userId;
    const latestRequest = hostelRequests && hostelRequests.length > 0 ? hostelRequests[0] : null;

    // Parallel fetch related reference collections
    const hostelId = studentUser?.hostel || latestRequest?.hostelId;
    const categoryId = studentUser?.hostelCategory || latestRequest?.hostelCategoryId;
    const roomId = studentUser?.room || latestRequest?.roomId;

    const [
      hostelDoc,
      categoryDoc,
      roomDoc,
      payments,
      leaves,
      complaints,
      attendances,
      menus,
      announcements,
      rawLeaveTypes
    ] = await Promise.all([
      hostelId ? db.collection('hostels').findOne({
        _id: typeof hostelId === 'string' ? new mongoose.Types.ObjectId(hostelId) : hostelId
      }) : null,
      categoryId ? db.collection('hostelcategories').findOne({
        _id: typeof categoryId === 'string' ? new mongoose.Types.ObjectId(categoryId) : categoryId
      }) : null,
      roomId ? db.collection('rooms').findOne({
        _id: typeof roomId === 'string' ? new mongoose.Types.ObjectId(roomId) : roomId
      }) : null,
      userId ? db.collection('payments').find({
        $or: [
          { studentId: userId },
          { studentId: userId.toString() },
          { admissionNumber: { $in: identifiers } }
        ]
      }).sort({ paymentDate: -1, createdAt: -1 }).toArray() : [],
      (userId || identifiers.length > 0) ? (async () => {
        if (userId) await autoExpireLeaves(db, userId);
        return db.collection('leaves').find({
          $or: [
            ...(userId ? [{ student: userId }, { student: userId.toString() }] : []),
            { admissionNumber: { $in: identifiers } },
            { rollNumber: { $in: identifiers } }
          ]
        }).sort({ createdAt: -1 }).toArray();
      })() : [],
      userId ? db.collection('complaints').find({
        $or: [
          { student: userId },
          { student: userId.toString() }
        ]
      }).sort({ createdAt: -1 }).toArray() : [],
      userId ? db.collection('attendances').find({
        $or: [
          { student: userId },
          { student: userId.toString() }
        ]
      }).sort({ date: -1 }).limit(60).toArray() : [],
      (async () => {
        // Calculate start of today in IST (UTC+5:30)
        const now = new Date();
        const istOffset = 5.5 * 60 * 60 * 1000;
        const istNow = new Date(now.getTime() + istOffset);
        const todayStr = `${istNow.getUTCFullYear()}-${String(istNow.getUTCMonth() + 1).padStart(2, '0')}-${String(istNow.getUTCDate()).padStart(2, '0')}`;
        const startOfToday = new Date(`${todayStr}T00:00:00.000Z`);

        // Fetch current and upcoming menus from today onwards with populated meal items
        const upcomingMenus = await db.collection('menus').find({
          date: { $gte: startOfToday },
          $or: [
            { 'meals.breakfast.0': { $exists: true } },
            { 'meals.lunch.0': { $exists: true } },
            { 'meals.snacks.0': { $exists: true } },
            { 'meals.dinner.0': { $exists: true } }
          ]
        }).sort({ date: 1 }).limit(7).toArray();

        // Also check if there is a menu record for today specifically
        const endOfToday = new Date(`${todayStr}T23:59:59.999Z`);
        const todayDoc = await db.collection('menus').findOne({
          date: { $gte: startOfToday, $lte: endOfToday }
        });

        const resultList = [...upcomingMenus];
        if (todayDoc && !resultList.some(m => m._id.toString() === todayDoc._id.toString())) {
          resultList.unshift(todayDoc);
        }

        return resultList;
      })(),
      db.collection('announcements').find({ isActive: true }).sort({ createdAt: -1 }).limit(10).toArray(),
      db.collection('leaves').distinct('applicationType').catch(() => [])
    ]);

    // Financial calculations
    const totalCalculatedFee = Number(studentUser?.totalCalculatedFee) || 0;
    const concession = Number(studentUser?.concession) || Number(latestRequest?.concession) || 0;
    const netFee = Math.max(0, totalCalculatedFee - concession);

    const totalPaid = payments
      .filter(p => (p.status || '').toLowerCase() === 'success')
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

    const balanceDue = Math.max(0, netFee - totalPaid);

    // Active status evaluation
    const isActive = Boolean(
      (studentUser?.hostelStatus && studentUser.hostelStatus.toLowerCase() === 'active') ||
      (studentUser?.applicationStatus && studentUser.applicationStatus.toLowerCase() === 'active') ||
      (latestRequest?.status && latestRequest.status.toLowerCase() === 'active')
    );

    // Attendance stats
    const totalAttendanceDays = attendances.length;
    const morningPresentCount = attendances.filter(a => a.morning === true).length;
    const eveningPresentCount = attendances.filter(a => a.evening === true).length;
    const nightPresentCount = attendances.filter(a => a.night === true).length;

    // Build enriched payload
    const data = {
      hasHostelAccount: true,
      hasActiveAllocation: isActive,
      student: {
        name: studentUser?.name || latestRequest?.sdmsName || studentMaster?.name || '',
        admissionNumber: studentUser?.admissionNumber || latestRequest?.admissionNumber || studentMaster?.admissionNumber || '',
        rollNumber: studentUser?.rollNumber || latestRequest?.sdmsRollNumber || studentMaster?.rollNumber || '',
        hostelId: studentUser?.hostelId || latestRequest?.hostelSequenceId || 'N/A',
        course: studentUser?.course || latestRequest?.sdmsCourse || '',
        branch: studentUser?.branch || latestRequest?.sdmsBranch || '',
        year: studentUser?.year || latestRequest?.sdmsYearOfStudy || null,
        batch: studentUser?.batch || latestRequest?.sdmsBatch || '',
        gender: studentUser?.gender || latestRequest?.sdmsGender || '',
        studentPhoto: studentUser?.studentPhoto || studentMaster?.studentPhoto || null,
        studentPhone: studentUser?.studentPhone || studentMaster?.studentPhone || '',
        parentPhone: studentUser?.parentPhone || studentMaster?.parentPhone || '',
        motherPhone: studentUser?.motherPhone || studentMaster?.motherPhone || '',
        college: studentUser?.college || {
          name: latestRequest?.sdmsCollegeName || 'Pydah Educational Institutions',
          code: latestRequest?.collegeCode || ''
        }
      },
      allocation: {
        hostelName: hostelDoc?.name || (studentUser?.hostelId?.startsWith('BH') ? 'Boys Hostel' : 'Girls Hostel'),
        hostelCode: hostelDoc?.code || latestRequest?.hostelCode || (studentUser?.hostelId?.slice(0, 2)) || 'GH',
        categoryName: categoryDoc?.name || studentUser?.category || 'Standard',
        roomNumber: studentUser?.roomNumber || roomDoc?.roomNumber || latestRequest?.roomNumber || 'Not Assigned',
        bedNumber: studentUser?.bedNumber || latestRequest?.bedNumber || 'Not Assigned',
        lockerNumber: studentUser?.lockerNumber || latestRequest?.lockerNumber || 'Not Assigned',
        academicYear: studentUser?.academicYear || latestRequest?.academicYear || '',
        mealType: studentUser?.mealType || latestRequest?.mealType || 'veg',
        parentPermissionForOuting: studentUser?.parentPermissionForOuting ?? latestRequest?.parentPermissionForOuting ?? true,
        hostelStatus: studentUser?.hostelStatus || (isActive ? 'Active' : 'Inactive'),
        applicationStatus: studentUser?.applicationStatus || latestRequest?.status || 'Active',
        admitDate: studentUser?.admitDate || latestRequest?.admitDate || null,
        joiningDate: studentUser?.joiningDate || latestRequest?.joiningDate || null,
        isActive
      },
      fees: {
        totalCalculatedFee,
        concession,
        netFee,
        totalPaid,
        balanceDue,
        term1: {
          amount: Number(studentUser?.calculatedTerm1Fee) || 0,
          lateFee: Number(studentUser?.term1LateFee) || 0,
          lateFeeApplied: Boolean(studentUser?.lateFeeApplied?.term1)
        },
        term2: {
          amount: Number(studentUser?.calculatedTerm2Fee) || 0,
          lateFee: Number(studentUser?.term2LateFee) || 0,
          lateFeeApplied: Boolean(studentUser?.lateFeeApplied?.term2)
        },
        term3: {
          amount: Number(studentUser?.calculatedTerm3Fee) || 0,
          lateFee: Number(studentUser?.term3LateFee) || 0,
          lateFeeApplied: Boolean(studentUser?.lateFeeApplied?.term3)
        }
      },
      payments: payments.map(p => ({
        id: p._id,
        amount: Number(p.amount) || 0,
        currency: p.currency || 'INR',
        paymentMethod: p.paymentMethod || 'Online',
        paymentDate: p.paymentDate || p.createdAt,
        receiptNumber: p.receiptNumber || 'N/A',
        transactionId: p.transactionId || p.utrNumber || 'N/A',
        term: p.term || 'General',
        academicYear: p.academicYear || '',
        status: p.status || 'success',
        notes: p.notes || ''
      })),
      leaves: await Promise.all(leaves.map(async (l) => {
        const statusLower = String(l.status || '').toLowerCase();
        const isApproved = statusLower === 'approved' || statusLower === 'principal approved';
        let qrCodeDataUrl = null;
        let incomingQrDataUrl = null;
        if (isApproved && l.applicationType !== 'Stay in Hostel') {
          try {
            qrCodeDataUrl = await QRCode.toDataURL(
              JSON.stringify({ leaveId: String(l._id), studentId: String(l.student || ''), type: l.applicationType, mode: 'outgoing' }),
              { width: 220, margin: 1 }
            );
            if (l.incomingQrGenerated) {
              incomingQrDataUrl = await QRCode.toDataURL(
                JSON.stringify({ leaveId: String(l._id), studentId: String(l.student || ''), type: l.applicationType, mode: 'incoming' }),
                { width: 220, margin: 1 }
              );
            }
          } catch {}
        }
        return {
          id: l._id,
          applicationType: l.applicationType || 'Leave',
          startDate: l.startDate || null,
          endDate: l.endDate || null,
          permissionDate: l.permissionDate || null,
          outTime: l.outTime || null,
          inTime: l.inTime || null,
          stayDate: l.stayDate || null,
          gatePassDateTime: l.gatePassDateTime || null,
          numberOfDays: l.numberOfDays || 1,
          reason: l.reason || '',
          status: l.status || 'Pending',
          wardenRecommendation: l.wardenRecommendation || 'Pending',
          principalDecision: l.principalDecision || 'Pending',
          verificationStatus: l.verificationStatus || 'Not Verified',
          parentPhone: l.parentPhone || '',
          otpResendCount: l.otpResendCount || 0,
          lastOtpResendAt: l.lastOtpResendAt || null,
          visitCount: l.visitCount || 0,
          maxVisits: l.maxVisits || 2,
          visitLocked: Boolean(l.visitLocked),
          outgoingVisitCount: l.outgoingVisitCount || 0,
          incomingVisitCount: l.incomingVisitCount || 0,
          incomingQrGenerated: Boolean(l.incomingQrGenerated),
          incomingQrExpiresAt: l.incomingQrExpiresAt || null,
          qrAvailableFrom: l.qrAvailableFrom || null,
          qrCodeDataUrl,
          incomingQrDataUrl,
          createdAt: l.createdAt,
          updatedAt: l.updatedAt || l.createdAt
        };
      })),
      leaveApplicationTypes: (() => {
        const cleaned = Array.isArray(rawLeaveTypes)
          ? rawLeaveTypes
              .map((t) => {
                const s = String(t || '').trim();
                return s.toLowerCase() === 'permission' ? 'Outing' : s;
              })
              .filter(Boolean)
          : [];
        const unique = Array.from(new Set(cleaned));
        return unique.length > 0 ? unique : ['Leave', 'Outing', 'Stay in Hostel'];
      })(),
      complaints: complaints.map(c => ({
        id: c._id,
        category: c.category || 'General',
        subCategory: c.subCategory || '',
        description: c.description || '',
        currentStatus: c.currentStatus || 'Open',
        priority: c.priority || 'medium',
        createdAt: c.createdAt,
        updatedAt: c.updatedAt
      })),
      attendance: {
        stats: {
          totalDays: totalAttendanceDays,
          morningPresent: morningPresentCount,
          eveningPresent: eveningPresentCount,
          nightPresent: nightPresentCount
        },
        recentRecords: attendances.map(a => ({
          id: a._id,
          date: a.date || a.createdAt,
          morning: Boolean(a.morning),
          evening: Boolean(a.evening),
          night: Boolean(a.night),
          notes: a.notes || ''
        }))
      },
      requestsHistory: hostelRequests.map(r => ({
        id: r._id,
        academicYear: r.academicYear,
        status: r.status,
        hostelCode: r.hostelCode,
        roomNumber: r.roomNumber,
        bedNumber: r.bedNumber,
        lockerNumber: r.lockerNumber,
        allocatedAt: r.allocatedAt,
        joiningDate: r.joiningDate,
        admitDate: r.admitDate,
        expiredAt: r.expiredAt,
        mealType: r.mealType
      })),
      todayMenu: (() => {
        const now = new Date();
        const istOffset = 5.5 * 60 * 60 * 1000;
        const istNow = new Date(now.getTime() + istOffset);
        const todayStr = `${istNow.getUTCFullYear()}-${String(istNow.getUTCMonth() + 1).padStart(2, '0')}-${String(istNow.getUTCDate()).padStart(2, '0')}`;
        const found = menus.find(m => {
          if (!m.date) return false;
          const d = new Date(m.date);
          const dStr = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
          return dStr === todayStr;
        });
        return found ? { id: found._id, date: found.date, meals: found.meals || {} } : null;
      })(),
      menus: menus.map(m => ({
        id: m._id,
        date: m.date,
        meals: m.meals || {}
      })),
      announcements: announcements.map(a => ({
        id: a._id,
        title: a.title,
        description: a.description,
        imageUrl: a.imageUrl,
        createdAt: a.createdAt
      }))
    };

    return res.json({
      success: true,
      hasHostelAccount: true,
      data
    });
  } catch (error) {
    console.error('❌ Error fetching student hostel details:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch hostel details: ' + error.message
    });
  }
};

/**
 * GET /api/hostel/menu
 * Returns weekly mess menus
 */
exports.getHostelMenu = async (req, res) => {
  try {
    const hostelConn = await ensureHostelConnection();
    if (!hostelConn || !hostelConn.db) {
      return res.json({ success: true, data: [] });
    }

    const now = new Date();
    const istOffset = 5.5 * 60 * 60 * 1000;
    const istNow = new Date(now.getTime() + istOffset);
    const todayStr = `${istNow.getUTCFullYear()}-${String(istNow.getUTCMonth() + 1).padStart(2, '0')}-${String(istNow.getUTCDate()).padStart(2, '0')}`;
    const startOfToday = new Date(`${todayStr}T00:00:00.000Z`);

    const menus = await hostelConn.db.collection('menus')
      .find({
        date: { $gte: startOfToday },
        $or: [
          { 'meals.breakfast.0': { $exists: true } },
          { 'meals.lunch.0': { $exists: true } },
          { 'meals.snacks.0': { $exists: true } },
          { 'meals.dinner.0': { $exists: true } }
        ]
      })
      .sort({ date: 1 })
      .limit(14)
      .toArray();

    return res.json({
      success: true,
      data: menus.map(m => ({
        id: m._id,
        date: m.date,
        meals: m.meals || {}
      }))
    });
  } catch (error) {
    console.error('❌ Error fetching hostel menus:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch mess menu' });
  }
};

/**
 * GET /api/hostel/announcements
 * Returns active hostel announcements
 */
exports.getHostelAnnouncements = async (req, res) => {
  try {
    const hostelConn = await ensureHostelConnection();
    if (!hostelConn || !hostelConn.db) {
      return res.json({ success: true, data: [] });
    }

    const announcements = await hostelConn.db.collection('announcements')
      .find({ isActive: true })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();

    return res.json({
      success: true,
      data: announcements
    });
  } catch (error) {
    console.error('❌ Error fetching hostel announcements:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch announcements' });
  }
};

/**
 * POST /api/hostel/apply-leave
 * Allows a student to apply for hostel Leave, Permission (day outing), or Stay in Hostel
 * matching the HMS `leaves` MongoDB schema.
 */
exports.applyLeave = async (req, res) => {
  try {
    const rawType = String(req.body.applicationType || 'Leave').trim();
    const applicationType =
      rawType.toLowerCase() === 'outing' || rawType.toLowerCase() === 'permission'
        ? 'Permission'
        : rawType.toLowerCase() === 'stay in hostel' || rawType.toLowerCase() === 'stay'
        ? 'Stay in Hostel'
        : 'Leave';

    const {
      startDate,
      endDate,
      permissionDate,
      outTime,
      inTime,
      stayDate,
      gatePassDateTime,
      numberOfDays,
      reason,
      parentPhone
    } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Reason for leave application is required.'
      });
    }

    if (applicationType === 'Leave' && (!startDate || !endDate)) {
      return res.status(400).json({
        success: false,
        message: 'Start date and end date are required for Leave.'
      });
    }

    if (applicationType === 'Permission') {
      const pDate = permissionDate || startDate;
      if (!pDate || !outTime || !inTime) {
        return res.status(400).json({
          success: false,
          message: 'Permission date, out time, and in time are required for Permission.'
        });
      }
    }

    if (applicationType === 'Stay in Hostel' && !(stayDate || startDate)) {
      return res.status(400).json({
        success: false,
        message: 'Stay date is required for Stay in Hostel.'
      });
    }

    const identifiers = await resolveStudentIdentifiers(req);
    const hostelConn = await ensureHostelConnection();
    if (!hostelConn || !hostelConn.db) {
      return res.status(503).json({
        success: false,
        message: 'Hostel database is not reachable at the moment.'
      });
    }

    const db = hostelConn.db;
    const usersColl = db.collection('users');

    // Locate student user in Hostel DB
    let studentUser = null;
    if (identifiers && identifiers.length > 0) {
      studentUser = await usersColl.findOne({
        role: 'student',
        $or: [
          { admissionNumber: { $in: identifiers } },
          { rollNumber: { $in: identifiers } }
        ]
      });

      if (!studentUser) {
        const stringIds = identifiers.filter(id => typeof id === 'string' && id.length > 2);
        if (stringIds.length > 0) {
          const regexConditions = stringIds.map(id => ({
            admissionNumber: { $regex: new RegExp(`^${id}$`, 'i') }
          })).concat(stringIds.map(id => ({
            rollNumber: { $regex: new RegExp(`^${id}$`, 'i') }
          })));

          studentUser = await usersColl.findOne({
            role: 'student',
            $or: regexConditions
          });
        }
      }
    }

    if (!studentUser || !studentUser._id) {
      return res.status(404).json({
        success: false,
        message: 'Hostel resident profile not found.'
      });
    }

    const now = new Date();
    const { startOfTodayIST, endOfTodayIST } = getISTDayBounds(now);

    // Enforce 1 request per applicationType per IST day
    const existingToday = await db.collection('leaves').findOne({
      $or: [{ student: studentUser._id }, { student: String(studentUser._id) }],
      applicationType,
      createdAt: { $gte: startOfTodayIST, $lte: endOfTodayIST }
    });
    if (existingToday) {
      return res.status(400).json({
        success: false,
        message: `You have already submitted a ${applicationType === 'Permission' ? 'Outing' : applicationType} request today. Only 1 request per type per day is allowed.`
      });
    }

    const parentPermissionForOuting = studentUser.parentPermissionForOuting !== false;
    const resolvedParentPhone = String(
      parentPhone || studentUser.parentPhone || studentUser.motherPhone || ''
    ).trim();

    // Determine initial status & OTP per HMS specification
    let initialStatus = 'Pending';
    let generatedOtp = null;
    if (applicationType === 'Leave') {
      initialStatus = 'Pending OTP Verification';
      generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
    } else if (applicationType === 'Permission') {
      if (parentPermissionForOuting) {
        initialStatus = 'Pending OTP Verification';
        generatedOtp = String(Math.floor(1000 + Math.random() * 9000));
      } else {
        initialStatus = 'Pending Principal Approval';
      }
    }

    const newLeaveDoc = {
      student: studentUser._id,
      applicationType,
      reason: String(reason).trim(),
      status: initialStatus,
      otpResendCount: 0,
      wardenRecommendation: 'Pending',
      principalDecision: 'Pending',
      verificationStatus: 'Not Verified',
      visitCount: 0,
      maxVisits: 2,
      visitLocked: false,
      outgoingVisitCount: 0,
      incomingVisitCount: 0,
      incomingQrGenerated: false,
      appliedOnBehalf: false,
      visits: [],
      createdAt: now,
      updatedAt: now,
      __v: 0
    };

    if (applicationType === 'Leave') {
      const parsedStart = new Date(`${String(startDate).slice(0, 10)}T00:00:00.000+05:30`);
      const parsedEnd = new Date(`${String(endDate).slice(0, 10)}T00:00:00.000+05:30`);
      const diffDays = Math.max(
        1,
        Math.round((parsedEnd.getTime() - parsedStart.getTime()) / (1000 * 60 * 60 * 24)) + 1
      );
      let parsedGatePass = null;
      if (gatePassDateTime && String(gatePassDateTime).trim()) {
        const gp = new Date(gatePassDateTime);
        if (!isNaN(gp.getTime())) parsedGatePass = gp;
      }
      newLeaveDoc.startDate = parsedStart;
      newLeaveDoc.endDate = parsedEnd;
      newLeaveDoc.gatePassDateTime = parsedGatePass;
      newLeaveDoc.numberOfDays = Number(numberOfDays) > 0 ? Number(numberOfDays) : diffDays;
      newLeaveDoc.otpCode = generatedOtp;
      newLeaveDoc.parentPhone = resolvedParentPhone;
      newLeaveDoc.qrAvailableFrom = new Date(parsedStart.getTime() - 2 * 60 * 1000);
    } else if (applicationType === 'Permission') {
      const parsedPerm = new Date(`${String(permissionDate || startDate).slice(0, 10)}T00:00:00.000+05:30`);
      newLeaveDoc.permissionDate = parsedPerm;
      newLeaveDoc.outTime = String(outTime).trim();
      newLeaveDoc.inTime = String(inTime).trim();
      newLeaveDoc.numberOfDays = 1;
      if (generatedOtp) newLeaveDoc.otpCode = generatedOtp;
      newLeaveDoc.parentPhone = resolvedParentPhone;
      newLeaveDoc.qrAvailableFrom = parsedPerm;
    } else {
      const parsedStay = new Date(`${String(stayDate || startDate).slice(0, 10)}T00:00:00.000+05:30`);
      newLeaveDoc.stayDate = parsedStay;
      newLeaveDoc.numberOfDays = Number(numberOfDays) > 0 ? Number(numberOfDays) : 1;
      newLeaveDoc.qrAvailableFrom = null;
    }

    const insertResult = await db.collection('leaves').insertOne(newLeaveDoc);
    newLeaveDoc.id = insertResult.insertedId;

    // Trigger OTP SMS only when applicationType !== 'Stay in Hostel' && student.parentPermissionForOuting
    if (applicationType !== 'Stay in Hostel' && parentPermissionForOuting && generatedOtp) {
      await sendHostelOtpSMS({
        phone: resolvedParentPhone,
        otp: generatedOtp,
        studentName: studentUser.name,
        gender: studentUser.gender
      });
    }

    return res.status(201).json({
      success: true,
      message: `${applicationType === 'Permission' ? 'Outing' : applicationType} application submitted successfully.`,
      data: newLeaveDoc
    });
  } catch (error) {
    console.error('❌ Error submitting leave application:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to submit leave application: ' + error.message
    });
  }
};

/**
 * POST /api/hostel/resend-otp
 * Resends the existing 4-digit parent OTP for a leave still in 'Pending OTP Verification'
 * Enforces a 5-minute cooldown from leave.createdAt.
 */
exports.resendOTP = async (req, res) => {
  try {
    const { leaveId } = req.body;
    if (!leaveId) {
      return res.status(400).json({ success: false, message: 'Leave ID is required.' });
    }

    const identifiers = await resolveStudentIdentifiers(req);
    const hostelConn = await ensureHostelConnection();
    if (!hostelConn || !hostelConn.db) {
      return res.status(503).json({ success: false, message: 'Hostel database is not reachable.' });
    }

    const db = hostelConn.db;
    const studentUser = identifiers.length > 0
      ? await db.collection('users').findOne({
          role: 'student',
          $or: [{ admissionNumber: { $in: identifiers } }, { rollNumber: { $in: identifiers } }]
        })
      : null;

    if (!studentUser || !studentUser._id) {
      return res.status(404).json({ success: false, message: 'Hostel resident profile not found.' });
    }

    const leaveObjId = new mongoose.Types.ObjectId(String(leaveId));
    const leaveDoc = await db.collection('leaves').findOne({
      _id: leaveObjId,
      $or: [{ student: studentUser._id }, { student: String(studentUser._id) }]
    });

    if (!leaveDoc) {
      return res.status(404).json({ success: false, message: 'Leave request not found.' });
    }

    if (leaveDoc.status !== 'Pending OTP Verification') {
      return res.status(400).json({
        success: false,
        message: 'OTP can only be resent while status is Pending OTP Verification.'
      });
    }

    const createdMs = new Date(leaveDoc.createdAt).getTime();
    const cooldownMs = 5 * 60 * 1000;
    const elapsedMs = Date.now() - createdMs;
    if (elapsedMs < cooldownMs) {
      const remainingSec = Math.ceil((cooldownMs - elapsedMs) / 1000);
      const mins = Math.floor(remainingSec / 60);
      const secs = remainingSec % 60;
      return res.status(400).json({
        success: false,
        message: `Please wait ${mins}m ${secs}s before resending OTP.`
      });
    }

    const now = new Date();
    await db.collection('leaves').updateOne(
      { _id: leaveObjId },
      { $inc: { otpResendCount: 1 }, $set: { lastOtpResendAt: now, updatedAt: now } }
    );

    await sendHostelOtpSMS({
      phone: leaveDoc.parentPhone || studentUser.parentPhone || studentUser.motherPhone,
      otp: leaveDoc.otpCode,
      studentName: studentUser.name,
      gender: studentUser.gender
    });

    return res.json({
      success: true,
      message: 'OTP resent to registered parent mobile number.'
    });
  } catch (error) {
    console.error('❌ Error resending hostel OTP:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to resend OTP: ' + error.message
    });
  }
};
