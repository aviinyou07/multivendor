const { pool } = require('../../../config/db');

const NotificationsQueries = {
  
  createNotification: async (connection, { userId, title, message }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO notifications (user_id, title, message)
      VALUES (?, ?, ?)
    `;
    const [result] = await conn.query(query, [userId, title, message]);
    return result.insertId;
  },

  
  getNotificationsByUserId: async (userId) => {
    const query = `
      SELECT * FROM notifications 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  },

  
  findNotificationById: async (notificationId) => {
    const query = 'SELECT * FROM notifications WHERE id = ?';
    const [rows] = await pool.query(query, [notificationId]);
    return rows[0] || null;
  },

  
  markAsRead: async (connection, notificationId) => {
    const conn = connection || pool;
    const query = 'UPDATE notifications SET is_read = TRUE WHERE id = ?';
    const [result] = await conn.query(query, [notificationId]);
    return result.affectedRows > 0;
  },
};

module.exports = NotificationsQueries;
