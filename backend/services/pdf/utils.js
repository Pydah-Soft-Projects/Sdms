const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const http = require('http');

// Logo URL
const LOGO_URL = 'https://static.wixstatic.com/media/bfee2e_7d499a9b2c40442e85bb0fa99e7d5d37~mv2.png/v1/fill/w_162,h_89,al_c,q_85,usm_0.66_1.00_0.01,enc_avif,quality_auto/logo1.png';

/**
 * Download logo from URL and save to temporary file
 */
const downloadLogo = async () => {
  const tempDir = os.tmpdir();
  const logoPath = path.join(tempDir, `pydah_logo_${Date.now()}.png`);

  return new Promise((resolve, reject) => {
    const url = new URL(LOGO_URL);
    const client = url.protocol === 'https:' ? https : http;

    client.get(url, (response) => {
      if (response.statusCode !== 200) {
        reject(new Error(`Failed to download logo: ${response.statusCode}`));
        return;
      }

      const fileStream = fs.createWriteStream(logoPath);
      response.pipe(fileStream);

      fileStream.on('finish', () => {
        fileStream.close();
        resolve(logoPath);
      });

      fileStream.on('error', (err) => {
        fs.unlink(logoPath, () => { }); // Delete file on error
        reject(err);
      });
    }).on('error', (err) => {
      reject(err);
    });
  });
};

/**
 * Compute present short academic year (e.g. "2026-27") using the June-May cycle.
 */
const getPresentShortAcademicYear = (refDate = new Date()) => {
  const month = refDate.getMonth() + 1;
  const year = refDate.getFullYear();
  const startYear = month >= 6 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
};

/**
 * Replace any saved academic year suffix on PYDE/STUDCCF/<year> with the present academic year at print/preview time.
 */
const applyPresentAcademicYearToCode = (text) => {
  if (!text) return '';
  const presentYear = getPresentShortAcademicYear();
  return String(text).replace(
    /\b(PYDE\/STUDCCF\/)\d{4}-\d{2,4}\b/gi,
    `$1${presentYear}`
  );
};

/**
 * Safely convert a template variable value to string, blocking raw binary/Buffer image data.
 */
const resolveSafeTemplateValue = (val, fallback = '') => {
  if (val === undefined || val === null) return fallback;
  if (Buffer.isBuffer(val)) return '';
  if (typeof val === 'object') return '';
  const str = String(val);
  if (/^\s*data:image\//i.test(str) || str.includes('\x89PNG') || str.includes('\uFFFD')) {
    return '';
  }
  return str;
};

module.exports = {
    downloadLogo,
    LOGO_URL,
    getPresentShortAcademicYear,
    applyPresentAcademicYearToCode,
    resolveSafeTemplateValue
};
