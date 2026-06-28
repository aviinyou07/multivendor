const { pool } = require('../../../config/db');

const UsersQueries = {
  
  findUserById: async (userId) => {
    const query = 'SELECT id, name, email, phone, role, is_verified, is_active, created_at FROM users WHERE id = ?';
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  },

  
  updateUserProfile: async (connection, userId, { name, email, phone }) => {
    const conn = connection || pool;
    const query = 'UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?';
    const [result] = await conn.query(query, [name, email, phone, userId]);
    return result.affectedRows > 0;
  },

  
  updateUserPassword: async (connection, userId, passwordHash) => {
    const conn = connection || pool;
    const query = 'UPDATE users SET password_hash = ? WHERE id = ?';
    const [result] = await conn.query(query, [passwordHash, userId]);
    return result.affectedRows > 0;
  },

  
  checkEmailExists: async (email, excludeUserId) => {
    const query = 'SELECT 1 FROM users WHERE email = ? AND id != ?';
    const [rows] = await pool.query(query, [email, excludeUserId]);
    return rows.length > 0;
  },

  
  checkPhoneExists: async (phone, excludeUserId) => {
    const query = 'SELECT 1 FROM users WHERE phone = ? AND id != ?';
    const [rows] = await pool.query(query, [phone, excludeUserId]);
    return rows.length > 0;
  },

  getPasswordHashByUserId: async (userId) => {
    const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [userId]);
    return rows[0] || null;
  },
};


  deleteUserById: async (userId) => {
    const [rows] = await pool.query('DELETE FROM users WHERE id = ?', [userId]);
    return rows.affectedRows > 0;
  }
  
module.exports = UsersQueries;
