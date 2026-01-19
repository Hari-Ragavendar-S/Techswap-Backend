// Report controller: reads price history and groups by period.
const { pool } = require('../config/db');

// Helper to build date ranges for filtering.
const buildDateRange = (period) => {
  const now = new Date();
  if (period === 'daily') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end };
  }
  if (period === 'monthly') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return { start, end };
  }
  if (period === 'yearly') {
    const start = new Date(now.getFullYear(), 0, 1);
    const end = new Date(now.getFullYear() + 1, 0, 1);
    return { start, end };
  }
  return null;
};

// Get report rows within the requested period.
const getReport = async (req, res) => {
  const period = (req.query.period || '').toLowerCase();
  const range = buildDateRange(period);
  if (!range) {
    return res.status(400).json({ message: 'Period must be daily, monthly, or yearly' });
  }
  const rows = await pool.query(
    `SELECT id, buy_price, sell_price, valid_from, valid_until, is_active, created_at
     FROM price_settings
     WHERE created_at >= $1 AND created_at < $2
     ORDER BY created_at DESC`,
    [range.start, range.end]
  );
  return res.json(rows.rows);
};

module.exports = { getReport };
