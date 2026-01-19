// seed.js - Fixed version without created_at column
const bcrypt = require('bcryptjs');
const { pool } = require('./config/db');

async function seedDatabase() {
  try {
    console.log('🌱 Starting database seeding...');

    // Check if admin user already exists
    const checkAdmin = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      ['admin']
    );

    if (checkAdmin.rows.length > 0) {
      console.log('⚠️  Admin user already exists, skipping seed');
      return;
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash('admin123', 10);
    console.log('🔐 Generated password hash:', hashedPassword);

    // Insert admin user WITHOUT created_at column
    const userResult = await pool.query(
      `INSERT INTO users (username, password_hash, role, is_active) 
       VALUES ($1, $2, $3, $4) 
       RETURNING id, username, role, is_active`,
      ['admin', hashedPassword, 'admin', true]
    );

    const adminUser = userResult.rows[0];
    console.log('✅ Admin user created:', adminUser);

    // Create initial assets for admin
    await pool.query(
      `INSERT INTO user_assets (user_id, inr_balance, usdt_balance) 
       VALUES ($1, $2, $3)`,
      [adminUser.id, 100000, 1000]
    );

    console.log('✅ Admin assets created (INR: 100000, USDT: 1000)');

    // Verify the user was created correctly
    const verifyUser = await pool.query(
      'SELECT id, username, password_hash, role, is_active FROM users WHERE username = $1',
      ['admin']
    );

    if (verifyUser.rows.length > 0) {
      const user = verifyUser.rows[0];
      console.log('\n📋 Verification:');
      console.log('   User ID:', user.id);
      console.log('   Username:', user.username);
      console.log('   Role:', user.role);
      console.log('   Active:', user.is_active);
      console.log('   Hash length:', user.password_hash.length);
      console.log('   Hash format valid:', /^\$2[aby]\$/.test(user.password_hash));
      
      // Test the password immediately
      const testCompare = await bcrypt.compare('admin123', user.password_hash);
      console.log('   Password test:', testCompare ? '✅ VALID' : '❌ INVALID');
    }

    console.log('\n✅ Database seeding completed successfully!');
    console.log('   Username: admin');
    console.log('   Password: admin123');

  } catch (error) {
    console.error('❌ Seeding failed:', error);
  } finally {
    await pool.end();
  }
}

seedDatabase();