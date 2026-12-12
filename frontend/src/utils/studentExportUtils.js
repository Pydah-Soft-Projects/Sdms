import api from '../config/api';

const HARDCODED_FORM_KEYS = new Set([
  'batch', 'college', 'course', 'branch', 'current_year', 'current_semester',
  'student_name', 'father_name', 'mother_name', 'gender', 'dob', 'student_mobile',
  'parent_mobile1', 'parent_mobile2', 'parent_mobile_1', 'parent_mobile_2',
  'preferred_parent_mobile',
  'adhar_no', 'aadhar_no', 'aadhaar_no', 'caste', 'stud_type', 'studtype',
  'student_address', 'city_village', 'mandal_name', 'district',
  'previous_college', 'certificates_status', 'remarks', 'pin_no',
  'admission_date', 'student_status', 'scholar_status', 'merit_status', 'fee_status',
  'registration_status', 'student_photo', 'apaar_id', 'apaar',
  'admission_number', 'admission_no', 'created_at', 'updated_at', 'id',
  'is_student_mobile_verified', 'is_parent_mobile_verified',
  'student_data', 'section', 'roll_number',
  'attendance', 'transport', 'hostel'
]);

export const CORE_EXPORT_FIELDS = [
  // Student Identity
  { key: 'student_name', label: 'Student Name', group: 'Student Identity', altKeys: ['Student Name', 'Name'] },
  { key: 'admission_number', label: 'Admission No', group: 'Student Identity', altKeys: ['Admission Number', 'Admission No', 'admission_no'] },
  { key: 'roll_number', label: 'Temporary Roll No', group: 'Student Identity', altKeys: ['Temporary Roll Number', 'temporary_roll_number', 'Temp Roll No', 'temp_roll_no', 'Roll Number'] },
  { key: 'pin_no', label: 'PIN Number', group: 'Student Identity', altKeys: ['PIN Number', 'Roll Number'] },
  { key: 'dob', label: 'Date of Birth', group: 'Student Identity', altKeys: ['DOB (Date of Birth - DD-MM-YYYY)', 'DOB'] },
  { key: 'student_mobile', label: 'Mobile Number', group: 'Student Identity', altKeys: ['Student Mobile Number', 'Student Mobile', 'Mobile Number'] },
  { key: 'adhar_no', label: 'Aadhaar No', group: 'Student Identity', altKeys: ['ADHAR No', 'Aadhar Number', 'Aadhaar No', 'aadhar_no', 'aadhaar_no'] },
  { key: 'apaar_id', label: 'APAAR ID', group: 'Student Identity', altKeys: ['APAAR ID', 'apaar'] },
  { key: 'gender', label: 'Gender', group: 'Student Identity', altKeys: ['M/F', 'Gender'] },

  // Quick Status
  { key: 'attendance', label: 'Attendance', group: 'Quick Status', permissionKey: 'student_status', altKeys: ['Attendance', 'attendance_percentage'] },
  { key: 'transport', label: 'Transport', group: 'Quick Status', permissionKey: 'student_status', altKeys: ['Transport'] },
  { key: 'hostel', label: 'Hostel', group: 'Quick Status', permissionKey: 'student_status', altKeys: ['Hostel'] },

  // Parent / Guardian
  { key: 'father_name', label: 'Father Name', group: 'Parent / Guardian', altKeys: ['Father Name'] },
  { key: 'parent_mobile1', label: 'Father Mobile', group: 'Parent / Guardian', altKeys: ['Parent Mobile Number 1', 'Parent Mobile 1'] },
  { key: 'mother_name', label: 'Mother Name', group: 'Parent / Guardian', altKeys: ['Mother Name', 'mothername', 'motherName'] },
  { key: 'parent_mobile2', label: 'Mother Mobile', group: 'Parent / Guardian', altKeys: ['Parent Mobile Number 2', 'Parent Mobile 2'] },
  { key: 'preferred_parent_mobile', label: 'Preferred Mobile', group: 'Parent / Guardian', permissionKey: 'parent_mobile1', altKeys: ['Preferred Mobile', 'preferred_mobile'] },

  // Address & Demographics
  { key: 'student_address', label: 'Address', group: 'Address & Demographics', altKeys: ['Student Address (D.No, Str name, Village, Mandal, Dist)'] },
  { key: 'city_village', label: 'City / Village', group: 'Address & Demographics', altKeys: ['City/Village'] },
  { key: 'mandal_name', label: 'Mandal', group: 'Address & Demographics', altKeys: ['Mandal Name'] },
  { key: 'district', label: 'District', group: 'Address & Demographics', altKeys: ['District'] },
  { key: 'caste', label: 'Category / Caste', group: 'Address & Demographics', altKeys: ['Caste', 'category_name', 'caste_name'] },

  // Admission & Summary
  { key: 'stud_type', label: 'Quota', group: 'Admission & Summary', altKeys: ['StudType', 'Student Type', 'Quota'] },
  { key: 'admission_date', label: 'Admission Date', group: 'Admission & Summary', altKeys: ['Admission Date'] },
  { key: 'previous_college', label: 'Previous College', group: 'Admission & Summary', altKeys: ['Previous College'] },
  { key: 'section', label: 'Section', group: 'Admission & Summary', altKeys: ['Section'] },

  // Academic
  { key: 'college', label: 'College', group: 'Academic', altKeys: ['College'] },
  { key: 'batch', label: 'Batch', group: 'Academic', altKeys: ['Batch'] },
  { key: 'course', label: 'Program', group: 'Academic', altKeys: ['Course', 'Course Name', 'Program', 'Program Name'] },
  { key: 'branch', label: 'Branch', group: 'Academic', altKeys: ['Branch', 'Branch Name'] },
  { key: 'current_year', label: 'Current Year', group: 'Academic', altKeys: ['Current Academic Year', 'Year'] },
  { key: 'current_semester', label: 'Current Semester', group: 'Academic', altKeys: ['Current Semester', 'Semester'] },

  // Status
  { key: 'student_status', label: 'Student Status', group: 'Status', altKeys: ['Student Status', 'Status'] },
  { key: 'scholar_status', label: 'Scholar Status', group: 'Status', altKeys: ['Scholar Status', 'Scholarship Status'] },
  { key: 'merit_status', label: 'Merit Status', group: 'Status', altKeys: ['Merit Status'] },
  { key: 'fee_status', label: 'Fee Status', group: 'Status', altKeys: ['Fee Status'] },
  { key: 'registration_status', label: 'Registration Status', group: 'Status', altKeys: ['Registration Status'] },
  { key: 'certificates_status', label: 'Certificates Status', group: 'Status', altKeys: ['Certificates Status'] }
];

