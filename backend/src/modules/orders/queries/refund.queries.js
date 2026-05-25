const { pool } = require('../../../config/db');

const RefundQueries = {
  
  createRefund: async (connection, { orderId, paymentId, amount, status = 'requested', reason, adminNotes = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO refunds (order_id, payment_id, amount, status, reason, admin_notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [orderId, paymentId, amount, status, reason, adminNotes]);
    return result.insertId;
  },

  
  insertRefundItem: async (connection, { refundId, orderItemId, quantity, amount }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO refund_items (refund_id, order_item_id, quantity, amount)
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [refundId, orderItemId, quantity, amount]);
    return result.insertId;
  },

  
  updateRefundStatus: async (connection, refundId, { status, refundReference = null, adminNotes = null }) => {
    const conn = connection || pool;
    const query = `
      UPDATE refunds 
      SET status = ?, refund_reference = COALESCE(?, refund_reference), admin_notes = COALESCE(?, admin_notes)
      WHERE id = ?
    `;
    const [result] = await conn.query(query, [status, refundReference, adminNotes, refundId]);
    return result.affectedRows > 0;
  },

  
  findRefundById: async (refundId) => {
    const query = 'SELECT * FROM refunds WHERE id = ?';
    const [rows] = await pool.query(query, [refundId]);
    return rows[0] || null;
  },

  
  getRefundItemsList: async (refundId) => {
    const query = `
      SELECT ri.*, oi.price, oi.product_id, oi.variant_id, oi.vendor_id, pv.variant_name 
      FROM refund_items ri
      JOIN order_items oi ON ri.order_item_id = oi.id
      JOIN product_variants pv ON oi.variant_id = pv.id
      WHERE ri.refund_id = ?
    `;
    const [rows] = await pool.query(query, [refundId]);
    return rows;
  },

  
  findRefundsByOrderId: async (orderId) => {
    const query = 'SELECT * FROM refunds WHERE order_id = ? ORDER BY created_at DESC';
    const [rows] = await pool.query(query, [orderId]);
    return rows;
  },

  
  getRefundedQuantityByOrderItemId: async (connection, orderItemId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      `SELECT COALESCE(SUM(ri.quantity), 0) AS refunded_quantity
       FROM refund_items ri
       JOIN refunds r ON r.id = ri.refund_id
       WHERE ri.order_item_id = ?
         AND r.status IN ('requested', 'approved', 'processed')`,
      [orderItemId]
    );
    return parseInt(rows[0]?.refunded_quantity || 0, 10);
  },

  
  findRefundByRazorpayId: async (razorpayRefundId) => {
    const query = 'SELECT * FROM refunds WHERE razorpay_refund_id = ? LIMIT 1';
    const [rows] = await pool.query(query, [razorpayRefundId]);
    return rows[0] || null;
  },

  
  updateRefundWithGatewayDetails: async (
    connection,
    refundId,
    { status, refundReference = null, razorpayRefundId = null, gatewayStatus = null, adminNotes = null }
  ) => {
    const conn = connection || pool;
    const query = `
      UPDATE refunds
      SET
        status            = ?,
        refund_reference  = COALESCE(?, refund_reference),
        razorpay_refund_id= COALESCE(?, razorpay_refund_id),
        gateway_status    = COALESCE(?, gateway_status),
        admin_notes       = COALESCE(?, admin_notes)
      WHERE id = ?
    `;
    const [result] = await conn.query(query, [
      status,
      refundReference,
      razorpayRefundId,
      gatewayStatus,
      adminNotes,
      refundId,
    ]);
    return result.affectedRows > 0;
  },

  findPaymentsByOrderId: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM payments WHERE order_id = ? AND payment_status = "paid"', [orderId]);
    return rows;
  },

  findPaymentById: async (connection, paymentId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM payments WHERE id = ?', [paymentId]);
    return rows[0] || null;
  },

  getTotalOrderItemsCount: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT COALESCE(SUM(quantity), 0) as count FROM order_items WHERE order_id = ?',
      [orderId]
    );
    return rows[0]?.count || 0;
  },

  findPaymentByRazorpayOrderId: async (connection, razorpayOrderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM payments WHERE razorpay_order_id = ?', [razorpayOrderId]);
    return rows[0] || null;
  },

  updatePaymentStatusAndGatewayId: async (connection, paymentId, status, gatewayId) => {
    const conn = connection || pool;
    await conn.query(
      'UPDATE payments SET payment_status = ?, razorpay_payment_id = ? WHERE id = ?',
      [status, gatewayId, paymentId]
    );
  },

  updateOrderStatusAndPaymentStatus: async (connection, orderId, orderStatus, paymentStatus) => {
    const conn = connection || pool;
    await conn.query(
      'UPDATE orders SET payment_status = ?, order_status = ? WHERE id = ?',
      [paymentStatus, orderStatus, orderId]
    );
  },

  updatePaymentStatus: async (connection, paymentId, status) => {
    const conn = connection || pool;
    await conn.query(
      'UPDATE payments SET payment_status = ? WHERE id = ?',
      [status, paymentId]
    );
  },
};

module.exports = RefundQueries;
