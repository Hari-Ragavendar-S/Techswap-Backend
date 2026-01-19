// Price management controller. Admins change prices; everyone can view the latest.
const { pool } = require('../config/db');

// Get the most recent active price.
const getCurrentPrice = async (_req, res) => {
  const result = await pool.query(
    'SELECT id, buy_price, sell_price, valid_from, valid_until, is_active, created_at FROM price_settings WHERE is_active=TRUE ORDER BY created_at DESC LIMIT 1'
  );
  return res.json(result.rows[0] || null);
};

// Create a new price entry, preserving history and deactivating the previous one.
const updatePrice = async (req, res) => {
  const { buy_price, sell_price } = req.body;
  if (!buy_price || !sell_price) {
    return res.status(400).json({ message: 'Buy and Sell prices are required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE price_settings SET is_active=FALSE, valid_until=NOW() WHERE is_active=TRUE');
    const validFrom = new Date();
    const validUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const insertRes = await client.query(
      `INSERT INTO price_settings (buy_price, sell_price, valid_from, valid_until, is_active)
       VALUES ($1,$2,$3,$4,TRUE) RETURNING *`,
      [buy_price, sell_price, validFrom, validUntil]
    );
    await client.query('COMMIT');

    // Emit live update to all connected clients.
    const io = req.app.get('io');
    if (io) {
      io.emit('price:update', insertRes.rows[0]);
    }
    return res.status(201).json(insertRes.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    return res.status(500).json({ message: 'Failed to update price', error: err.message });
  } finally {
    client.release();
  }
};

// Return full price history for transparency.
const getHistory = async (_req, res) => {
  const history = await pool.query(
    'SELECT id, buy_price, sell_price, valid_from, valid_until, is_active, created_at FROM price_settings ORDER BY created_at DESC'
  );
  return res.json(history.rows);
};

module.exports = { getCurrentPrice, updatePrice, getHistory };
