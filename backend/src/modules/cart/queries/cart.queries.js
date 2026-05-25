const { pool } = require('../../../config/db');

const CartQueries = {
  
  findOrCreateCart: async (userId) => {
    
    const [rows] = await pool.query('SELECT id FROM carts WHERE user_id = ?', [userId]);
    if (rows.length > 0) {
      return rows[0].id;
    }

    
    const [result] = await pool.query('INSERT INTO carts (user_id) VALUES (?)', [userId]);
    return result.insertId;
  },

  
  getCartItems: async (cartId) => {
    const query = `
      SELECT 
        ci.id as cart_item_id,
        ci.quantity,
        pv.id as variant_id,
        pv.variant_name,
        pv.sku as variant_sku,
        pv.price as base_price,
        pv.sale_price,
        pv.stock,
        pv.weight,
        pv.image_url as variant_image,
        p.id as product_id,
        p.name as product_name,
        p.slug as product_slug,
        v.id as vendor_id,
        v.business_name
      FROM cart_items ci
      JOIN product_variants pv ON ci.product_variant_id = pv.id
      JOIN products p ON pv.product_id = p.id
      LEFT JOIN vendors v ON p.vendor_id = v.id
      WHERE ci.cart_id = ?
    `;
    const [rows] = await pool.query(query, [cartId]);
    return rows;
  },

  
  checkVariantStock: async (variantId) => {
    const query = 'SELECT stock, variant_name FROM product_variants WHERE id = ?';
    const [rows] = await pool.query(query, [variantId]);
    return rows[0] || null;
  },

  
  findCartItem: async (cartId, variantId) => {
    const query = 'SELECT * FROM cart_items WHERE cart_id = ? AND product_variant_id = ?';
    const [rows] = await pool.query(query, [cartId, variantId]);
    return rows[0] || null;
  },

  findCartItemById: async (itemId) => {
    const query = 'SELECT * FROM cart_items WHERE id = ?';
    const [rows] = await pool.query(query, [itemId]);
    return rows[0] || null;
  },

  
  insertCartItem: async (cartId, variantId, quantity) => {
    const query = 'INSERT INTO cart_items (cart_id, product_variant_id, quantity) VALUES (?, ?, ?)';
    const [result] = await pool.query(query, [cartId, variantId, quantity]);
    return result.insertId;
  },

  
  updateCartItemQuantity: async (itemId, quantity) => {
    const query = 'UPDATE cart_items SET quantity = ? WHERE id = ?';
    const [result] = await pool.query(query, [quantity, itemId]);
    return result.affectedRows > 0;
  },

  
  deleteCartItem: async (itemId) => {
    const query = 'DELETE FROM cart_items WHERE id = ?';
    const [result] = await pool.query(query, [itemId]);
    return result.affectedRows > 0;
  },

  
  verifyCartItemOwnership: async (itemId, cartId) => {
    const query = 'SELECT 1 FROM cart_items WHERE id = ? AND cart_id = ?';
    const [rows] = await pool.query(query, [itemId, cartId]);
    return rows.length > 0;
  },

  
  clearCart: async (cartId) => {
    const query = 'DELETE FROM cart_items WHERE cart_id = ?';
    const [result] = await pool.query(query, [cartId]);
    return result.affectedRows >= 0;
  },
};

module.exports = CartQueries;
