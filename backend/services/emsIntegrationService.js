/**
 * EMS Integration Service
 * Calls the Examination Management System (EMS) SDMS integration API
 * to fetch a student's exams, subjects, and dynamically calculated fees (with late fee).
 */

const getEmsBaseUrl = () =>
  String(process.env.EMS_BACKEND_URL || 'http://localhost:4000').replace(/\/+$/, '');

const getEmsApiKey = () =>
  String(process.env.EMS_SDMS_API_KEY || '').trim();

async function requestEms(path, options = {}) {
  const baseUrl = getEmsBaseUrl();
  const apiKey = getEmsApiKey();

  if (!apiKey) {
    const err = new Error('EMS_SDMS_API_KEY is not configured in SDMS backend');
    err.statusCode = 503;
    throw err;
  }

  const response = await fetch(`${baseUrl}/api/sdms-integration${path}`, {
    method: options.method || 'GET',
    headers: {
      'x-api-key': apiKey,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const contentType = response.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      (typeof body === 'object' && body?.message) ||
      (typeof body === 'string' && body.trim()) ||
      `EMS API returned ${response.status}`;
    const err = new Error(message);
    err.statusCode = response.status;
    throw err;
  }

  return body;
}

async function getStudentExamsAndFees(identifier, { asOf } = {}) {
  const params = new URLSearchParams();
  if (asOf) params.set('asOf', asOf);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestEms(`/students/${encodeURIComponent(identifier)}/exams-and-fees${qs}`);
}

async function getStudentExamFeePreview(
  identifier,
  examId,
  { subjectIds, examType, asOf } = {},
) {
  const params = new URLSearchParams();
  if (Array.isArray(subjectIds) && subjectIds.length > 0) {
    params.set('subjectIds', subjectIds.join(','));
  }
  if (examType) params.set('examType', examType);
  if (asOf) params.set('asOf', asOf);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return requestEms(
    `/students/${encodeURIComponent(identifier)}/exams/${encodeURIComponent(examId)}/fee-preview${qs}`,
  );
}

async function applyForStudentExam(identifier, examId, payload = {}) {
  return requestEms(
    `/students/${encodeURIComponent(identifier)}/exams/${encodeURIComponent(examId)}/apply`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

async function recordExamPaymentInEms(identifier, examId, payload = {}) {
  return requestEms(
    `/students/${encodeURIComponent(identifier)}/exams/${encodeURIComponent(examId)}/record-payment`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

module.exports = {
  getStudentExamsAndFees,
  getStudentExamFeePreview,
  applyForStudentExam,
  recordExamPaymentInEms,
};
