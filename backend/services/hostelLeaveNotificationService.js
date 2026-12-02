const mongoose = require('mongoose');
const { masterPool } = require('../config/database');
const { getHostelConnection } = require('../config/mongoConfig');
const notificationService = require('./notificationService');

const NOTIFIABLE_STATUSES = new Set([
  'Warden Verified',
  'Warden Recommended',
  'Approved',
  'Principal Approved',
  'Rejected',
  'Principal Rejected',
  'Expired'
]);

let tableReady = false;
let isPolling = false;
let pollTimer = null;

async function ensureStateTable() {
  if (tableReady) return;
  await masterPool.query(`
    CREATE TABLE IF NOT EXISTS hostel_leave_notification_state (
      leave_id VARCHAR(64) PRIMARY KEY,
      last_status VARCHAR(64) NOT NULL,
      student_id INT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);
  tableReady = true;
}

function formatShortDate(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Kolkata'
  });
}

function buildLeaveStatusMessage(leave) {
  const status = String(leave.status || '').trim();
  const typeLabel =
    leave.applicationType === 'Permission'
      ? 'Outing'
      : leave.applicationType || 'Leave';

  let datePart = '';
  if (leave.applicationType === 'Leave') {
    const s = formatShortDate(leave.startDate);
    const e = formatShortDate(leave.endDate);
    datePart = s && e ? ` (${s} - ${e})` : s ? ` (${s})` : '';
  } else if (leave.applicationType === 'Permission') {
    const p = formatShortDate(leave.permissionDate || leave.startDate);
    datePart = p ? ` (${p})` : '';
  } else {
    const st = formatShortDate(leave.stayDate || leave.startDate);
    datePart = st ? ` (${st})` : '';
  }

  let title = `Hostel ${typeLabel} Update`;
  let body = `Your ${typeLabel} request${datePart} status is now ${status}.`;

  if (status === 'Approved' || status === 'Principal Approved') {
    title = `Hostel ${typeLabel} Approved`;
    body = `Your ${typeLabel} request${datePart} has been approved.${
      leave.applicationType !== 'Stay in Hostel' ? ' Your Gate Pass QR is now available.' : ''
    }`;
  } else if (status === 'Rejected' || status === 'Principal Rejected') {
    title = `Hostel ${typeLabel} Rejected`;
    const reason = leave.rejectionReason || leave.principalNotes || '';
    body = `Your ${typeLabel} request${datePart} was rejected.${reason ? ` Reason: ${reason}` : ''}`;
  } else if (status === 'Warden Verified') {
    title = `Hostel ${typeLabel} Verified`;
    body = `Your ${typeLabel} request${datePart} has been verified by the Warden and sent for Principal approval.`;
  } else if (status === 'Warden Recommended') {
    title = `Hostel ${typeLabel} Recommended`;
    body = `Your ${typeLabel} request${datePart} has been recommended by the Warden.`;
  } else if (status === 'Expired') {
    title = `Hostel ${typeLabel} Expired`;
    body = `Your ${typeLabel} request${datePart} has expired.`;
  }

  return { title, body, status };
}

async function resolveSdmsStudentIds(db, hmsStudentIds) {
  const map = new Map();
  if (!hmsStudentIds.length) return map;

  const objectIds = [];
  const rawStrings = [];
  for (const id of hmsStudentIds) {
    const s = String(id);
    rawStrings.push(s);
    if (mongoose.Types.ObjectId.isValid(s)) {
      objectIds.push(new mongoose.Types.ObjectId(s));
    }
  }

  const hmsUsers = await db
    .collection('users')
    .find({
      $or: [
        ...(objectIds.length ? [{ _id: { $in: objectIds } }] : []),
        { _id: { $in: rawStrings } }
      ]
    })
    .project({ _id: 1, admissionNumber: 1, rollNumber: 1 })
    .toArray();

  const hmsKeyToIdentifiers = new Map();
  const allIdentifiers = new Set();

  for (const u of hmsUsers) {
    const ids = [u.admissionNumber, u.rollNumber]
      .filter(Boolean)
      .map((v) => String(v).trim().toUpperCase());
    if (ids.length) {
      hmsKeyToIdentifiers.set(String(u._id), ids);
      ids.forEach((v) => allIdentifiers.add(v));
    }
  }

  if (allIdentifiers.size === 0) return map;

  const idList = Array.from(allIdentifiers);
  const [rows] = await masterPool.query(
    `SELECT id, UPPER(TRIM(admission_number)) AS adm, UPPER(TRIM(pin_no)) AS pin
     FROM students
     WHERE UPPER(TRIM(admission_number)) IN (?) OR UPPER(TRIM(pin_no)) IN (?)`,
    [idList, idList]
  );

  const identifierToSdmsId = new Map();
  for (const r of rows || []) {
    if (r.adm) identifierToSdmsId.set(r.adm, r.id);
    if (r.pin) identifierToSdmsId.set(r.pin, r.id);
  }

  for (const [hmsId, ids] of hmsKeyToIdentifiers.entries()) {
    for (const code of ids) {
      if (identifierToSdmsId.has(code)) {
        map.set(hmsId, identifierToSdmsId.get(code));
        break;
      }
    }
  }

  return map;
}

async function pollHostelLeaveStatusUpdates() {
  if (isPolling) return;
  isPolling = true;
  try {
    const hostelConn = getHostelConnection();
    if (!hostelConn || hostelConn.readyState !== 1 || !hostelConn.db) {
      return;
    }

    await ensureStateTable();
    const db = hostelConn.db;
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const leaves = await db
      .collection('leaves')
      .find({
        $or: [{ updatedAt: { $gte: sevenDaysAgo } }, { createdAt: { $gte: sevenDaysAgo } }]
      })
      .project({
        _id: 1,
        student: 1,
        applicationType: 1,
        status: 1,
        startDate: 1,
        endDate: 1,
        permissionDate: 1,
        stayDate: 1,
        rejectionReason: 1,
        principalNotes: 1,
        updatedAt: 1,
        createdAt: 1
      })
      .toArray();

    if (!leaves || leaves.length === 0) return;

    const leaveIds = leaves.map((l) => String(l._id));
    const [existingRows] = await masterPool.query(
      'SELECT leave_id, last_status, student_id FROM hostel_leave_notification_state WHERE leave_id IN (?)',
      [leaveIds]
    );

    const existingMap = new Map();
    for (const row of existingRows || []) {
      existingMap.set(row.leave_id, row);
    }

    const toNotify = [];
    const fiveMinsAgoMs = Date.now() - 5 * 60 * 1000;

    for (const l of leaves) {
      const leaveId = String(l._id);
      const currentStatus = String(l.status || 'Pending').trim();
      const prev = existingMap.get(leaveId);

      if (!prev) {
        const updatedMs = l.updatedAt ? new Date(l.updatedAt).getTime() : 0;
        const shouldNotifyNew =
          NOTIFIABLE_STATUSES.has(currentStatus) && updatedMs >= fiveMinsAgoMs;
        toNotify.push({ leave: l, isNew: true, notify: shouldNotifyNew });
      } else if (prev.last_status !== currentStatus) {
        toNotify.push({
          leave: l,
          isNew: false,
          notify: NOTIFIABLE_STATUSES.has(currentStatus),
          cachedStudentId: prev.student_id
        });
      }
    }

    if (toNotify.length === 0) return;

    const hmsStudentIdsNeedingLookup = Array.from(
      new Set(
        toNotify
          .filter((item) => item.notify && !item.cachedStudentId && item.leave.student)
          .map((item) => String(item.leave.student))
      )
    );

    const sdmsStudentMap = await resolveSdmsStudentIds(db, hmsStudentIdsNeedingLookup);

    for (const item of toNotify) {
      const l = item.leave;
      const leaveId = String(l._id);
      const currentStatus = String(l.status || 'Pending').trim();
      const studentId =
        item.cachedStudentId ||
        (l.student ? sdmsStudentMap.get(String(l.student)) || null : null);

      await masterPool.query(
        `INSERT INTO hostel_leave_notification_state (leave_id, last_status, student_id)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE last_status = VALUES(last_status), student_id = COALESCE(VALUES(student_id), student_id)`,
        [leaveId, currentStatus, studentId]
      );

      if (item.notify && studentId) {
        const { title, body } = buildLeaveStatusMessage(l);
        const isRejected = currentStatus.toLowerCase().includes('rejected');
        await notificationService.createNotification({
          studentId,
          title,
          message: body,
          category: isRejected ? 'Urgent' : 'Hostel',
          data: {
            url: '/(tabs)',
            moduleId: 'hostel',
            type: 'hostel_leave_status',
            leaveId,
            status: currentStatus
          }
        });
      }
    }
  } catch (err) {
    console.warn('⚠️ [Hostel] Leave status notification poller error:', err.message);
  } finally {
    isPolling = false;
  }
}

function startHostelLeaveNotificationPoller(intervalMs = 30000) {
  if (pollTimer) return;
  setTimeout(() => {
    pollHostelLeaveStatusUpdates().catch(() => {});
  }, 15000);
  pollTimer = setInterval(() => {
    pollHostelLeaveStatusUpdates().catch(() => {});
  }, intervalMs);
  console.log(`✅ Hostel leave status push notification poller started (every ${intervalMs / 1000}s).`);
}

module.exports = {
  pollHostelLeaveStatusUpdates,
  startHostelLeaveNotificationPoller
};
