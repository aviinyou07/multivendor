const { pool } = require('../../../config/db');

const WishlistQueries = {
  
  addToWishlist: async (userId, productId) => {
    const query = `
      INSERT IGNORE INTO wishlist (user_id, product_id)
      VALUES (?, ?)
    `;
    const [result] = await pool.query(query, [userId, productId]);
    return result.affectedRows > 0;
  },

  
  removeFromWishlist: async (userId, productId) => {
    const query = 'DELETE FROM wishlist WHERE user_id = ? AND product_id = ?';
    const [result] = await pool.query(query, [userId, productId]);
    return result.affectedRows > 0;
  },

  
  getWishlistByUserId: async (userId) => {
    const query = `
      SELECT w.id as wishlist_id, w.created_at as bookmarked_at, 
             p.id as product_id, p.name, p.slug, p.short_description, 
             p.base_price, p.sale_price, p.brand, p.status
      FROM wishlist w
      JOIN products p ON w.product_id = p.id
      WHERE w.user_id = ?
      ORDER BY w.created_at DESC
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows;
  },

  
  checkInWishlist: async (userId, productId) => {
    const [rows] = await pool.query('SELECT 1 FROM wishlist WHERE user_id = ? AND product_id = ?', [userId, productId]);
    return rows.length > 0;
  },

  getProductById: async (productId) => {
    const [rows] = await pool.query('SELECT name FROM products WHERE id = ?', [productId]);
    return rows[0] || null;
  },
};

module.exports = WishlistQueries;
