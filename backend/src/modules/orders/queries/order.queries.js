const { pool } = require('../../../config/db');

const OrderQueries = {
  
  insertAddress: async ({ userId, fullName, phone, addressLine1, addressLine2 = null, landmark = null, city, state, pincode, country = 'India' }) => {
    
    const [existing] = await pool.query('SELECT id FROM addresses WHERE user_id = ? LIMIT 1', [userId]);
    const isDefault = existing.length === 0;

    const [result] = await pool.query(
      `INSERT INTO addresses (user_id, full_name, phone, address_line1, address_line2, landmark, city, state, pincode, country, is_default) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, fullName, phone, addressLine1, addressLine2, landmark, city, state, pincode, country, isDefault]
    );
    return result.insertId;
  },

  
  findAddressById: async (addressId) => {
    const [rows] = await pool.query('SELECT * FROM addresses WHERE id = ?', [addressId]);
    return rows[0] || null;
  },

  
  verifyAddressOwnership: async (addressId, userId) => {
    const [rows] = await pool.query('SELECT 1 FROM addresses WHERE id = ? AND user_id = ?', [addressId, userId]);
    return rows.length > 0;
  },

  
  getCustomerAddresses: async (userId) => {
    const [rows] = await pool.query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [userId]);
    return rows;
  },

  
  lockProductVariantStock: async (connection, variantId) => {
    const query = `
      SELECT id, product_id, variant_name, price, sale_price, stock 
      FROM product_variants 
      WHERE id = ? 
      FOR UPDATE
    `;
    const [rows] = await connection.query(query, [variantId]);
    return rows[0] || null;
  },

  
  deductVariantStock: async (connection, variantId, quantity) => {
    const query = 'UPDATE product_variants SET stock = stock - ? WHERE id = ?';
    const [result] = await connection.query(query, [quantity, variantId]);
    return result.affectedRows > 0;
  },

  
  insertOrder: async (connection, { orderNumber, userId, addressId, subtotal, deliveryFee, discount, totalAmount, paymentStatus, orderStatus }) => {
    const query = `
      INSERT INTO orders (order_number, user_id, address_id, subtotal, delivery_fee, discount, total_amount, payment_status, order_status) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
      orderNumber,
      userId,
      addressId,
      subtotal,
      deliveryFee,
      discount,
      totalAmount,
      paymentStatus,
      orderStatus,
    ];
    const [result] = await connection.query(query, params);
    return result.insertId;
  },

  
  insertOrderItem: async (connection, { orderId, productId, variantId, vendorId, quantity, price }) => {
    const query = `
      INSERT INTO order_items (order_id, product_id, variant_id, vendor_id, quantity, price) 
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await connection.query(query, [orderId, productId, variantId, vendorId, quantity, price]);
    return result.insertId;
  },

  
  insertPaymentRecord: async (connection, { orderId, razorpayOrderId = null, razorpayPaymentId = null, razorpaySignature = null, amount, paymentMethod, paymentStatus }) => {
    const query = `
      INSERT INTO payments (order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature, amount, payment_method, payment_status) 
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const [result] = await connection.query(query, [
      orderId,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      amount,
      paymentMethod,
      paymentStatus,
    ]);
    return result.insertId;
  },

  
  getCustomerOrders: async (userId) => {
    const query = `
      SELECT o.*, a.full_name as shipping_name, a.city, a.state 
      FROM orders o
      LEFT JOIN addresses a ON o.address_id = a.id
      WHERE o.user_id = ? 
      ORDER BY o.created_at DESC
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  },

  
  findOrderById: async (orderId) => {
    const query = `
      SELECT o.*, a.full_name as shipping_name, a.phone as shipping_phone, 
             a.address_line1, a.address_line2, a.landmark, a.city, a.state, a.pincode, a.country
      FROM orders o
      LEFT JOIN addresses a ON o.address_id = a.id
      WHERE o.id = ?
    `;
    const [rows] = await pool.query(query, [orderId]);
    return rows[0] || null;
  },

  
  verifyOrderOwnership: async (orderId, userId) => {
    const [rows] = await pool.query('SELECT 1 FROM orders WHERE id = ? AND user_id = ?', [orderId, userId]);
    return rows.length > 0;
  },

  
  getOrderItemsList: async (orderId) => {
    const query = `
      SELECT 
        oi.*, 
        pv.variant_name, 
        pv.sku as variant_sku, 
        pv.image_url as variant_image, 
        p.name as product_name, 
        p.slug as product_slug 
      FROM order_items oi
      JOIN product_variants pv ON oi.variant_id = pv.id
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ?
    `;
    const [rows] = await pool.query(query, [orderId]);
    return rows;
  },

  
  findPaymentByRazorpayOrderId: async (razorpayOrderId) => {
    const query = 'SELECT * FROM payments WHERE razorpay_order_id = ?';
    const [rows] = await pool.query(query, [razorpayOrderId]);
    return rows[0] || null;
  },

  
  updatePaymentStatus: async (connection, paymentId, { razorpayPaymentId, razorpaySignature, status }) => {
    const conn = connection || pool;
    const query = `
      UPDATE payments 
      SET razorpay_payment_id = ?, razorpay_signature = ?, payment_status = ? 
      WHERE id = ?
    `;
    const [result] = await conn.query(query, [razorpayPaymentId, razorpaySignature, status, paymentId]);
    return result.affectedRows > 0;
  },

  
  updateOrderStatus: async (connection, orderId, { orderStatus, paymentStatus }) => {
    const conn = connection || pool;
    const query = 'UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ?';
    const [result] = await conn.query(query, [orderStatus, paymentStatus, orderId]);
    return result.affectedRows > 0;
  },

  findCouponByCodeForUpdate: async (connection, code) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM coupons WHERE code = ? FOR UPDATE', [code]);
    return rows[0] || null;
  },

  countCouponUsagesByUser: async (connection, couponId, userId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT COUNT(*) as count FROM user_coupon_usages WHERE coupon_id = ? AND user_id = ?',
      [couponId, userId]
    );
    return rows[0]?.count || 0;
  },

  insertCouponUsage: async (connection, orderId, userId, couponId, discountAmount) => {
    const conn = connection || pool;
    await conn.query(
      'INSERT INTO user_coupon_usages (order_id, user_id, coupon_id, discount_amount) VALUES (?, ?, ?, ?)',
      [orderId, userId, couponId, discountAmount]
    );
  },

  incrementCouponUsageCount: async (connection, couponId) => {
    const conn = connection || pool;
    await conn.query('UPDATE coupons SET usage_count = usage_count + 1 WHERE id = ?', [couponId]);
  },

  deleteCartItems: async (connection, cartId) => {
    const conn = connection || pool;
    await conn.query('DELETE FROM cart_items WHERE cart_id = ?', [cartId]);
  },

  findUserEmailAndName: async (userId) => {
    const [rows] = await pool.query('SELECT email, name FROM users WHERE id = ?', [userId]);
    return rows[0] || null;
  },

  findOrderByIdForUpdate: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    return rows[0] || null;
  },

  revertProductVariantStock: async (connection, variantId, quantity) => {
    const conn = connection || pool;
    await conn.query('UPDATE product_variants SET stock = stock + ? WHERE id = ?', [quantity, variantId]);
  },

  findOrderCancellationsCount: async (userId) => {
    const [rows] = await pool.query(
      "SELECT COUNT(*) as count FROM orders WHERE user_id = ? AND order_status = 'cancelled'",
      [userId]
    );
    return rows[0]?.count || 0;
  },

  listAllOrders: async ({ status = null, limit = 50, offset = 0 } = {}) => {
    let sql = `
      SELECT o.*, u.name as customer_name, u.email as customer_email 
      FROM orders o
      JOIN users u ON o.user_id = u.id
    `;
    const params = [];
    if (status) {
      sql += ' WHERE o.order_status = ?';
      params.push(status);
    }
    sql += ' ORDER BY o.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const [rows] = await pool.query(sql, params);
    return rows;
  },

  listAllOrdersCount: async ({ status = null } = {}) => {
    let sql = 'SELECT COUNT(*) as count FROM orders o';
    const params = [];
    if (status) {
      sql += ' WHERE o.order_status = ?';
      params.push(status);
    }
    const [rows] = await pool.query(sql, params);
    return rows[0]?.count || 0;
  },

  findRefundsByOrderId: async (connection, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      `SELECT r.*, p.payment_method 
       FROM refunds r
       LEFT JOIN payments p ON r.payment_id = p.id
       WHERE r.order_id = ?`,
      [orderId]
    );
    return rows;
  },

  findUserCouponUsageForUpdate: async (connection, couponId, userId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT usage_count FROM user_coupon_usages WHERE user_id = ? AND coupon_id = ? FOR UPDATE',
      [userId, couponId]
    );
    return rows;
  },

  insertUserCouponUsage: async (connection, userId, couponId) => {
    const conn = connection || pool;
    await conn.query(
      'INSERT INTO user_coupon_usages (user_id, coupon_id, usage_count) VALUES (?, ?, 1)',
      [userId, couponId]
    );
  },

  updatePaymentStatusForOrder: async (connection, orderId, paymentStatus) => {
    const conn = connection || pool;
    await conn.query(
      'UPDATE payments SET payment_status = ? WHERE order_id = ?',
      [paymentStatus, orderId]
    );
  },

  updateShipmentStatusForOrder: async (connection, orderId, status) => {
    const conn = connection || pool;
    await conn.query(
      "UPDATE shipments SET status = ? WHERE order_id = ?",
      [status, orderId]
    );
  },

  findOrderByIdAndUserId: async (orderId, userId) => {
    const [rows] = await pool.query(
      'SELECT * FROM orders WHERE id = ? AND user_id = ?',
      [orderId, userId]
    );
    return rows;
  },

  findOrderBillingDetails: async (orderId) => {
    const [rows] = await pool.query(
      `SELECT o.*, u.name as customer_name, u.email as customer_email,
              addr.address_line1, addr.address_line2, addr.city, addr.state, addr.pincode, addr.phone as customer_phone
       FROM orders o
       JOIN users u ON o.user_id = u.id
       LEFT JOIN addresses addr ON o.address_id = addr.id
       WHERE o.id = ?`,
      [orderId]
    );
    return rows;
  },

  findOrderInvoiceItems: async (orderId) => {
    const [rows] = await pool.query(
      `SELECT oi.*, p.name as product_name, p.brand,
              v.business_name as vendor_name, v.gst_number as vendor_gst, v.pan_number as vendor_pan,
              v.pickup_address as vendor_address
       FROM order_items oi
       JOIN products p ON oi.product_id = p.id
       JOIN vendors v ON p.vendor_id = v.id
       WHERE oi.order_id = ?`,
      [orderId]
    );
    return rows;
  },

  findRefundByIdAndOrderId: async (connection, refundId, orderId) => {
    const conn = connection || pool;
    const [rows] = await conn.query(
      'SELECT * FROM refunds WHERE id = ? AND order_id = ? AND status = "requested"',
      [refundId, orderId]
    );
    return rows;
  },

  approveRefundWithNotes: async (connection, refundId, notes) => {
    const conn = connection || pool;
    await conn.query(
      "UPDATE refunds SET status = 'approved', admin_notes = ? WHERE id = ?",
      [notes, refundId]
    );
  },
};

module.exports = OrderQueries;
