const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const {
  createStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  deleteStudent,
} = require('../controllers/studentController');

const router = express.Router();

router.use(authenticate);

router.post('/', authorize('admin'), createStudent);
router.get('/', authorize('admin', 'student'), getAllStudents);
router.get('/:id', authorize('admin', 'student'), getStudentById);
router.put('/:id', authorize('admin'), updateStudent);
router.delete('/:id', authorize('admin'), deleteStudent);

module.exports = router;
