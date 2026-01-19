// Complete database configuration for Supabase
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

// ⚠️ REPLACE 'YOUR_ACTUAL_PASSWORD' WITH YOUR REAL SUPABASE DATABASE PASSWORD
const connectionString = 'postgresql://postgres:Techneysoft@12345@db.elrdindejtbgalrdqcnb.supabase.co:5432/postgres';

// Supabase requires SSL
const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false  // Required for Supabase connection
  }
});

// Test the connection immediately
pool.connect((err, client, release) => {
  if (err) {
    console.error('❌ Database connection error:', err.message);
  } else {
    console.log('✅ Connected to Supabase PostgreSQL successfully');
    release();
  }
});

// Create required tables and a default admin
const initDb = async () => {
  try {
    console.log('🔄 Initializing database tables...');
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN','EMPLOYEE')),
        is_active BOOLEAN DEFAULT TRUE
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS price_settings (
        id SERIAL PRIMARY KEY,
        buy_price NUMERIC(18,4) NOT NULL,
        sell_price NUMERIC(18,4) NOT NULL,
        valid_from TIMESTAMPTZ NOT NULL,
        valid_until TIMESTAMPTZ NOT NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_assets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        inr_balance NUMERIC(18,2) DEFAULT 0,
        usdt_balance NUMERIC(18,2) DEFAULT 0,
        UNIQUE(user_id)
      );
    `);

    // Seed a single admin if none exists
    const adminCount = await pool.query("SELECT COUNT(*) FROM users WHERE role='ADMIN'");
    let adminId;
    if (parseInt(adminCount.rows[0].count, 10) === 0) {
      const hash = await bcrypt.hash('Admin@123', 10);
      const adminRes = await pool.query(
        `INSERT INTO users (username, password_hash, role, is_active) VALUES ($1,$2,$3,$4) RETURNING id`,
        ['admin', hash, 'ADMIN', true]
      );
      adminId = adminRes.rows[0].id;
      console.log('👑 Default admin created with username: "admin", password: "Admin@123"');
    } else {
      const existing = await pool.query("SELECT id FROM users WHERE role='ADMIN' LIMIT 1");
      adminId = existing.rows[0]?.id;
    }
    
    if (adminId) {
      await pool.query(
        'INSERT INTO user_assets (user_id, inr_balance, usdt_balance) VALUES ($1,$2,$3) ON CONFLICT (user_id) DO NOTHING',
        [adminId, 0, 0]
      );
    }

    console.log('✅ Database initialization complete!');
  } catch (error) {
    console.error('❌ Database initialization failed:', error.message);
    throw error;
  }
};

module.exports = { pool, initDb };