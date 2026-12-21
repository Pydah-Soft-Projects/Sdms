const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const examinationController = require('../controllers/examinationController');

router.use(authMiddleware);

// Get marks for the logged-in student
router.get('/my-marks', examinationController.getMyMarks);

// Get published exams, subjects & dynamic fees from EMS for logged-in student
router.get('/my-exams-and-fees', examinationController.getMyExamsAndFees);
router.get('/my-exams/:examId/fee-preview', examinationController.getMyExamFeePreview);
router.post('/my-exams/:examId/apply', examinationController.applyForMyExam);

// Get marks by student ID (accessible to staff / authorized users)
router.get('/student/:studentId/marks', examinationController.getStudentMarks);

// Get published exams, subjects & dynamic fees from EMS by student ID/PIN
router.get('/student/:studentId/exams-and-fees', examinationController.getStudentExamsAndFees);
router.get('/student/:studentId/exams/:examId/fee-preview', examinationController.getStudentExamFeePreview);
router.post('/student/:studentId/exams/:examId/apply', examinationController.applyForStudentExam);

module.exports = router;
