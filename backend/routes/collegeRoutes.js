const express = require('express');
const router = express.Router();

const collegeController = require('../controllers/collegeController');
const authMiddleware = require('../middleware/auth');
const { attachUserScope } = require('../middleware/rbac');
const upload = require('../config/uploadConfig');

// Public routes (no auth required)
router.get('/public', collegeController.getPublicColleges);

// Image retrieval routes - PUBLIC (no auth) so they can be embedded in img tags
router.get('/:id/header-image', collegeController.getHeaderImage);
router.get('/:id/footer-image', collegeController.getFooterImage);
router.get('/:id/principal-signature', collegeController.getPrincipalSignature);
router.get('/:id/courses/:courseId/header-image', collegeController.getCourseHeaderImage);
router.get('/:id/courses/:courseId/footer-image', collegeController.getCourseFooterImage);
router.get('/:id/courses/:courseId/principal-signature', collegeController.getCoursePrincipalSignature);

// All routes below require admin authentication
router.use(authMiddleware);

// Image upload routes (require auth)
router.post('/:id/upload-header', upload.single('header'), collegeController.uploadHeaderImage);
router.post('/:id/upload-footer', upload.single('footer'), collegeController.uploadFooterImage);
router.post('/:id/upload-principal-signature', upload.single('signature'), collegeController.uploadPrincipalSignature);
router.delete('/:id/principal-signature', collegeController.deletePrincipalSignature);
router.delete('/:id/header-image', collegeController.deleteHeaderImage);
router.delete('/:id/footer-image', collegeController.deleteFooterImage);

// Course-level letterhead upload/delete/config routes
router.post('/:id/courses/:courseId/upload-header', upload.single('header'), collegeController.uploadCourseHeaderImage);
router.post('/:id/courses/:courseId/upload-footer', upload.single('footer'), collegeController.uploadCourseFooterImage);
router.post('/:id/courses/:courseId/upload-principal-signature', upload.single('signature'), collegeController.uploadCoursePrincipalSignature);
router.delete('/:id/courses/:courseId/header-image', collegeController.deleteCourseHeaderImage);
router.delete('/:id/courses/:courseId/footer-image', collegeController.deleteCourseFooterImage);
router.delete('/:id/courses/:courseId/principal-signature', collegeController.deleteCoursePrincipalSignature);
router.get('/:collegeId/course-letterheads', attachUserScope, collegeController.getCourseLetterheads);
router.put('/:collegeId/courses/:courseId/letterhead', collegeController.saveCourseLetterhead);
router.delete('/:collegeId/courses/:courseId/letterhead', collegeController.deleteCourseLetterhead);

// Super admin dashboard stats (college-wise) — must be before /:collegeId
router.get('/dashboard-stats', attachUserScope, collegeController.getCollegeDashboardStats);

// College list (no param)
router.get('/', attachUserScope, collegeController.getColleges);
router.post('/', collegeController.createCollege);

// Specific named routes before :collegeId
router.get('/:collegeId/courses', attachUserScope, collegeController.getCollegeCourses);
router.get('/:collegeId/branches', attachUserScope, collegeController.getCollegeBranches);
router.get('/:collegeId/branches-with-hods', attachUserScope, collegeController.getBranchesWithHodStatus);
router.get('/:collegeId/affected-students', collegeController.getAffectedStudentsByCollege);

// Generic :collegeId routes LAST
router.get('/:collegeId', collegeController.getCollege);
router.put('/:collegeId', collegeController.updateCollege);
router.delete('/:collegeId', collegeController.deleteCollege);

module.exports = router;