export const DEFAULT_EXPORT_FIELD_KEYS = [
  'admission_number',
  'pin_no',
  'student_name',
  'college',
  'batch',
  'course',
  'branch',
  'current_year',
  'current_semester',
  'student_mobile',
  'student_status'
];

const parseStudentData = (student) => {
  if (!student?.student_data) return {};
  if (typeof student.student_data === 'string') {
    try {
      return JSON.parse(student.student_data);
    } catch {
      return {};
    }
  }
  return student.student_data;
};

const isEmptyValue = (value) => value === undefined || value === null || value === '';

export const formatExportValue = (value) => {
  if (isEmptyValue(value)) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    return value.map((item) => formatExportValue(item)).filter(Boolean).join('; ');
  }
  if (typeof value === 'object') {
    if (value instanceof Date) {
      return value.toISOString().split('T')[0];
    }
    const displayKeys = ['label', 'name', 'value', 'status', 'text', 'title'];
    for (const key of displayKeys) {
      if (!isEmptyValue(value[key]) && (typeof value[key] === 'string' || typeof value[key] === 'number')) {
        return String(value[key]);
      }
    }
    const primitiveEntries = Object.entries(value).filter(
      ([, entryValue]) => !isEmptyValue(entryValue) && typeof entryValue !== 'object'
    );
    if (primitiveEntries.length > 0) {
      return primitiveEntries.map(([key, entryValue]) => `${key}: ${entryValue}`).join('; ');
    }
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value).trim();
};

