const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const { attachUserScope, verifyPermission } = require('../middleware/rbac');
const academicContentController = require('../controllers/academicContentController');

const assignmentUploadDirectory = path.join(process.cwd(), 'uploads', 'assignment-submissions');
fs.mkdirSync(assignmentUploadDirectory, { recursive: true });
const allowedSubmissionExtensions = new Set([
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
  '.txt', '.zip', '.jpg', '.jpeg', '.png'
]);
const submissionUpload = multer({
  storage: multer.diskStorage({
    destination: assignmentUploadDirectory,
    filename: (req, file, callback) => {
      callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
    }
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!allowedSubmissionExtensions.has(extension)) {
      return callback(new Error('Upload a PDF, Office document, text file, ZIP, or image'));
    }
    callback(null, true);
  }
});

const uploadStudentSubmission = (req, res, next) => {
  submissionUpload.single('file')(req, res, (error) => {
    if (!error) return next();
    const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      success: false,
      message: status === 413 ? 'Assignment files must be 20 MB or smaller' : error.message
    });
  });
};

router.get('/download', academicContentController.downloadMaterial);

router.use(authMiddleware);
router.use(attachUserScope);

router.get('/', academicContentController.list);
router.post('/', verifyPermission('faculty_academics', 'upload_content'), academicContentController.create);
router.get('/:id', academicContentController.getById);
router.put('/:id', verifyPermission('faculty_academics', 'upload_content'), academicContentController.update);
router.delete('/:id', verifyPermission('faculty_academics', 'upload_content'), academicContentController.remove);
router.post('/:id/submit', uploadStudentSubmission, academicContentController.submit);

module.exports = router;
