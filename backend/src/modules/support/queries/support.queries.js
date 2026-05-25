const { pool } = require('../../../config/db');

const SupportQueries = {
  createTicket: async ({ orderId = null, customerUserId, vendorId = null, subject, status = 'open' }) => {
    const [result] = await pool.query(
      `INSERT INTO support_tickets (order_id, customer_user_id, vendor_id, subject, status)
       VALUES (?, ?, ?, ?, ?)`,
      [orderId, customerUserId, vendorId, subject, status]
    );
    return result.insertId;
  },

  createMessage: async ({ ticketId, senderId, senderRole, message }) => {
    const [result] = await pool.query(
      `INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, message)
       VALUES (?, ?, ?, ?)`,
      [ticketId, senderId, senderRole, message]
    );
    return result.insertId;
  },

  findTicketById: async (ticketId) => {
    const [rows] = await pool.query(
      `SELECT st.*, u.name AS customer_name, u.email AS customer_email, v.business_name
       FROM support_tickets st
       JOIN users u ON st.customer_user_id = u.id
       LEFT JOIN vendors v ON st.vendor_id = v.id
       WHERE st.id = ?`,
      [ticketId]
    );
    return rows[0] || null;
  },

  listMessages: async (ticketId) => {
    const [rows] = await pool.query(
      `SELECT tm.*, u.name AS sender_name
       FROM ticket_messages tm
       LEFT JOIN users u ON tm.sender_id = u.id
       WHERE tm.ticket_id = ?
       ORDER BY tm.created_at ASC`,
      [ticketId]
    );
    return rows;
  },

  listCustomerTickets: async (userId) => {
    const [rows] = await pool.query(
      `SELECT * FROM support_tickets
       WHERE customer_user_id = ?
       ORDER BY created_at DESC`,
      [userId]
    );
    return rows;
  },

  listVendorTickets: async (vendorId) => {
    const [rows] = await pool.query(
      `SELECT * FROM support_tickets
       WHERE vendor_id = ?
       ORDER BY created_at DESC`,
      [vendorId]
    );
    return rows;
  },

  listAllTickets: async ({ status = null, vendorId = null } = {}) => {
    let query = `
      SELECT st.*, u.name AS customer_name, v.business_name
      FROM support_tickets st
      JOIN users u ON st.customer_user_id = u.id
      LEFT JOIN vendors v ON st.vendor_id = v.id
      WHERE 1 = 1
    `;
    const params = [];

    if (status) {
      query += ' AND st.status = ?';
      params.push(status);
    }
    if (vendorId) {
      query += ' AND st.vendor_id = ?';
      params.push(vendorId);
    }

    query += ' ORDER BY st.created_at DESC';
    const [rows] = await pool.query(query, params);
    return rows;
  },

  updateTicketStatus: async (ticketId, status) => {
    const [result] = await pool.query(
      'UPDATE support_tickets SET status = ? WHERE id = ?',
      [status, ticketId]
    );
    return result.affectedRows > 0;
  },

  deriveVendorIdFromOrder: async (orderId) => {
    const [rows] = await pool.query(
      'SELECT DISTINCT vendor_id FROM order_items WHERE order_id = ?',
      [orderId]
    );
    return rows.map((row) => row.vendor_id);
  },
};

module.exports = SupportQueries;
