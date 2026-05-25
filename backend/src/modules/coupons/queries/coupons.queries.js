const { pool } = require('../../../config/db');

const CouponsQueries = {
  
  findCouponByCode: async (code) => {
    const query = 'SELECT * FROM coupons WHERE code = ?';
    const [rows] = await pool.query(query, [code.toUpperCase()]);
    return rows[0] || null;
  },

  
  createCoupon: async (connection, { code, discount_type, discount_value, min_order_amount = 0, max_discount_amount = null, expires_at = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount_amount, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [
      code.toUpperCase(),
      discount_type,
      discount_value,
      min_order_amount,
      max_discount_amount,
      expires_at,
    ]);
    return result.insertId;
  },

  
  getAllCoupons: async () => {
    const query = 'SELECT * FROM coupons ORDER BY created_at DESC';
    const [rows] = await pool.query(query);
    return rows;
  },

  
  updateCouponStatus: async (connection, couponId, isActive) => {
    const conn = connection || pool;
    const query = 'UPDATE coupons SET is_active = ? WHERE id = ?';
    const [result] = await conn.query(query, [isActive, couponId]);
    return result.affectedRows > 0;
  },

  findUserCouponUsage: async (userId, couponId) => {
    const [rows] = await pool.query(
      'SELECT usage_count FROM user_coupon_usages WHERE user_id = ? AND coupon_id = ?',
      [userId, couponId]
    );
    return rows;
  },
};

module.exports = CouponsQueries;
