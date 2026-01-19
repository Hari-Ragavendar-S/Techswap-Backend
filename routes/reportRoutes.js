// Report routes for reading price history grouped by period.
const express = require('express');
const { getReport } = require('../controllers/reportController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect(['ADMIN', 'EMPLOYEE']), getReport);

module.exports = router;
