const { pool } = require('../../../config/db');

const BannersQueries = {
  
  findBannerById: async (bannerId) => {
    const query = 'SELECT * FROM banners WHERE id = ?';
    const [rows] = await pool.query(query, [bannerId]);
    return rows[0] || null;
  },

  
  getActiveBanners: async () => {
    const query = 'SELECT * FROM banners WHERE is_active = TRUE ORDER BY id DESC';
    const [rows] = await pool.query(query);
    return rows;
  },

  
  getAllBanners: async () => {
    const query = 'SELECT * FROM banners ORDER BY id DESC';
    const [rows] = await pool.query(query);
    return rows;
  },

  
  createBanner: async (connection, { title, image_url, redirect_url = null }) => {
    const conn = connection || pool;
    const query = `
      INSERT INTO banners (title, image_url, redirect_url)
      VALUES (?, ?, ?)
    `;
    const [result] = await conn.query(query, [title, image_url, redirect_url]);
    return result.insertId;
  },

  
  toggleBannerStatus: async (connection, bannerId, isActive) => {
    const conn = connection || pool;
    const query = 'UPDATE banners SET is_active = ? WHERE id = ?';
    const [result] = await conn.query(query, [isActive, bannerId]);
    return result.affectedRows > 0;
  },
};

module.exports = BannersQueries;