const escapeCsvCell = (value) => {
  const str = formatExportValue(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const getFirstNonEmpty = (student, data, keys) => {
  for (const key of keys) {
    if (!isEmptyValue(student?.[key])) return student[key];
    if (!isEmptyValue(data?.[key])) return data[key];
  }
  return '';
};

const isFacilityPlaceholder = (val, extraPlaceholders = []) => {
  if (isEmptyValue(val)) return true;
  const str = String(val).trim().toLowerCase();
  return [
    '', 'not assigned', 'not_assigned', 'unassigned', 'none', 'n/a', '-', 'null', 'undefined',
    ...extraPlaceholders
  ].includes(str);
};

export const getStudentFieldValue = (student, field) => {
  const data = parseStudentData(student);

  if (field.key === 'attendance') {
    const att = getFirstNonEmpty(student, data, ['attendance', 'attendance_percentage', 'Attendance']);
    return att || 'N/A';
  }

  if (field.key === 'transport') {
    const hasRoute = !isFacilityPlaceholder(
      getFirstNonEmpty(student, data, ['transport_route', 'bus_route', 'route_name', 'routeName', 'Route Name', 'Route']),
      ['route assigned', 'college transport route']
    );
    const hasBus = !isFacilityPlaceholder(
      getFirstNonEmpty(student, data, ['bus_number', 'bus_no', 'busNo', 'Bus Number', 'Bus No']),
      ['bus assigned', 'bus 1']
    );
    const hasStop = !isFacilityPlaceholder(
      getFirstNonEmpty(student, data, ['bus_stop', 'pickup_point', 'stop_name', 'stage_name', 'Pickup Stop', 'Stop']),
      ['stop assigned', 'pickup stop', 'main stage']
    );
    return student?.accommodation === 'Transport' || hasRoute || hasBus || hasStop
      ? 'Allocated'
      : 'Not Allocated';
  }

  if (field.key === 'hostel') {
    const hasHostelName = !isFacilityPlaceholder(
      getFirstNonEmpty(student, data, ['hostel_name', 'hostel_code', 'hostelCode', 'hostel', 'Hostel Name', 'Hostel Block']),
      ['hostel block', 'college hostel block']
    );
    const hasRoom = !isFacilityPlaceholder(
      getFirstNonEmpty(student, data, ['room_number', 'room_no', 'roomNo', 'roomNumber', 'Room Number', 'Room No']),
      ['room allocated']
    );
    return student?.accommodation === 'Hostel' || (hasHostelName && hasRoom)
      ? 'Allocated'
      : 'Not Allocated';
  }

  if (field.key === 'preferred_parent_mobile') {
    const pref = String(
      getFirstNonEmpty(student, data, ['preferred_parent_mobile', 'Preferred Mobile', 'preferred_mobile']) || 'father'
    ).trim().toLowerCase();
    const isMother = pref === 'mother';
    const prefLabel = isMother ? 'Mother Number' : 'Father Number';
    const prefNumber = isMother
      ? getFirstNonEmpty(student, data, ['parent_mobile2', 'Parent Mobile Number 2', 'Parent Mobile 2'])
      : getFirstNonEmpty(student, data, ['parent_mobile1', 'Parent Mobile Number 1', 'Parent Mobile 1']);
    return prefNumber ? `${prefLabel} (${prefNumber})` : prefLabel;
  }

  const keys = [field.key, field.label, ...(field.altKeys || [])].filter(Boolean);

  for (const key of keys) {
    if (!isEmptyValue(student[key])) {
      if (field.key === 'merit_status') {
        const normalized = String(student[key]).trim().toLowerCase();
        if (normalized === 'yes') return 'Yes';
        if (normalized === 'no') return 'No';
        return '';
      }
      return student[key];
    }
  }

  for (const key of keys) {
    if (!isEmptyValue(data[key])) {
      if (field.key === 'merit_status') {
        const normalized = String(data[key]).trim().toLowerCase();
        if (normalized === 'yes') return 'Yes';
        if (normalized === 'no') return 'No';
        return '';
      }
      return data[key];
    }
  }

  return '';
};

export const buildExportFieldOptions = (forms = [], canViewField = () => true) => {
  const seen = new Set();
  const fields = [];

  CORE_EXPORT_FIELDS.forEach((field) => {
    if (!canViewField(field.permissionKey || field.key)) return;
    if (seen.has(field.key)) return;
    seen.add(field.key);
    fields.push(field);
  });

  forms.forEach((form) => {
    if (!form?.is_active) return;
    const formFields = Array.isArray(form.form_fields) ? form.form_fields : [];
    formFields.forEach((formField) => {
      if (formField.isEnabled === false) return;
      const key = (formField.key || formField.label || '').trim();
      if (!key) return;
      const normalizedKey = key.toLowerCase();
      if (HARDCODED_FORM_KEYS.has(normalizedKey) || seen.has(key)) return;
      if (normalizedKey.startsWith('field_')) return;
      seen.add(key);
      fields.push({
        key,
        label: formField.label || key,
        group: 'Additional Registration Fields',
        altKeys: formField.label && formField.label !== key ? [formField.label] : []
      });
    });
  });

  return fields;
};

export const buildStudentsCsv = (students, selectedFields) => {
  const headers = selectedFields.map((field) => field.label);
  const rows = students.map((student) =>
    selectedFields.map((field) => escapeCsvCell(getStudentFieldValue(student, field))).join(',')
  );
  return [headers.join(','), ...rows].join('\n');
};

const XML_INVALID_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

const escapeXml = (val) =>
  String(val ?? '')
    .replace(XML_INVALID_CHARS_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const getExcelColName = (colIdx) => {
  let n = colIdx;
  let name = '';
  while (n >= 0) {
    name = String.fromCharCode((n % 26) + 65) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const computeCrc32 = (bytes) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const deflateRawIfSupported = async (bytes) => {
  if (typeof CompressionStream === 'undefined') {
    return { data: bytes, method: 0 };
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const compressedBuffer = await new Response(cs.readable).arrayBuffer();
    return { data: new Uint8Array(compressedBuffer), method: 8 };
  } catch {
    return { data: bytes, method: 0 };
  }
};

const buildZipBytes = async (entries) => {
  const encoder = new TextEncoder();
  const prepared = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const rawBytes = typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const crc = computeCrc32(rawBytes);
    const { data: compBytes, method } = await deflateRawIfSupported(rawBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, method, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, compBytes.length, true);
    lv.setUint32(22, rawBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    prepared.push({
      nameBytes,
      compBytes,
      rawLength: rawBytes.length,
      crc,
      method,
      localHeader,
      offset
    });
    offset += localHeader.length + compBytes.length;
  }

  const centralHeaders = [];
  let centralSize = 0;
  for (const item of prepared) {
    const ch = new Uint8Array(46 + item.nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, item.method, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, item.crc, true);
    cv.setUint32(20, item.compBytes.length, true);
    cv.setUint32(24, item.rawLength, true);
    cv.setUint16(28, item.nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, item.offset, true);
    ch.set(item.nameBytes, 46);
    centralHeaders.push(ch);
    centralSize += ch.length;
  }

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, prepared.length, true);
  ev.setUint16(10, prepared.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const item of prepared) {
    output.set(item.localHeader, pos);
    pos += item.localHeader.length;
    output.set(item.compBytes, pos);
    pos += item.compBytes.length;
  }
  for (const ch of centralHeaders) {
    output.set(ch, pos);
    pos += ch.length;
  }
  output.set(eocd, pos);
  return output;
};

const CENTER_ALIGNED_FIELD_KEYS = new Set([
  'admission_number',
  'admission_date',
  'gender',
  'dob',
  'student_mobile',
  'parent_mobile1',
  'parent_mobile2',
  'preferred_parent_mobile',
  'attendance',
  'transport',
  'hostel',
  'adhar_no',
  'apaar_id',
  'batch',
  'section',
  'current_year',
  'current_semester',
  'student_status',
  'scholar_status',
  'merit_status',
  'fee_status',
  'registration_status',
  'certificates_status',
  'caste'
]);

const getDataCellStyleIndex = (fieldKey) => {
  if (fieldKey === 'pin_no' || fieldKey === 'roll_number') return 8; // Bold centered
  if (fieldKey === 'stud_type') return 9; // Bold blue centered
  if (CENTER_ALIGNED_FIELD_KEYS.has(fieldKey)) return 7; // Regular centered
  return 6; // Regular left-aligned
};

const buildGeneratedMetaText = (totalStudents = 0) => {
  const nowStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });
  return `Total Students: ${totalStudents} | Generated On: ${nowStr}`;
};

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="8">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="9.5"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1D4ED8"/><name val="Calibri"/></font>
    <font><b/><sz val="9.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1B365D"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1D4ED8"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left/><right/><top/><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF334155"/></left>
      <right style="thin"><color rgb="FF334155"/></right>
      <top style="thin"><color rgb="FF334155"/></top>
      <bottom style="thin"><color rgb="FF334155"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="11">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" indent="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="0" xfId="0" applyFill="1"/>
    <xf numFmtId="0" fontId="4" fillId="5" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="5" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="6" fillId="6" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="7" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center" indent="1" wrapText="1"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;

export const buildStudentsExcelBytes = async ({
  students = [],
  selectedFields = []
}) => {
  const colCount = Math.max(selectedFields.length, 1);
  const lastCol = getExcelColName(colCount - 1);
  const rightMetaText = buildGeneratedMetaText(students.length);

  // Compute optimal column widths from selected field labels and student values
  const colWidths = selectedFields.map((field) => Math.max(String(field.label || '').length + 4, 13));
  const rowCellData = students.map((student) =>
    selectedFields.map((field, colIdx) => {
      const text = formatExportValue(getStudentFieldValue(student, field));
      const longestLine = text.split(/\r?\n/).reduce((max, line) => Math.max(max, line.length), 0);
      if (longestLine + 4 > colWidths[colIdx]) {
        colWidths[colIdx] = Math.min(longestLine + 4, 38);
      }
      return {
        text,
        styleIdx: getDataCellStyleIndex(field.key)
      };
    })
  );

  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const inlineCell = (ref, styleIdx, text) =>
    `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`;

  const bannerRowCells = (rowNum, styleIdx, firstCellText) => {
    let cells = inlineCell(`A${rowNum}`, styleIdx, firstCellText);
    for (let c = 1; c < colCount; c++) {
      cells += `<c r="${getExcelColName(c)}${rowNum}" s="${styleIdx}"/>`;
    }
    return cells;
  };

  const merges = [`<mergeCell ref="A1:${lastCol}1"/>`];
  let row2Cells = '';
  let row2Height = 24;

  if (colCount === 1) {
    row2Cells = inlineCell('A2', 2, `STUDENT DATABASE \u2014 OVERVIEW | ${rightMetaText}`);
    row2Height = 32;
  } else {
    const splitCol = Math.max(1, colCount - Math.min(4, Math.floor(colCount / 2)));
    const leftEndCol = getExcelColName(splitCol - 1);
    const rightStartCol = getExcelColName(splitCol);

    row2Cells = inlineCell('A2', 2, 'STUDENT DATABASE \u2014 OVERVIEW');
    for (let c = 1; c < splitCol; c++) {
      row2Cells += `<c r="${getExcelColName(c)}2" s="2"/>`;
    }
    row2Cells += inlineCell(`${rightStartCol}2`, 10, rightMetaText);
    for (let c = splitCol + 1; c < colCount; c++) {
      row2Cells += `<c r="${getExcelColName(c)}2" s="10"/>`;
    }

    if (splitCol > 1) {
      merges.push(`<mergeCell ref="A2:${leftEndCol}2"/>`);
    }
    if (colCount - splitCol > 1) {
      merges.push(`<mergeCell ref="${rightStartCol}2:${lastCol}2"/>`);
    }

    const rightColsWidth = colWidths.slice(splitCol).reduce((sum, w) => sum + w, 0);
    if (rightMetaText.length > rightColsWidth) {
      row2Height = 30;
    }
  }

  const rowChunks = [];
  rowChunks.push(`<row r="1" ht="28" customHeight="1">${bannerRowCells(1, 1, 'PYDAH GROUP OF COLLEGES')}</row>`);
  rowChunks.push(`<row r="2" ht="${row2Height}" customHeight="1">${row2Cells}</row>`);
  rowChunks.push(`<row r="3" ht="8" customHeight="1">${bannerRowCells(3, 4, '')}</row>`);

  const headerCells = selectedFields
    .map((field, colIdx) => inlineCell(`${getExcelColName(colIdx)}4`, 5, field.label || ''))
    .join('');
  rowChunks.push(`<row r="4" ht="24" customHeight="1">${headerCells}</row>`);

  rowCellData.forEach((cells, idx) => {
    const rowNum = idx + 5;
    let maxLines = 1;
    const rowXmlCells = cells
      .map((cell, colIdx) => {
        const width = Math.max(colWidths[colIdx] - 3, 10);
        const wrappedLines = cell.text
          ? cell.text.split(/\r?\n/).reduce((sum, part) => sum + Math.max(1, Math.ceil(part.length / width)), 0)
          : 1;
        if (wrappedLines > maxLines) maxLines = wrappedLines;
        return inlineCell(`${getExcelColName(colIdx)}${rowNum}`, cell.styleIdx, cell.text);
      })
      .join('');
    const rowHeight = Math.max(20, Math.min(maxLines * 14 + 6, 90));
    rowChunks.push(`<row r="${rowNum}" ht="${rowHeight}" customHeight="1">${rowXmlCells}</row>`);
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowChunks.join('')}</sheetData>
  <mergeCells count="${merges.length}">${merges.join('')}</mergeCells>
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Student Database" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipBytes([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: STYLES_XML },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml }
  ]);
};

export const buildStudentsExcelBlob = async (options) => {
  const bytes = await buildStudentsExcelBytes(options);
  return new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
};

const appendFilterParams = (queryParams, filters = {}) => {
  Object.entries(filters).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    if (key === 'batch') queryParams.append('filter_batch', value);
    else if (key === 'course') queryParams.append('filter_course', value);
    else if (key === 'branch') queryParams.append('filter_branch', value);
    else if (key === 'section') queryParams.append('filter_section', value);
    else if (key === 'year') queryParams.append('filter_year', value);
    else if (key === 'semester') queryParams.append('filter_semester', value);
    else if (key === 'dateFrom') queryParams.append('filter_dateFrom', value);
    else if (key === 'dateTo') queryParams.append('filter_dateTo', value);
    else if (key === 'pinNumberStatus') queryParams.append('filter_pinNumberStatus', value);
    else if (key.startsWith('filter_')) queryParams.append(key, value);
    else if (key.startsWith('field_')) queryParams.append(`filter_field_${key.replace('field_', '')}`, value);
    else queryParams.append(`filter_${key}`, value);
  });
};

