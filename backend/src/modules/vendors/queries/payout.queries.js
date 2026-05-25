const { pool } = require('../../../config/db');

const PayoutQueries = {
  
  createCommissionRate: async ({ categoryId, commissionPercentage }) => {
    const query = `
      INSERT INTO commissions (category_id, commission_percentage)
      VALUES (?, ?)
      ON DUPLICATE KEY UPDATE commission_percentage = VALUES(commission_percentage)
    `;
    const [result] = await pool.query(query, [categoryId, commissionPercentage]);
    return result.affectedRows > 0;
  },

  
  getCommissionRateByCategory: async (categoryId) => {
    const query = 'SELECT commission_percentage FROM commissions WHERE category_id = ?';
    const [rows] = await pool.query(query, [categoryId]);
    return rows[0] ? parseFloat(rows[0].commission_percentage) : 10.00;
  },

  
  insertVendorTransaction: async (connection, { vendorId, orderId, type, amount, commissionAmount, gstAmount, netAmount, status = 'pending' }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO vendor_transactions (vendor_id, order_id, type, amount, commission_amount, gst_amount, net_amount, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [vendorId, orderId, type, amount, commissionAmount, gstAmount, netAmount, status]);
    return result.insertId;
  },

  
  insertVendorPayout: async (connection, { vendorId, amount, payoutStatus = 'pending', referenceNumber = null, payoutDate = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO vendor_payouts (vendor_id, amount, payout_status, reference_number, payout_date)
      VALUES (?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [vendorId, amount, payoutStatus, referenceNumber, payoutDate]);
    return result.insertId;
  },

  
  getVendorLedger: async (vendorId) => {
    const query = `
      SELECT vt.*, o.order_number 
      FROM vendor_transactions vt
      JOIN orders o ON vt.order_id = o.id
      WHERE vt.vendor_id = ? 
      ORDER BY vt.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  getVendorEarningsSummary: async (vendorId) => {
    const query = `
      SELECT 
        COALESCE(SUM(CASE WHEN type = 'credit' AND status = 'pending' THEN net_amount ELSE 0.00 END), 0.00) - 
        COALESCE(SUM(CASE WHEN type = 'debit' AND status = 'pending' THEN net_amount ELSE 0.00 END), 0.00) as pending_balance,
        
        COALESCE(SUM(CASE WHEN type = 'credit' AND status = 'settled' THEN net_amount ELSE 0.00 END), 0.00) -
        COALESCE(SUM(CASE WHEN type = 'debit' AND status = 'settled' THEN net_amount ELSE 0.00 END), 0.00) as settled_balance,
        
        COALESCE(SUM(CASE WHEN type = 'credit' THEN net_amount ELSE 0.00 END), 0.00) -
        COALESCE(SUM(CASE WHEN type = 'debit' THEN net_amount ELSE 0.00 END), 0.00) as total_earnings
      FROM vendor_transactions
      WHERE vendor_id = ?
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows[0];
  },

  
  getPendingVendorTransactions: async (connection, vendorId) => {
    const conn = connection || pool;
    const query = `
      SELECT vt.*, o.order_number 
      FROM vendor_transactions vt
      JOIN orders o ON vt.order_id = o.id
      WHERE vt.vendor_id = ? AND vt.status = 'pending' AND vt.type = 'credit'
      FOR UPDATE
    `;
    const [rows] = await conn.query(query, [vendorId]);
    return rows;
  },

  
  settleVendorTransactions: async (connection, vendorId, transactionIds) => {
    const conn = connection || pool;
    if (!transactionIds || transactionIds.length === 0) return 0;
    const query = `
      UPDATE vendor_transactions 
      SET status = 'settled' 
      WHERE vendor_id = ? AND id IN (?)
    `;
    const [result] = await conn.query(query, [vendorId, transactionIds]);
    return result.affectedRows;
  },

  
  getVendorPayoutsList: async (vendorId) => {
    const query = 'SELECT * FROM vendor_payouts WHERE vendor_id = ? ORDER BY created_at DESC';
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  logVendorEarningsForOrder: async (connection, orderId) => {
    const conn = connection || pool;
    
    
    const [existing] = await conn.query(
      'SELECT id FROM vendor_transactions WHERE order_id = ? AND type = "credit" LIMIT 1',
      [orderId]
    );
    if (existing.length > 0) {
      return; 
    }

    
    const [items] = await conn.query(`
      SELECT oi.*, p.category_id 
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `, [orderId]);

    
    for (const item of items) {
      
      const [commRows] = await conn.query(
        'SELECT commission_percentage FROM commissions WHERE category_id = ?',
        [item.category_id]
      );
      const commissionPercentage = commRows[0] ? parseFloat(commRows[0].commission_percentage) : 10.00;

      const totalAmount = Number(item.price) * item.quantity;
      const commissionAmount = totalAmount * (commissionPercentage / 100);
      const gstAmount = commissionAmount * 0.18; 
      const netAmount = totalAmount - (commissionAmount + gstAmount);

      await conn.query(`
        INSERT INTO vendor_transactions (vendor_id, order_id, type, amount, commission_amount, gst_amount, net_amount, status)
        VALUES (?, ?, "credit", ?, ?, ?, ?, "pending")
      `, [item.vendor_id, orderId, totalAmount, commissionAmount, gstAmount, netAmount]);
    }
  },
};

module.exports = PayoutQueries;
