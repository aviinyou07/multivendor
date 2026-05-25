const { pool } = require('../../../config/db');

const AuthQueries = {
  
  findUserByEmail: async (email) => {
    const [rows] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    return rows[0] || null;
  },

  
  findUserByPhone: async (phone) => {
    const [rows] = await pool.query('SELECT * FROM users WHERE phone = ?', [phone]);
    return rows[0] || null;
  },

  
  createUser: async (connection, { name, email, phone, passwordHash, role = 'customer' }) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      `INSERT INTO users (name, email, phone, password_hash, role) 
       VALUES (?, ?, ?, ?, ?)`,
      [name, email, phone, passwordHash, role]
    );
    return result.insertId;
  },

  
  createVendor: async (connection, { userId, businessName, gstNumber, panNumber, description = '' }) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      `INSERT INTO vendors (user_id, business_name, gst_number, pan_number, status, description) 
       VALUES (?, ?, ?, ?, 'pending', ?)`,
      [userId, businessName, gstNumber, panNumber, description]
    );
    return result.insertId;
  },

  
  createCart: async (connection, userId) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      'INSERT INTO carts (user_id) VALUES (?)',
      [userId]
    );
    return result.insertId;
  },

  
  saveUserSession: async ({ userId, refreshToken, userAgent = null, ipAddress = null, expiresAt }, connection) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      `INSERT INTO user_sessions (user_id, refresh_token, user_agent, ip_address, expires_at) 
       VALUES (?, ?, ?, ?, ?)`,
      [userId, refreshToken, userAgent, ipAddress, expiresAt]
    );
    return result.insertId;
  },

  findSessionByToken: async (refreshToken) => {
    const [rows] = await pool.query(
      'SELECT * FROM user_sessions WHERE refresh_token = ?',
      [refreshToken]
    );
    return rows[0] || null;
  },

  deleteSessionByToken: async (refreshToken, connection) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      'DELETE FROM user_sessions WHERE refresh_token = ?',
      [refreshToken]
    );
    return result.affectedRows > 0;
  },

  deleteUserSessions: async (userId, connection) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      'DELETE FROM user_sessions WHERE user_id = ?',
      [userId]
    );
    return result.affectedRows > 0;
  },

  recordLoginHistory: async (userId, ipAddress, userAgent, status) => {
    await pool.query(
      'INSERT INTO login_history (user_id, ip_address, user_agent, status) VALUES (?, ?, ?, ?)',
      [userId, ipAddress, userAgent, status]
    );
  },

  findUserById: async (userId) => {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [userId]);
    return rows[0] || null;
  },

  deletePasswordResets: async (userId, connection) => {
    const conn = connection || pool;
    await conn.query('DELETE FROM password_resets WHERE user_id = ?', [userId]);
  },

  createPasswordReset: async ({ userId, otpHash, expiresAt }, connection) => {
    const conn = connection || pool;
    await conn.query(
      'INSERT INTO password_resets (user_id, otp_hash, expires_at) VALUES (?, ?, ?)',
      [userId, otpHash, expiresAt]
    );
  },

  findActivePasswordReset: async (userId) => {
    const [rows] = await pool.query(
      'SELECT * FROM password_resets WHERE user_id = ? AND used = FALSE ORDER BY created_at DESC LIMIT 1',
      [userId]
    );
    return rows[0] || null;
  },

  deletePasswordResetRecord: async (resetId) => {
    await pool.query('DELETE FROM password_resets WHERE id = ?', [resetId]);
  },

  updateUserPassword: async (connection, userId, passwordHash) => {
    await connection.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
  },

  markPasswordResetUsed: async (connection, resetId) => {
    await connection.query('UPDATE password_resets SET used = TRUE WHERE id = ?', [resetId]);
  },
};

module.exports = AuthQueries;
