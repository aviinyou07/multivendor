const { pool } = require('../../../config/db');

const AdminQueries = {
  
  getAllVendors: async ({ status = null } = {}) => {
    let query = `
      SELECT v.*, u.name as owner_name, u.email as owner_email, u.phone as owner_phone,
             u.is_active as owner_active
      FROM vendors v
      JOIN users u ON v.user_id = u.id
    `;
    const params = [];
    if (status) {
      query += ' WHERE v.status = ?';
      params.push(status);
    }
    query += ' ORDER BY v.created_at DESC';
    const [rows] = await pool.query(query, params);
    return rows;
  },

  
  findVendorById: async (vendorId) => {
    const query = `
      SELECT v.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone
      FROM vendors v JOIN users u ON v.user_id = u.id
      WHERE v.id = ?
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows[0] || null;
  },

  
  updateVendorStatus: async (connection, vendorId, status) => {
    const query = 'UPDATE vendors SET status = ? WHERE id = ?';
    const [result] = await connection.query(query, [status, vendorId]);
    return result.affectedRows > 0;
  },

  
  verifyUserEmail: async (connection, userId, isVerified) => {
    const query = 'UPDATE users SET is_verified = ? WHERE id = ?';
    const [result] = await connection.query(query, [isVerified, userId]);
    return result.affectedRows > 0;
  },

  
  getAllOrders: async () => {
    const query = `
      SELECT o.*, u.name as customer_name, u.email as customer_email, a.full_name as shipping_name
      FROM orders o
      JOIN users u ON o.user_id = u.id
      LEFT JOIN addresses a ON o.address_id = a.id
      ORDER BY o.created_at DESC
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  getAllUsers: async () => {
    const query = `
      SELECT id, name, email, phone, role, is_verified, is_active, created_at 
      FROM users 
      ORDER BY created_at DESC
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  logAdminActivity: async (connection, { adminId, actionType, entityType, entityId, metadata = {} }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO admin_activity_logs (admin_id, action_type, entity_type, entity_id, metadata) 
      VALUES (?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [
      adminId,
      actionType,
      entityType,
      entityId,
      JSON.stringify(metadata), 
    ]);
    return result.insertId;
  },

  
  getAllProducts: async () => {
    const query = `
      SELECT p.*, v.business_name, c.name as category_name
      FROM products p
      JOIN vendors v ON p.vendor_id = v.id
      JOIN categories c ON p.category_id = c.id
      ORDER BY p.created_at DESC
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  updateProductStatus: async (connection, productId, status) => {
    const conn = connection || pool;
    const query = 'UPDATE products SET status = ? WHERE id = ?';
    const [result] = await conn.query(query, [status, productId]);
    return result.affectedRows > 0;
  },

  
  getAuditLogs: async () => {
    const query = `
      SELECT l.*, u.name as admin_name, u.email as admin_email
      FROM admin_activity_logs l
      JOIN users u ON l.admin_id = u.id
      ORDER BY l.created_at DESC
      LIMIT 100
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  getAllRefunds: async ({ status = null } = {}) => {
    let query = `
      SELECT 
        r.*,
        o.order_number,
        u.name  AS customer_name,
        u.email AS customer_email,
        p.razorpay_payment_id
      FROM refunds r
      JOIN orders   o ON r.order_id   = o.id
      JOIN users    u ON o.user_id    = u.id
      LEFT JOIN payments p ON r.payment_id = p.id
    `;
    const params = [];

    if (status) {
      query += ' WHERE r.status = ?';
      params.push(status);
    }

    query += ' ORDER BY r.created_at DESC';

    const [rows] = await pool.query(query, params);
    return rows;
  },

  
  getAllVendorPayouts: async () => {
    const query = `
      SELECT 
        vp.*,
        v.business_name,
        u.name  AS owner_name,
        u.email AS owner_email
      FROM vendor_payouts vp
      JOIN vendors v ON vp.vendor_id = v.id
      JOIN users   u ON v.user_id    = u.id
      ORDER BY vp.created_at DESC
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  getVendorSettlementReport: async (vendorId) => {
    
    const [summaryRows] = await pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN type = 'credit' AND status = 'pending'  THEN net_amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN type = 'debit'  AND status = 'pending'  THEN net_amount ELSE 0 END), 0)
          AS pending_balance,
        COALESCE(SUM(CASE WHEN type = 'credit' AND status = 'settled'  THEN net_amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN type = 'debit'  AND status = 'settled'  THEN net_amount ELSE 0 END), 0)
          AS settled_balance,
        COALESCE(SUM(CASE WHEN type = 'credit' THEN net_amount ELSE 0 END), 0)
          - COALESCE(SUM(CASE WHEN type = 'debit'  THEN net_amount ELSE 0 END), 0)
          AS total_net_earnings,
        COALESCE(SUM(commission_amount), 0) AS total_commission_deducted,
        COALESCE(SUM(gst_amount),        0) AS total_gst_deducted,
        COUNT(*) AS total_transactions
      FROM vendor_transactions
      WHERE vendor_id = ?
    `, [vendorId]);

    
    const [transactions] = await pool.query(`
      SELECT vt.*, o.order_number
      FROM vendor_transactions vt
      JOIN orders o ON vt.order_id = o.id
      WHERE vt.vendor_id = ?
      ORDER BY vt.created_at DESC
    `, [vendorId]);

    
    const [payouts] = await pool.query(`
      SELECT * FROM vendor_payouts
      WHERE vendor_id = ?
      ORDER BY created_at DESC
    `, [vendorId]);

    return {
      summary: summaryRows[0],
      transactions,
      payouts,
    };
  },

  
  getMasterDashboardStats: async () => {
    const [
      [gmvRow],
      [vendorRow],
      [userRow],
      [orderRow],
      [refundRow],
      [commissionRow],
      [todayRow],
    ] = await Promise.all([
      
      pool.query(`
        SELECT COALESCE(SUM(oi.price * oi.quantity), 0) AS gmv
        FROM order_items oi
        JOIN orders o ON oi.order_id = o.id
        WHERE o.order_status NOT IN ('cancelled')
      `),
      
      pool.query(`
        SELECT
          COUNT(*) AS total_vendors,
          SUM(CASE WHEN status = 'approved'     THEN 1 ELSE 0 END) AS active_vendors,
          SUM(CASE WHEN status = 'pending'      THEN 1 ELSE 0 END) AS pending_vendors,
          SUM(CASE WHEN status = 'under_review' THEN 1 ELSE 0 END) AS review_vendors,
          SUM(CASE WHEN status = 'suspended'    THEN 1 ELSE 0 END) AS suspended_vendors,
          SUM(CASE WHEN status = 'rejected'     THEN 1 ELSE 0 END) AS rejected_vendors,
          SUM(CASE WHEN status = 'blocked'      THEN 1 ELSE 0 END) AS blocked_vendors
        FROM vendors
      `),
      
      pool.query(`
        SELECT COUNT(*) AS total_users,
               SUM(CASE WHEN role = 'customer' THEN 1 ELSE 0 END) AS total_customers
        FROM users
      `),
      
      pool.query(`
        SELECT
          COUNT(*) AS total_orders,
          SUM(CASE WHEN order_status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
          SUM(CASE WHEN order_status = 'returned'  THEN 1 ELSE 0 END) AS returned_orders,
          SUM(CASE WHEN payment_status = 'refunded' THEN 1 ELSE 0 END) AS refunded_orders,
          COALESCE(AVG(total_amount), 0) AS avg_order_value
        FROM orders
        WHERE payment_status = 'paid'
      `),
      
      pool.query(`
        SELECT
          COUNT(*) AS total_refunds,
          COALESCE(SUM(CASE WHEN status = 'processed' THEN amount ELSE 0 END), 0) AS total_refunded_amount
        FROM refunds
      `),
      
      pool.query(`
        SELECT COALESCE(SUM(commission_amount), 0) AS total_commission_collected
        FROM vendor_transactions
        WHERE type = 'credit' AND status = 'settled'
      `),
      
      pool.query(`
        SELECT
          COUNT(*) AS orders_today,
          COALESCE(SUM(total_amount), 0) AS revenue_today
        FROM orders
        WHERE DATE(created_at) = CURDATE() AND payment_status = 'paid'
      `),
    ]);

    return {
      gmv: parseFloat(gmvRow[0]?.gmv || 0),
      vendors: vendorRow[0],
      users: userRow[0],
      orders: orderRow[0],
      refunds: refundRow[0],
      commissions: commissionRow[0],
      today: todayRow[0],
    };
  },

  
  logAdminActivity: async (connection, payload) => {
    const conn = connection || pool;
    const {
      adminId,
      action,
      actionType,
      targetType,
      entityType,
      targetId,
      entityId,
      description,
      metadata,
    } = payload;

    const normalizedActionType = actionType || action;
    const normalizedEntityType = entityType || targetType;
    const normalizedEntityId = entityId || targetId;
    const normalizedMetadata = metadata || (description ? { description } : {});

    await conn.query(
      `INSERT INTO admin_activity_logs (admin_id, action_type, entity_type, entity_id, metadata)
       VALUES (?, ?, ?, ?, ?)`,
      [
        adminId,
        normalizedActionType,
        normalizedEntityType,
        normalizedEntityId,
        JSON.stringify(normalizedMetadata),
      ]
    );
  },

  findProductById: async (productId) => {
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [productId]);
    return rows[0] || null;
  },

  findVendorUserId: async (connection, vendorId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT user_id FROM vendors WHERE id = ?', [vendorId]);
    return rows[0] || null;
  },

  findVendorUserIdAndBusinessName: async (connection, vendorId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT user_id, business_name FROM vendors WHERE id = ?', [vendorId]);
    return rows[0] || null;
  },

  insertPlatformCommission: async ({ orderId, orderItemId, vendorId, rate, commissionAmount, gstAmount }) => {
    await pool.query(
      'INSERT INTO platform_commissions (order_id, order_item_id, vendor_id, rate, commission_amount, gst_amount) VALUES (?, ?, ?, ?, ?, ?)',
      [orderId, orderItemId, vendorId, rate, commissionAmount, gstAmount]
    );
  },

  updateVendorStatusById: async (connection, vendorId, status, reason = null) => {
    const conn = connection || pool;
    await conn.query(
      "UPDATE vendors SET status = ?, suspended_reason = ? WHERE id = ?",
      [status, reason, vendorId]
    );
  },

  setVendorUnderReview: async (vendorId) => {
    await pool.query(
      "UPDATE vendors SET status = 'under_review' WHERE id = ?",
      [vendorId]
    );
  },

  getDetailedAnalyticsStats: async () => {
    const [gmvRows] = await pool.query(`
      SELECT COALESCE(SUM(total_amount), 0.00) as gmv,
             COALESCE(AVG(total_amount), 0.00) as aov,
             COUNT(*) as total_orders
      FROM orders 
      WHERE order_status != 'cancelled' AND payment_status = 'paid'
    `);
    
    const [repeatRows] = await pool.query(`
      SELECT COUNT(*) as repeat_count FROM (
        SELECT user_id, COUNT(*) as cnt FROM orders WHERE payment_status = 'paid' GROUP BY user_id HAVING cnt > 1
      ) as repeats
    `);
    
    const [totalCustRows] = await pool.query(`
      SELECT COUNT(DISTINCT user_id) as total_customers FROM orders WHERE payment_status = 'paid'
    `);
    
    const [topCategories] = await pool.query(`
      SELECT c.name, COALESCE(SUM(oi.price * oi.quantity), 0.00) as revenue
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN categories c ON p.category_id = c.id
      GROUP BY c.id
      ORDER BY revenue DESC
      LIMIT 5
    `);
    
    const [topProducts] = await pool.query(`
      SELECT p.name, COALESCE(SUM(oi.quantity), 0) as quantity, COALESCE(SUM(oi.price * oi.quantity), 0.00) as revenue
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      GROUP BY p.id
      ORDER BY quantity DESC
      LIMIT 5
    `);
    
    const [refundHeatmap] = await pool.query(`
      SELECT reason, COUNT(*) as count, COALESCE(SUM(amount), 0.00) as total_amount
      FROM refunds
      GROUP BY reason
      ORDER BY count DESC
    `);
    
    const [suspiciousRefunds] = await pool.query(`
      SELECT r.id, r.order_id, r.amount, r.reason, u.name as customer_name
      FROM refunds r
      JOIN orders o ON r.order_id = o.id
      JOIN users u ON o.user_id = u.id
      WHERE r.amount > 5000 AND r.status = 'requested'
    `);
    
    const [couponAbuse] = await pool.query(`
      SELECT u.id as user_id, u.name, u.email, COUNT(uca.id) as coupon_uses
      FROM user_coupon_usages uca
      JOIN users u ON uca.user_id = u.id
      GROUP BY u.id
      HAVING coupon_uses >= 5
    `);
    
    const [suspiciousLogins] = await pool.query(`
      SELECT us.user_id, u.name, COUNT(DISTINCT us.ip_address) as ip_count
      FROM user_sessions us
      JOIN users u ON us.user_id = u.id
      GROUP BY us.user_id
      HAVING ip_count >= 3
    `);
    
    return {
      gmv: parseFloat(gmvRows[0].gmv),
      aov: parseFloat(gmvRows[0].aov),
      totalOrders: gmvRows[0].total_orders,
      repeats: repeatRows[0]?.repeat_count || 0,
      totalCustomers: totalCustRows[0]?.total_customers || 1,
      topCategories,
      topProducts,
      refundHeatmap,
      suspiciousRefunds,
      couponAbuse,
      suspiciousLogins,
    };
  },

  findShipmentById: async (connection, shipmentId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM shipments WHERE id = ?', [shipmentId]);
    return rows[0] || null;
  },

  overrideShipmentStatus: async (connection, shipmentId, status) => {
    const conn = connection || pool;
    await conn.query(
      'UPDATE shipments SET status = ?, estimated_delivery_date = DATE_ADD(NOW(), INTERVAL 3 DAY) WHERE id = ?',
      [status, shipmentId]
    );
  },

  insertShipmentTrackingLog: async (connection, { shipmentId, status, remarks }) => {
    const conn = connection || pool;
    await conn.query(
      `INSERT INTO shipment_tracking_logs (shipment_id, status, remarks, location)
       VALUES (?, ?, ?, 'ADMIN_OVERRIDE_PORTAL')`,
      [shipmentId, status, remarks]
    );
  },

  findRefundById: async (connection, refundId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM refunds WHERE id = ?', [refundId]);
    return rows[0] || null;
  },

  forceOverrideRefund: async (connection, refundId, notes) => {
    const conn = connection || pool;
    await conn.query(
      "UPDATE refunds SET status = 'processed', processed_at = NOW(), admin_notes = ? WHERE id = ?",
      [notes, refundId]
    );
  },

  updateOrderPaymentStatus: async (connection, orderId, paymentStatus) => {
    const conn = connection || pool;
    await conn.query(
      "UPDATE orders SET payment_status = ? WHERE id = ?",
      [paymentStatus, orderId]
    );
  },
};

module.exports = AdminQueries;

