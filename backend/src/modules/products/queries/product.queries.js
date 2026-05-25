const { pool } = require('../../../config/db');

const ProductQueries = {
  
  buildFilterQuery: (filters) => {
    let sql = ' WHERE (p.status = "active" OR p.status = "approved")';
    const params = [];

    if (filters.category) {
      
      sql += ` AND (p.category_id IN (
        SELECT id FROM categories WHERE slug = ? OR parent_id = (SELECT id FROM categories WHERE slug = ? LIMIT 1)
      ))`;
      params.push(filters.category, filters.category);
    }

    if (filters.brand) {
      sql += ' AND p.brand = ?';
      params.push(filters.brand);
    }

    if (filters.search) {
      
      sql += ` AND (
        p.name LIKE ? OR p.brand LIKE ? OR p.sku LIKE ? OR p.short_description LIKE ?
        OR SOUNDEX(p.name) = SOUNDEX(?) OR SOUNDEX(p.brand) = SOUNDEX(?)
      )`;
      const searchParam = `%${filters.search}%`;
      params.push(searchParam, searchParam, searchParam, searchParam, filters.search, filters.search);
    }

    if (filters.minPrice !== undefined) {
      sql += ' AND COALESCE(p.sale_price, p.base_price) >= ?';
      params.push(filters.minPrice);
    }

    if (filters.maxPrice !== undefined) {
      sql += ' AND COALESCE(p.sale_price, p.base_price) <= ?';
      params.push(filters.maxPrice);
    }

    if (filters.inStock === 'true' || filters.inStock === true) {
      sql += ' AND p.id IN (SELECT DISTINCT product_id FROM product_variants WHERE stock > 0)';
    }

    if (filters.minRating) {
      sql += ' AND p.id IN (SELECT product_id FROM reviews GROUP BY product_id HAVING AVG(rating) >= ?)';
      params.push(parseFloat(filters.minRating));
    }

    return { sql, params };
  },

  
  countProducts: async (filters) => {
    const { sql, params } = ProductQueries.buildFilterQuery(filters);
    const query = `
      SELECT COUNT(*) as count 
      FROM products p
      ${sql}
    `;
    const [rows] = await pool.query(query, params);
    return rows[0].count;
  },

  
  searchProducts: async (filters, limit, offset) => {
    const { sql, params } = ProductQueries.buildFilterQuery(filters);

    
    let orderSql = ' ORDER BY COALESCE(prs.final_rank_score, 0) DESC, p.created_at DESC';
    if (filters.sortBy === 'price_asc') {
      orderSql = ' ORDER BY COALESCE(fs.sale_price, p.sale_price, p.base_price) ASC';
    } else if (filters.sortBy === 'price_desc') {
      orderSql = ' ORDER BY COALESCE(fs.sale_price, p.sale_price, p.base_price) DESC';
    } else if (filters.sortBy === 'newest') {
      orderSql = ' ORDER BY p.created_at DESC';
    }

    const query = `
      SELECT p.*, c.name as category_name, v.business_name,
             fs.sale_price AS flash_sale_price,
             fs.starts_at AS flash_sale_starts_at,
             fs.ends_at AS flash_sale_ends_at,
             COALESCE(fs.sale_price, p.sale_price, p.base_price) AS effective_sale_price,
             COALESCE(prs.final_rank_score, 0) as rank_score,
             COALESCE(prs.impressions, 0)      as impressions
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN vendors v ON p.vendor_id = v.id
      LEFT JOIN flash_sales fs ON fs.id = (
        SELECT fs2.id
        FROM flash_sales fs2
        WHERE fs2.product_id = p.id
          AND fs2.status = 'active'
          AND fs2.starts_at <= NOW()
          AND fs2.ends_at >= NOW()
        ORDER BY fs2.sale_price ASC, fs2.created_at DESC
        LIMIT 1
      )
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      ${sql}
      ${orderSql}
      LIMIT ? OFFSET ?
    `;

    params.push(limit, offset);
    const [rows] = await pool.query(query, params);
    return rows;
  },

  
  findProductBySlug: async (slug) => {
    const query = `
      SELECT p.*, c.name as category_name, v.business_name, v.user_id as vendor_user_id,
             fs.sale_price AS flash_sale_price,
             fs.starts_at AS flash_sale_starts_at,
             fs.ends_at AS flash_sale_ends_at,
             COALESCE(fs.sale_price, p.sale_price, p.base_price) AS effective_sale_price
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN vendors v ON p.vendor_id = v.id
      LEFT JOIN flash_sales fs ON fs.id = (
        SELECT fs2.id
        FROM flash_sales fs2
        WHERE fs2.product_id = p.id
          AND fs2.status = 'active'
          AND fs2.starts_at <= NOW()
          AND fs2.ends_at >= NOW()
        ORDER BY fs2.sale_price ASC, fs2.created_at DESC
        LIMIT 1
      )
      WHERE p.slug = ? AND (p.status = 'active' OR p.status = 'approved')
    `;
    const [rows] = await pool.query(query, [slug]);
    return rows[0] || null;
  },

  
  findProductVariants: async (productId) => {
    const query = 'SELECT * FROM product_variants WHERE product_id = ?';
    const [rows] = await pool.query(query, [productId]);
    return rows;
  },

  
  findVariantAttributes: async (variantId) => {
    const query = 'SELECT * FROM variant_attributes WHERE variant_id = ?';
    const [rows] = await pool.query(query, [variantId]);
    return rows;
  },

  
  findProductImages: async (productId) => {
    const query = 'SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC';
    const [rows] = await pool.query(query, [productId]);
    return rows;
  },

  
  findVendorByUserId: async (userId) => {
    const query = 'SELECT * FROM vendors WHERE user_id = ?';
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  },

  
  verifyProductOwnership: async (productId, vendorUserId) => {
    const query = `
      SELECT 1 
      FROM products p
      JOIN vendors v ON p.vendor_id = v.id
      WHERE p.id = ? AND v.user_id = ?
    `;
    const [rows] = await pool.query(query, [productId, vendorUserId]);
    return rows.length > 0;
  },

  
  insertProduct: async (connection, {
    vendorId, categoryId, name, slug, shortDescription, description, brand, sku,
    basePrice, salePrice, status, barcode = null, tags = null, specifications = null,
    metaTitle = null, metaDescription = null, lowStockThreshold = 5,
  }) => {
    const [result] = await connection.query(
      `INSERT INTO products
         (vendor_id, category_id, name, slug, short_description, description, brand, sku,
          base_price, sale_price, status, barcode, tags, specifications,
          meta_title, meta_description, low_stock_threshold)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [vendorId, categoryId, name, slug, shortDescription, description, brand, sku,
       basePrice, salePrice, status,
       barcode,
       tags ? JSON.stringify(tags) : null,
       specifications ? JSON.stringify(specifications) : null,
       metaTitle, metaDescription, lowStockThreshold]
    );
    return result.insertId;
  },

  
  insertVariant: async (connection, { productId, variantName, sku, price, salePrice, stock, weight = null, imageUrl = null }) => {
    const [result] = await connection.query(
      `INSERT INTO product_variants (product_id, variant_name, sku, price, sale_price, stock, weight, image_url) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [productId, variantName, sku, price, salePrice, stock, weight, imageUrl]
    );
    return result.insertId;
  },

  
  insertAttribute: async (connection, { variantId, attributeName, attributeValue }) => {
    const [result] = await connection.query(
      `INSERT INTO variant_attributes (variant_id, attribute_name, attribute_value) 
       VALUES (?, ?, ?)`,
      [variantId, attributeName, attributeValue]
    );
    return result.insertId;
  },

  
  insertImage: async (connection, { productId, imageUrl, sortOrder }) => {
    const [result] = await connection.query(
      'INSERT INTO product_images (product_id, image_url, sort_order) VALUES (?, ?, ?)',
      [productId, imageUrl, sortOrder]
    );
    return result.insertId;
  },

  
  findProductBySku: async (sku) => {
    const [rows] = await pool.query('SELECT id FROM products WHERE sku = ?', [sku]);
    return rows[0] || null;
  },

  
  findVariantBySku: async (sku) => {
    const [rows] = await pool.query('SELECT id FROM product_variants WHERE sku = ?', [sku]);
    return rows[0] || null;
  },

  
  updateProductStatus: async (connection, productId, status) => {
    const conn = connection || pool;
    const [result] = await conn.query(
      'UPDATE products SET status = ? WHERE id = ?',
      [status, productId]
    );
    return result.affectedRows > 0;
  },

  
  findVendorProducts: async (vendorId) => {
    const query = `
      SELECT p.*, c.name as category_name 
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      WHERE p.vendor_id = ? AND p.status != 'inactive'
      ORDER BY p.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  countVendorActiveProducts: async (vendorId) => {
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS count FROM products WHERE vendor_id = ? AND status != "inactive"',
      [vendorId]
    );
    return rows[0]?.count || 0;
  },

  
  updateProductBase: async (connection, productId, fields) => {
    const keys = Object.keys(fields);
    if (keys.length === 0) return true;

    const setClauses = keys.map((key) => `${key} = ?`).join(', ');
    const params = [...Object.values(fields), productId];

    const [result] = await connection.query(
      `UPDATE products SET ${setClauses} WHERE id = ?`,
      params
    );
    return result.affectedRows > 0;
  },

  
  getRelatedProducts: async (productId, categoryId, limit = 4) => {
    const query = `
      SELECT p.*, COALESCE(prs.final_rank_score, 0) as rank_score
      FROM products p
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      WHERE p.category_id = ? AND p.id != ? AND (p.status = 'active' OR p.status = 'approved')
      ORDER BY rank_score DESC, p.created_at DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [categoryId, productId, limit]);
    return rows;
  },

  
  getFrequentlyBoughtTogether: async (productId, limit = 3) => {
    const query = `
      SELECT p.*, COUNT(oi2.product_id) as correlation_weight,
             COALESCE(prs.final_rank_score, 0) as rank_score
      FROM order_items oi1
      JOIN order_items oi2 ON oi1.order_id = oi2.order_id AND oi1.product_id != oi2.product_id
      JOIN products p ON oi2.product_id = p.id
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      WHERE oi1.product_id = ? AND (p.status = 'active' OR p.status = 'approved')
      GROUP BY p.id, prs.final_rank_score
      ORDER BY correlation_weight DESC, rank_score DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [productId, limit]);
    return rows;
  },

  
  getTrendingProducts: async (limit = 10) => {
    const query = `
      SELECT p.*, COALESCE(SUM(oi.quantity), 0) as velocity,
             COALESCE(prs.final_rank_score, 0) as rank_score
      FROM products p
      LEFT JOIN order_items oi ON p.id = oi.product_id
      LEFT JOIN orders o ON oi.order_id = o.id AND o.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      WHERE (p.status = 'active' OR p.status = 'approved')
      GROUP BY p.id, prs.final_rank_score
      ORDER BY velocity DESC, rank_score DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [limit]);
    return rows;
  },

  
  saveRecentlyViewed: async (userId, productId) => {
    const query = `
      INSERT INTO recently_viewed_products (user_id, product_id, viewed_at)
      VALUES (?, ?, NOW())
      ON DUPLICATE KEY UPDATE viewed_at = NOW()
    `;
    await pool.query(query, [userId, productId]);
  },

  
  getRecentlyViewed: async (userId, limit = 8) => {
    const query = `
      SELECT p.*, rvp.viewed_at 
      FROM recently_viewed_products rvp
      JOIN products p ON rvp.product_id = p.id
      WHERE rvp.user_id = ? AND (p.status = 'active' OR p.status = 'approved')
      ORDER BY rvp.viewed_at DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [userId, limit]);
    return rows;
  },

  
  computeProductBadges: async (product) => {
    const badges = [];

    
    const [ads] = await pool.query(
      'SELECT id FROM ad_campaigns WHERE product_id = ? AND status = "active" LIMIT 1',
      [product.id]
    );
    if (ads.length > 0) badges.push('sponsored');

    
    const [variants] = await pool.query(
      'SELECT stock FROM product_variants WHERE product_id = ?',
      [product.id]
    );
    const totalStock = variants.reduce((sum, v) => sum + (v.stock || 0), 0);
    const lowStockThreshold = product.low_stock_threshold || 5;
    if (totalStock > 0 && totalStock <= lowStockThreshold) {
      badges.push('low stock');
    }

    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    if (new Date(product.created_at) >= thirtyDaysAgo) {
      badges.push('new arrival');
    }

    
    const [sales] = await pool.query(
      'SELECT COALESCE(SUM(quantity), 0) as qty FROM order_items WHERE product_id = ?',
      [product.id]
    );
    if (sales[0] && sales[0].qty >= 50) {
      badges.push('bestseller');
    }

    
    const [velocity] = await pool.query(
      `SELECT COUNT(*) as cnt 
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE oi.product_id = ? AND o.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`,
      [product.id]
    );
    if (velocity[0] && velocity[0].cnt >= 5 && !badges.includes('bestseller')) {
      badges.push('trending');
    }

    return badges;
  },

  
  getAutocompleteSuggestions: async (queryText, limit = 5) => {
    const query = `
      SELECT DISTINCT p.name, 'product' as type 
      FROM products p 
      WHERE p.name LIKE ? AND (p.status = 'active' OR p.status = 'approved')
      UNION
      SELECT DISTINCT c.name, 'category' as type 
      FROM categories c 
      WHERE c.name LIKE ?
      LIMIT ?
    `;
    const searchParam = `%${queryText}%`;
    const [rows] = await pool.query(query, [searchParam, searchParam, limit]);
    return rows;
  },

  getPersonalizedRecommendations: async (userId, limit = 6) => {
    const query = `
      SELECT DISTINCT p.*, COALESCE(prs.final_rank_score, 0) as rank_score
      FROM products p
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      WHERE p.category_id IN (
        SELECT category_id FROM products WHERE id IN (
          SELECT product_id FROM order_items oi JOIN orders o ON oi.order_id = o.id WHERE o.user_id = ?
          UNION
          SELECT product_id FROM wishlist WHERE user_id = ?
        )
      ) AND (p.status = 'active' OR p.status = 'approved')
      ORDER BY rank_score DESC, p.created_at DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [userId, userId, limit]);
    return rows;
  },

  getProductsByIds: async (ids) => {
    const [rows] = await pool.query('SELECT * FROM products WHERE id IN (?)', [ids]);
    return rows;
  },

  findProductIdBySlug: async (slug) => {
    const [rows] = await pool.query(
      'SELECT id FROM products WHERE slug = ? AND (status = "active" OR status = "approved")',
      [slug]
    );
    return rows[0] || null;
  },

  findVariantByIdAndProductId: async (variantId, productId) => {
    const [rows] = await pool.query(
      'SELECT * FROM product_variants WHERE id = ? AND product_id = ?',
      [variantId, productId]
    );
    return rows[0] || null;
  },

  findAttributesByVariantId: async (variantId) => {
    const [rows] = await pool.query(
      'SELECT attribute_name, attribute_value FROM variant_attributes WHERE variant_id = ?',
      [variantId]
    );
    return rows;
  },

  logSearchQuery: async (normalizedQuery) => {
    await pool.query(
      `INSERT INTO search_query_analytics (query_text, hits, last_searched_at)
       VALUES (?, 1, NOW())
       ON DUPLICATE KEY UPDATE hits = hits + 1, last_searched_at = NOW()`,
      [normalizedQuery]
    );
  },
};

module.exports = ProductQueries;
