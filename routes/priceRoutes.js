// Price routes for viewing and updating prices.
const express = require('express');
const { getCurrentPrice, updatePrice, getHistory } = require('../controllers/priceController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/current', protect(['ADMIN', 'EMPLOYEE']), getCurrentPrice);
router.get('/history', protect(['ADMIN', 'EMPLOYEE']), getHistory);
router.post('/', protect(['ADMIN']), updatePrice);

module.exports = router;
