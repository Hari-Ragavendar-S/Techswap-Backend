// routes/authRoutes.js - COMPLETE FILE
const express = require('express');
const { 
  login, 
  register, 
  me,
  getAllUsers,
  createUserByAdmin,
  changePassword
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Public routes
router.post('/login', login);

// Protected routes - Admin only
router.post('/register', protect(['ADMIN']), register);
router.get('/users', protect(['ADMIN']), getAllUsers);
router.post('/users', protect(['ADMIN']), createUserByAdmin);

// Protected routes - Admin + Employee
router.get('/me', protect(['ADMIN', 'EMPLOYEE']), me);
router.post('/change-password', protect(['ADMIN', 'EMPLOYEE']), changePassword);

module.exports = router;