const crypto = require('crypto');
const express = require('express');
const fs = require('fs');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const makerSpaceController = require('../controllers/makerSpaceController');
const authMiddleware = require('../middleware/auth');
const { verifyPermission } = require('../middleware/rbac');
const { MODULES } = require('../constants/rbac');

const imageExtensions = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp'
};
const acceptedExtensions = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp']
};

const uploadDirectory = path.join(process.cwd(), 'uploads', 'maker-space');
fs.mkdirSync(uploadDirectory, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (req, file, callback) => {
      callback(null, `${crypto.randomUUID()}${imageExtensions[file.mimetype] || ''}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const expectedExtension = imageExtensions[file.mimetype];
    const actualExtension = path.extname(file.originalname).toLowerCase();
    if (!expectedExtension || !acceptedExtensions[file.mimetype].includes(actualExtension)) {
      return callback(new Error('Upload a JPEG, PNG, or WebP image'));
    }
    callback(null, true);
  }
});

const uploadProjectImage = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();
    const status = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      success: false,
      message: status === 413 ? 'Project images must be 5 MB or smaller' : error.message
    });
  });
};

router.use(authMiddleware);

router.get('/content', makerSpaceController.getPageContent);
router.put(
  '/content',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.updatePageContent
);

router.get('/projects', makerSpaceController.getProjects);
router.get(
  '/projects/admin',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.getProjects
);
router.post(
  '/projects',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  uploadProjectImage,
  makerSpaceController.createProject
);
router.put(
  '/projects/:id',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  uploadProjectImage,
  makerSpaceController.updateProject
);
router.delete(
  '/projects/:id',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.deleteProject
);

// Visit booking routes
router.post('/visits', makerSpaceController.createVisit);
router.get('/visits/my', makerSpaceController.getMyVisits);
router.get(
  '/visits/admin',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.getAdminVisits
);
router.patch(
  '/visits/:id/status',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.updateVisitStatus
);

// Internship application routes
router.post('/internships', makerSpaceController.createInternshipApplication);
router.get('/internships/my', makerSpaceController.getMyInternshipApplications);
router.get(
  '/internships/admin',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.getAdminInternshipApplications
);
router.patch(
  '/internships/:id/status',
  verifyPermission(MODULES.MAKER_SPACE, 'manage'),
  makerSpaceController.updateInternshipStatus
);

module.exports = router;
