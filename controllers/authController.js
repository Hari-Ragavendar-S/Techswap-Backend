// controllers/authController.js - COMPLETE FILE
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

// Build a signed JWT for the client
const signToken = (user) =>
  jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    process.env.JWT_SECRET || 'supersecretjwtkey',
    { expiresIn: '1d' }
  );

// Login with username and password
const login = async (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }
  
  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE username=$1 AND is_active=TRUE',
      [username]
    );
    
    const user = result.rows[0];
    
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    const valid = await bcrypt.compare(password, user.password_hash);
    
    if (!valid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    
    const token = signToken(user);
    
    const assetsRes = await pool.query(
      'SELECT inr_balance, usdt_balance FROM user_assets WHERE user_id=$1',
      [user.id]
    );
    
    return res.json({
      token,
      role: user.role,
      username: user.username,
      assets: assetsRes.rows[0] || { inr_balance: 0, usdt_balance: 0 },
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Register a new user (admin only, via /register endpoint)
const register = async (req, res) => {
  const { username, password, role } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password required' });
  }
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const userRole = role || 'EMPLOYEE';
    
    const result = await pool.query(
      `INSERT INTO users (username, password_hash, role, is_active) 
       VALUES ($1, $2, $3, TRUE) 
       RETURNING id, username, role`,
      [username, hashedPassword, userRole]
    );
    
    const newUser = result.rows[0];
    
    // Create default assets
    await pool.query(
      'INSERT INTO user_assets (user_id, inr_balance, usdt_balance) VALUES ($1, 0, 0)',
      [newUser.id]
    );
    
    return res.status(201).json({
      message: 'User created',
      user: newUser
    });
  } catch (error) {
    console.error('Register error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ message: 'Username already exists' });
    }
    return res.status(500).json({ message: 'Server error' });
  }
};

// Get current user profile
const me = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.username, u.role, u.is_active,
              ua.inr_balance, ua.usdt_balance
       FROM users u
       LEFT JOIN user_assets ua ON u.id = ua.user_id
       WHERE u.id = $1`,
      [req.user.id]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    return res.json({ user: result.rows[0] });
  } catch (error) {
    console.error('Me error:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};

// ========== ADMIN USER MANAGEMENT FUNCTIONS ==========

// Get all users (admin only)
const getAllUsers = async (req, res) => {
  try {
    console.log('📋 Admin fetching all users');
    
    const result = await pool.query(`
      SELECT 
        u.id, 
        u.username, 
        u.role, 
        u.is_active,
        COALESCE(ua.inr_balance, 0) as inr_balance,
        COALESCE(ua.usdt_balance, 0) as usdt_balance
      FROM users u
      LEFT JOIN user_assets ua ON u.id = ua.user_id
      ORDER BY u.id ASC
    `);
    
    console.log(`✅ Found ${result.rows.length} users`);
    
    res.json({
      success: true,
      users: result.rows
    });
    
  } catch (error) {
    console.error('❌ Error fetching users:', error);
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch users' 
    });
  }
};

// Create new user by admin
const createUserByAdmin = async (req, res) => {
  const { username, password, role, initialINR, initialUSDT } = req.body;
  
  try {
    console.log('👤 Creating new user:', { username, role });
    
    // Validation
    if (!username || !password) {
      return res.status(400).json({ 
        success: false,
        message: 'Username and password are required' 
      });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ 
        success: false,
        message: 'Password must be at least 6 characters' 
      });
    }
    
    const userRole = (role || 'EMPLOYEE').toUpperCase();
    
    if (!['ADMIN', 'EMPLOYEE'].includes(userRole)) {
      return res.status(400).json({ 
        success: false,
        message: 'Invalid role. Must be ADMIN or EMPLOYEE' 
      });
    }
    
    // Check role limits
    const roleCount = await pool.query(
      'SELECT COUNT(*) as count FROM users WHERE role = $1',
      [userRole]
    );
    
    const currentCount = parseInt(roleCount.rows[0].count);
    
    if (userRole === 'ADMIN' && currentCount >= 5) {
      return res.status(400).json({ 
        success: false,
        message: 'Admin limit reached (max 5)' 
      });
    }
    
    if (userRole === 'EMPLOYEE' && currentCount >= 20) {
      return res.status(400).json({ 
        success: false,
        message: 'Employee limit reached (max 20)' 
      });
    }
    
    // Check if username already exists
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE username = $1',
      [username]
    );
    
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ 
        success: false,
        message: 'Username already exists' 
      });
    }
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    console.log('🔐 Password hashed successfully');
    
    // Create user with transaction
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Create user
      const userResult = await client.query(
        `INSERT INTO users (username, password_hash, role, is_active) 
         VALUES ($1, $2, $3, $4) 
         RETURNING id, username, role, is_active`,
        [username, hashedPassword, userRole, true]
      );
      
      const newUser = userResult.rows[0];
      console.log('✅ User created:', newUser);
      
      // Create user assets
      const inrBalance = parseFloat(initialINR) || 0;
      const usdtBalance = parseFloat(initialUSDT) || 0;
      
      await client.query(
        `INSERT INTO user_assets (user_id, inr_balance, usdt_balance) 
         VALUES ($1, $2, $3)`,
        [newUser.id, inrBalance, usdtBalance]
      );
      
      console.log('✅ User assets created');
      
      await client.query('COMMIT');
      
      res.status(201).json({
        success: true,
        message: 'User created successfully',
        user: {
          id: newUser.id,
          username: newUser.username,
          role: newUser.role,
          is_active: newUser.is_active
        }
      });
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('❌ Error creating user:', error);
    res.status(500).json({ 
      success: false,
      message: error.message || 'Failed to create user' 
    });
  }
};

// Change password function
const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user.id; // From JWT token in middleware
  
  try {
    console.log('🔐 User changing password:', userId);
    
    // Validation
    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'Current password and new password are required'
      });
    }
    
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 6 characters'
      });
    }
    
    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: 'New password must be different from current password'
      });
    }
    
    // Get user from database
    const result = await pool.query(
      'SELECT id, username, password_hash FROM users WHERE id = $1',
      [userId]
    );
    
    const user = result.rows[0];
    
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Verify current password
    const isValidPassword = await bcrypt.compare(currentPassword, user.password_hash);
    
    if (!isValidPassword) {
      console.log('❌ Current password is incorrect');
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }
    
    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    
    // Update password in database
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [newPasswordHash, userId]
    );
    
    console.log('✅ Password changed successfully for user:', user.username);
    
    res.json({
      success: true,
      message: 'Password changed successfully'
    });
    
  } catch (error) {
    console.error('❌ Change password error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to change password'
    });
  }
};

// SINGLE EXPORT STATEMENT - CORRECTED
module.exports = { 
  login, 
  register, 
  me,
  getAllUsers,
  createUserByAdmin,
  changePassword
};