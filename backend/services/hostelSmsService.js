const BULKSMS_API_KEY = process.env.BULKSMS_API_KEY || '7c9c967a-4ce9-4748-9dc7-d2aaef847275';
const BULKSMS_SENDER_ID = process.env.BULKSMS_SENDER_ID || 'PYDAHK';
const BULKSMS_ENGLISH_API_URL =
  process.env.BULKSMS_ENGLISH_API_URL || 'https://www.bulksmsapps.com/api/apismsv2.aspx';
const BULKSMS_UNICODE_API_URL =
  process.env.BULKSMS_UNICODE_API_URL || 'https://www.bulksmsapps.com/api/apibulkv2.aspx';
const BULKSMS_DLT_TEMPLATE_ID =
  process.env.BULKSMS_DLT_TEMPLATE_ID || '1707175151835691501';
const BULKSMS_ENGLISH_DLT_TEMPLATE_ID =
  process.env.BULKSMS_ENGLISH_DLT_TEMPLATE_ID || '1707175151753778713';

const HOSTEL_TELUGU_OTP_TEMPLATE =
  process.env.HOSTEL_TELUGU_OTP_TEMPLATE ||
  'ప్రియమైన తల్లిదండ్రులారా, మీ {#var#} {#var#} హాస్టల్ నుండి సెలవు కోరుతున్నారు. ఈ OTP {#var#} ని షేర్ చేయండి. మీరు అంగీకరిస్తేనే -Pydah Hostel';
const HOSTEL_ENGLISH_OTP_TEMPLATE =
  process.env.HOSTEL_ENGLISH_OTP_TEMPLATE ||
  'Dear Parents, your child {#var#} is seeking leave from hostel. share this OTP {#var#}. Only if you would like to approve-Pydah Hostel';

const isValidSMSResponse = (responseData) => {
  if (!responseData || typeof responseData !== 'string') {
    return false;
  }
  if (responseData.includes('MessageId-') || !isNaN(responseData.trim())) {
    return true;
  }
  if (
    responseData.includes('<!DOCTYPE') ||
    responseData.includes('<html') ||
    responseData.includes('<body')
  ) {
    return /MessageId-(\d+)/.test(responseData);
  }
  return false;
};

const extractMessageId = (responseData) => {
  if (!responseData || typeof responseData !== 'string') return null;
  const messageIdMatch = responseData.match(/MessageId-(\d+)/);
  if (messageIdMatch) return messageIdMatch[1];
  if (responseData.includes('MessageId-')) {
    return responseData.split('MessageId-')[1].split('\n')[0].trim();
  }
  if (!isNaN(responseData.trim())) {
    return responseData.trim();
  }
  return null;
};

const sendSMSPost = async (params, isUnicode = false) => {
  const apiUrl = isUnicode ? BULKSMS_UNICODE_API_URL : BULKSMS_ENGLISH_API_URL;
  const qs = new URLSearchParams(params).toString();
  const fullUrl = `${apiUrl}${apiUrl.includes('?') ? '&' : '?'}${qs}`;
  const headers = {
    Accept: 'text/plain',
    'Content-Type': 'application/x-www-form-urlencoded',
  };

  try {
    const res = await fetch(fullUrl, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(30000),
    });
    return await res.text();
  } catch (error) {
    console.log('POST method failed, trying GET:', error.message);
    const res = await fetch(fullUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(30000),
    });
    return await res.text();
  }
};

/**
 * Send hostel leave/outing OTP SMS in both Telugu (Unicode) and English DLT templates.
 */
async function sendHostelOtpSMS({ phone, otp, studentName, gender }) {
  if (!phone || !otp) {
    return { success: false, reason: 'Missing phone or OTP' };
  }

  const relation = String(gender || '').toLowerCase() === 'male' ? 'కొడుకు' : 'కూతురు';
  const name = String(studentName || 'Student').trim();
  const otpStr = String(otp).trim();

  const smsResults = [];
  let teluguSuccess = false;
  let englishSuccess = false;

  // 1. Telugu Unicode SMS
  const teluguMessage = HOSTEL_TELUGU_OTP_TEMPLATE
    .replace('{#var#}', relation)
    .replace('{#var#}', name)
    .replace('{#var#}', otpStr);

  const teluguParams = {
    apikey: BULKSMS_API_KEY,
    sender: BULKSMS_SENDER_ID,
    number: String(phone).trim(),
    message: teluguMessage,
    templateid: BULKSMS_DLT_TEMPLATE_ID,
    coding: '3',
  };

  try {
    const teluguData = await sendSMSPost(teluguParams, true);
    if (isValidSMSResponse(teluguData)) {
      const messageId = extractMessageId(teluguData);
      if (messageId) {
        smsResults.push({ success: true, messageId, language: 'Telugu' });
        teluguSuccess = true;
      }
    } else {
      console.warn('❌ [Hostel SMS] Telugu SMS returned invalid response');
    }
  } catch (err) {
    console.warn('❌ [Hostel SMS] Telugu SMS failed:', err.message);
  }

  // 2. English SMS
  const englishMessage = HOSTEL_ENGLISH_OTP_TEMPLATE
    .replace('{#var#}', name)
    .replace('{#var#}', otpStr);

  const englishParams = {
    apikey: BULKSMS_API_KEY,
    sender: BULKSMS_SENDER_ID,
    number: String(phone).trim(),
    message: englishMessage,
    templateid: BULKSMS_ENGLISH_DLT_TEMPLATE_ID,
  };

  try {
    const englishData = await sendSMSPost(englishParams, false);
    if (isValidSMSResponse(englishData)) {
      const messageId = extractMessageId(englishData);
      if (messageId) {
        smsResults.push({ success: true, messageId, language: 'English' });
        englishSuccess = true;
      }
    } else {
      console.warn('❌ [Hostel SMS] English SMS returned invalid response');
    }
  } catch (err) {
    console.warn('❌ [Hostel SMS] English SMS failed:', err.message);
  }

  return {
    success: smsResults.length > 0,
    results: smsResults,
    teluguSuccess,
    englishSuccess,
  };
}

module.exports = {
  sendHostelOtpSMS,
  isValidSMSResponse,
  extractMessageId,
};
