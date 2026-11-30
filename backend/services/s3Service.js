const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const path = require('path');
const fs = require('fs');

const region = process.env.AWS_REGION || 'ap-south-1';
const bucketName = process.env.S3_BUCKET_NAME || 'team-pydah';
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

let s3Client = null;
if (accessKeyId && secretAccessKey) {
  s3Client = new S3Client({
    region,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

/**
 * Upload a binary buffer to S3
 * @param {Buffer} buffer - File buffer
 * @param {string} originalName - Original file name or extension
 * @param {string} mimeType - e.g. 'image/jpeg'
 * @param {string} folder - S3 folder prefix (default: 'complaints')
 * @returns {Promise<string>} Public S3 URL
 */
const uploadBufferToS3 = async (buffer, originalName, mimeType = 'image/jpeg', folder = 'complaints') => {
  const ext = (path.extname(originalName) || (mimeType.includes('png') ? '.png' : '.jpg')).toLowerCase();
  const uniqueKey = `${folder}/ticket-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;

  if (s3Client) {
    try {
      const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: uniqueKey,
        Body: buffer,
        ContentType: mimeType,
      });

      await s3Client.send(command);
      const s3Url = `https://${bucketName}.s3.${region}.amazonaws.com/${uniqueKey}`;
      return s3Url;
    } catch (err) {
      console.error('S3 Upload Error, falling back to local file storage:', err.message);
    }
  }

  // Fallback to local storage if S3 upload failed or not configured
  const localDir = path.join('uploads', folder);
  if (!fs.existsSync(localDir)) {
    fs.mkdirSync(localDir, { recursive: true });
  }
  const filename = path.basename(uniqueKey);
  fs.writeFileSync(path.join(localDir, filename), buffer);
  return `/uploads/${folder}/${filename}`;
};

/**
 * Upload a base64 image data URI to S3
 * @param {string} base64DataUri - e.g. 'data:image/jpeg;base64,...'
 * @param {string} folder - S3 folder prefix (default: 'complaints')
 * @returns {Promise<string|null>} Public S3 URL
 */
const uploadBase64ImageToS3 = async (base64DataUri, folder = 'complaints') => {
  if (!base64DataUri || typeof base64DataUri !== 'string') return null;

  const raw = base64DataUri.trim();
  if (!raw.startsWith('data:image/')) {
    // If it's already an HTTP / S3 URL or relative URL, return as-is
    return raw;
  }

  try {
    const commaIndex = raw.indexOf(',');
    if (commaIndex === -1) return null;

    const mime = raw.substring(5, raw.indexOf(';'));
    const subType = (mime.split('/')[1] || 'jpeg').toLowerCase();
    const ext = subType === 'jpeg' ? 'jpg' : subType;
    const b64Data = raw.substring(commaIndex + 1);
    const buffer = Buffer.from(b64Data, 'base64');

    return await uploadBufferToS3(buffer, `upload.${ext}`, mime, folder);
  } catch (err) {
    console.error('Failed to parse or upload base64 image to S3:', err.message);
    return null;
  }
};

module.exports = {
  uploadBufferToS3,
  uploadBase64ImageToS3,
  s3Client,
  bucketName,
  region,
};
