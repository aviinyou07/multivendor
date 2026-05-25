const { pool } = require('../../../config/db');

const ReviewsQueries = {
  
  hasPurchasedProduct: async (userId, productId) => {
    const query = `
      SELECT 1 FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      WHERE o.user_id = ? AND oi.product_id = ? AND o.order_status = 'delivered'
      LIMIT 1
    `;
    const [rows] = await pool.query(query, [userId, productId]);
    return rows.length > 0;
  },

  
  createReview: async (connection, { userId, productId, rating, comment = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO reviews (user_id, product_id, rating, comment)
      VALUES (?, ?, ?, ?)
    `;
    const [result] = await conn.query(query, [userId, productId, rating, comment]);
    return result.insertId;
  },

  
  getProductReviews: async (productId) => {
    const query = `
      SELECT r.*, u.name as reviewer_name
      FROM reviews r
      JOIN users u ON r.user_id = u.id
      WHERE r.product_id = ?
      ORDER BY r.created_at DESC
    `;
    const [rows] = await pool.query(query, [productId]);
    return rows;
  },

  
  getProductRatingStats: async (productId) => {
    const query = `
      SELECT COUNT(*) as total_reviews, COALESCE(AVG(rating), 0.0) as average_rating
      FROM reviews
      WHERE product_id = ?
    `;
    const [rows] = await pool.query(query, [productId]);
    return rows[0];
  },

  getProductById: async (productId) => {
    const [rows] = await pool.query('SELECT name FROM products WHERE id = ?', [productId]);
    return rows[0] || null;
  },

  checkUserReviewExists: async (userId, productId) => {
    const [rows] = await pool.query('SELECT id FROM reviews WHERE user_id = ? AND product_id = ?', [userId, productId]);
    return rows.length > 0;
  },

  getReviewById: async (reviewId) => {
    const [rows] = await pool.query('SELECT * FROM reviews WHERE id = ?', [reviewId]);
    return rows[0] || null;
  },

  updateReview: async (reviewId, rating, comment) => {
    const [result] = await pool.query(
      'UPDATE reviews SET rating = ?, comment = ? WHERE id = ?',
      [rating, comment, reviewId]
    );
    return result.affectedRows > 0;
  },

  deleteReview: async (reviewId) => {
    const [result] = await pool.query('DELETE FROM reviews WHERE id = ?', [reviewId]);
    return result.affectedRows > 0;
  },

  moderateReview: async (reviewId, comment) => {
    const [result] = await pool.query(
      'UPDATE reviews SET comment = ? WHERE id = ?',
      [comment, reviewId]
    );
    return result.affectedRows > 0;
  },
};

module.exports = ReviewsQueries;
