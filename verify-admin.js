// verify-admin.js - Check and fix admin password
const bcrypt = require('bcryptjs');
const { pool } = require('./config/db');

async function verifyAndFixAdmin() {
  try {
    console.log('🔍 Checking admin user...\n');

    // Get admin user details
    const result = await pool.query(
      'SELECT id, username, password_hash, role, is_active FROM users WHERE username = $1',
      ['admin']
    );

    if (result.rows.length === 0) {
      console.log('❌ Admin user does not exist!');
      return;
    }

    const user = result.rows[0];
    
    console.log('📋 Current Admin User:');
    console.log('   ID:', user.id);
    console.log('   Username:', user.username);
    console.log('   Role:', user.role);
    console.log('   Active:', user.is_active);
    console.log('   Password hash:', user.password_hash);
    console.log('   Hash length:', user.password_hash?.length);
    console.log('   Hash format:', user.password_hash?.substring(0, 7));
    console.log();

    // Test current password
    console.log('🧪 Testing password "admin123"...');
    const isValid = await bcrypt.compare('admin123', user.password_hash);
    console.log('   Result:', isValid ? '✅ VALID' : '❌ INVALID');
    console.log();

    if (!isValid) {
      console.log('🔧 Password is invalid. Generating new hash...\n');
      
      // Generate new hash
      const newHash = await bcrypt.hash('admin123', 10);
      console.log('   New hash:', newHash);
      console.log('   New hash length:', newHash.length);
      
      // Test the new hash before updating
      const testNew = await bcrypt.compare('admin123', newHash);
      console.log('   Test new hash:', testNew ? '✅ VALID' : '❌ INVALID');
      console.log();

      if (testNew) {
        // Update the database
        console.log('💾 Updating database...');
        await pool.query(
          'UPDATE users SET password_hash = $1 WHERE username = $2',
          [newHash, 'admin']
        );
        
        // Verify the update
        const verify = await pool.query(
          'SELECT password_hash FROM users WHERE username = $1',
          ['admin']
        );
        
        const finalTest = await bcrypt.compare('admin123', verify.rows[0].password_hash);
        console.log('   Update successful:', finalTest ? '✅ YES' : '❌ NO');
        console.log();
        
        if (finalTest) {
          console.log('✅ Admin password successfully reset!');
          console.log('   Username: admin');
          console.log('   Password: admin123');
        }
      } else {
        console.log('❌ New hash generation failed!');
      }
    } else {
      console.log('✅ Admin password is already correct!');
      console.log('   Username: admin');
      console.log('   Password: admin123');
    }

  } catch (error) {
    console.error('❌ Error:', error.message);
    console.error(error);
  } finally {
    await pool.end();
  }
}

verifyAndFixAdmin();