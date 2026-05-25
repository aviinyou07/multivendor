const { pool } = require('../../../config/db');

const FlashSalesQueries = {
  createFlashSale: async ({
    vendorId,
    productId,
    salePrice,
    maxQuantity = null,
    startsAt,
    endsAt,
    status,
  }) => {
    const [result] = await pool.query(
      `INSERT INTO flash_sales
         (vendor_id, product_id, sale_price, max_quantity, starts_at, ends_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [vendorId, productId, salePrice, maxQuantity, startsAt, endsAt, status]
    );
    return result.insertId;
  },

  listVendorFlashSales: async (vendorId) => {
    const [rows] = await pool.query(
      `SELECT fs.*, p.name AS product_name, p.sku
       FROM flash_sales fs
       JOIN products p ON fs.product_id = p.id
       WHERE fs.vendor_id = ?
       ORDER BY fs.created_at DESC`,
      [vendorId]
    );
    return rows;
  },

  findFlashSaleById: async (flashSaleId) => {
    const [rows] = await pool.query('SELECT * FROM flash_sales WHERE id = ?', [flashSaleId]);
    return rows[0] || null;
  },

  updateFlashSale: async (flashSaleId, fields) => {
    const allowed = ['sale_price', 'max_quantity', 'starts_at', 'ends_at', 'status'];
    const updates = {};
    for (const key of allowed) {
      if (fields[key] !== undefined) updates[key] = fields[key];
    }
    if (Object.keys(updates).length === 0) return true;

    const setClauses = Object.keys(updates).map((key) => `${key} = ?`).join(', ');
    const [result] = await pool.query(
      `UPDATE flash_sales SET ${setClauses} WHERE id = ?`,
      [...Object.values(updates), flashSaleId]
    );
    return result.affectedRows > 0;
  },

  cancelFlashSale: async (flashSaleId) => {
    const [result] = await pool.query(
      `UPDATE flash_sales
       SET status = 'cancelled', ends_at = LEAST(ends_at, NOW())
       WHERE id = ?`,
      [flashSaleId]
    );
    return result.affectedRows > 0;
  },

  getEligibleProductForFlashSale: async (productId, vendorId) => {
    const [rows] = await pool.query(
      `SELECT id, sale_price, status
       FROM products
       WHERE id = ? AND vendor_id = ? AND status IN ('active', 'approved')`,
      [productId, vendorId]
    );
    return rows[0] || null;
  },
};

module.exports = FlashSalesQueries;