export const fetchStudentsForExport = async ({ filters = {}, search = '' } = {}) => {
  const CHUNK_SIZE = 500;
  const allStudents = [];
  let offset = 0;

  while (true) {
    const queryParams = new URLSearchParams();
    appendFilterParams(queryParams, filters);
    if (search && search.trim()) {
      queryParams.append('search', search.trim());
    }
    queryParams.append('limit', String(CHUNK_SIZE));
    queryParams.append('offset', String(offset));

    const response = await api.get(`/students?${queryParams.toString()}`, {
      timeout: 120000
    });
    const batch = response.data?.data || [];
    allStudents.push(...batch);

    const total = Number(response.data?.pagination?.total);
    if (batch.length < CHUNK_SIZE || (Number.isFinite(total) && total > 0 && allStudents.length >= total)) {
      break;
    }
    offset += CHUNK_SIZE;
  }

  return allStudents;
};

export const fetchSelectedStudentsForExport = async ({
  selectedAdmissionNumbers = [],
  selectedStudents = []
} = {}) => {
  const byAdmission = new Map();
  selectedStudents.forEach((student) => {
    if (student?.admission_number) {
      byAdmission.set(String(student.admission_number), student);
    }
  });

  const missingIds = selectedAdmissionNumbers.filter(
    (admNo) => admNo && !byAdmission.has(String(admNo))
  );

  if (missingIds.length > 0) {
    const results = await Promise.all(
      missingIds.map((admNo) =>
        api
          .get(`/students/${encodeURIComponent(admNo)}`)
          .then((res) => res.data?.data || res.data?.student || null)
          .catch(() => null)
      )
    );
    results.forEach((student) => {
      if (student?.admission_number) {
        byAdmission.set(String(student.admission_number), student);
      }
    });
  }

  return selectedAdmissionNumbers
    .map((admNo) => byAdmission.get(String(admNo)))
    .filter(Boolean);
};

export const enrichStudentsAttendance = async (students = []) => {
  if (!Array.isArray(students) || students.length === 0 || students.length > 100) {
    return students;
  }

  const enriched = [...students];
  const BATCH_SIZE = 10;

  for (let i = 0; i < enriched.length; i += BATCH_SIZE) {
    const chunk = enriched.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      chunk.map((student) => {
        if (!student?.id) return Promise.resolve(null);
        return api
          .get(`/attendance/student/${student.id}/history`)
          .then((res) => res.data?.data || null)
          .catch(() => null);
      })
    );

    results.forEach((data, idx) => {
      if (!data) return;
      const totals = data?.semester?.totals || data?.monthly?.totals || data?.weekly?.totals;
      const present = totals?.present || 0;
      const absent = totals?.absent || 0;
      const markedDays = present + absent;
      const formatted = (!totals || markedDays === 0)
        ? 'N/A'
        : `${Math.round((present / markedDays) * 100)}%`;
      enriched[i + idx] = {
        ...enriched[i + idx],
        attendance: formatted
      };
    });
  }

  return enriched;
};
