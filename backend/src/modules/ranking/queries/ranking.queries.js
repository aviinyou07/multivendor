const { pool } = require('../../../config/db');


const RankingQueries = {
  
  initProductRankScore: async (productId) => {
    const [result] = await pool.query(
      `INSERT IGNORE INTO product_rank_scores (product_id) VALUES (?)`,
      [productId]
    );
    return result.insertId || null;
  },

  
  getProductRankScore: async (productId) => {
    const [rows] = await pool.query(
      'SELECT * FROM product_rank_scores WHERE product_id = ?',
      [productId]
    );
    return rows[0] || null;
  },

  
  getMaxProductConversions: async () => {
    const [rows] = await pool.query(
      'SELECT COALESCE(MAX(conversions), 0) AS max_conversions FROM product_rank_scores'
    );
    return rows[0]?.max_conversions || 0;
  },

  
  upsertRankScore: async ({
    productId,
    organicScore,
    subscriptionBoost,
    adBidScore,
    ctrScore,
    conversionScore,
    vendorRatingScore,
    deliveryScore,
    finalRankScore,
  }) => {
    const query = `
      INSERT INTO product_rank_scores
        (product_id, organic_score, subscription_boost, ad_bid_score, ctr_score,
         conversion_score, vendor_rating_score, delivery_score, final_rank_score, last_computed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
      ON DUPLICATE KEY UPDATE
        organic_score       = VALUES(organic_score),
        subscription_boost  = VALUES(subscription_boost),
        ad_bid_score        = VALUES(ad_bid_score),
        ctr_score           = VALUES(ctr_score),
        conversion_score    = VALUES(conversion_score),
        vendor_rating_score = VALUES(vendor_rating_score),
        delivery_score      = VALUES(delivery_score),
        final_rank_score    = VALUES(final_rank_score),
        last_computed_at    = NOW()
    `;
    await pool.query(query, [
      productId, organicScore, subscriptionBoost, adBidScore, ctrScore,
      conversionScore, vendorRatingScore, deliveryScore, finalRankScore,
    ]);
  },

  
  recordImpression: async (productId) => {
    await pool.query(
      'UPDATE product_rank_scores SET impressions = impressions + 1 WHERE product_id = ?',
      [productId]
    );
  },

  
  recordClick: async (productId) => {
    await pool.query(
      'UPDATE product_rank_scores SET clicks = clicks + 1 WHERE product_id = ?',
      [productId]
    );
  },

  
  recordConversion: async (productId) => {
    await pool.query(
      'UPDATE product_rank_scores SET conversions = conversions + 1 WHERE product_id = ?',
      [productId]
    );
  },

  
  getAllActiveProductsForRanking: async () => {
    const query = `
      SELECT
        p.id          AS product_id,
        p.vendor_id,
        p.category_id,
        p.is_featured,
        p.created_at  AS product_created_at,
        COALESCE(prs.impressions, 0)  AS impressions,
        COALESCE(prs.clicks, 0)       AS clicks,
        COALESCE(prs.conversions, 0)  AS conversions
      FROM products p
      LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
      WHERE p.status IN ('active', 'approved')
    `;
    const [rows] = await pool.query(query);
    return rows;
  },

  
  getProductForRanking: async (productId) => {
    const [rows] = await pool.query(
      `SELECT
         p.id AS product_id,
         p.vendor_id,
         p.category_id,
         p.is_featured,
         p.created_at AS product_created_at,
         COALESCE(prs.impressions, 0) AS impressions,
         COALESCE(prs.clicks, 0) AS clicks,
         COALESCE(prs.conversions, 0) AS conversions
       FROM products p
       LEFT JOIN product_rank_scores prs ON p.id = prs.product_id
       WHERE p.id = ? AND p.status IN ('active', 'approved')`,
      [productId]
    );
    return rows[0] || null;
  },

  
  getVendorPerformance: async (vendorId) => {
    const [rows] = await pool.query(
      'SELECT * FROM vendor_performance WHERE vendor_id = ?',
      [vendorId]
    );
    return rows[0] || null;
  },

  
  upsertVendorPerformance: async (vendorId) => {
    const query = `
      INSERT INTO vendor_performance
        (vendor_id, avg_rating, total_orders, cancelled_orders, returned_orders,
         cancellation_rate, return_rate, delivery_score)
      SELECT
        oi.vendor_id,
        COALESCE(AVG(r.rating), 0)                                            AS avg_rating,
        COUNT(DISTINCT o.id)                                                  AS total_orders,
        SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END)        AS cancelled_orders,
        SUM(CASE WHEN o.order_status = 'returned'  THEN 1 ELSE 0 END)        AS returned_orders,
        ROUND(
          100.0 * SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END)
          / NULLIF(COUNT(DISTINCT o.id), 0), 2
        )                                                                     AS cancellation_rate,
        ROUND(
          100.0 * SUM(CASE WHEN o.order_status = 'returned' THEN 1 ELSE 0 END)
          / NULLIF(COUNT(DISTINCT o.id), 0), 2
        )                                                                     AS return_rate,
        GREATEST(0,
          100
          - (5  * ROUND(100.0 * SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT o.id), 0), 2) / 100)
          - (10 * ROUND(100.0 * SUM(CASE WHEN o.order_status = 'returned'  THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT o.id), 0), 2) / 100)
        )                                                                     AS delivery_score
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      LEFT JOIN reviews r ON r.product_id = oi.product_id AND r.user_id = o.user_id
      WHERE oi.vendor_id = ?
      GROUP BY oi.vendor_id
      ON DUPLICATE KEY UPDATE
        avg_rating        = VALUES(avg_rating),
        total_orders      = VALUES(total_orders),
        cancelled_orders  = VALUES(cancelled_orders),
        returned_orders   = VALUES(returned_orders),
        cancellation_rate = VALUES(cancellation_rate),
        return_rate       = VALUES(return_rate),
        delivery_score    = VALUES(delivery_score),
        updated_at        = NOW()
    `;
    await pool.query(query, [vendorId]);
  },

  
  upsertAllVendorsPerformance: async () => {
    const query = `
      INSERT INTO vendor_performance
        (vendor_id, avg_rating, total_orders, cancelled_orders, returned_orders,
         cancellation_rate, return_rate, delivery_score)
      SELECT
        oi.vendor_id,
        COALESCE(AVG(r.rating), 0)                                            AS avg_rating,
        COUNT(DISTINCT o.id)                                                  AS total_orders,
        SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END)        AS cancelled_orders,
        SUM(CASE WHEN o.order_status = 'returned'  THEN 1 ELSE 0 END)        AS returned_orders,
        ROUND(
          100.0 * SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END)
          / NULLIF(COUNT(DISTINCT o.id), 0), 2
        )                                                                     AS cancellation_rate,
        ROUND(
          100.0 * SUM(CASE WHEN o.order_status = 'returned' THEN 1 ELSE 0 END)
          / NULLIF(COUNT(DISTINCT o.id), 0), 2
        )                                                                     AS return_rate,
        GREATEST(0,
          100
          - (5  * ROUND(100.0 * SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT o.id), 0), 2) / 100)
          - (10 * ROUND(100.0 * SUM(CASE WHEN o.order_status = 'returned'  THEN 1 ELSE 0 END) / NULLIF(COUNT(DISTINCT o.id), 0), 2) / 100)
        )                                                                     AS delivery_score
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      LEFT JOIN reviews r ON r.product_id = oi.product_id AND r.user_id = o.user_id
      GROUP BY oi.vendor_id
      ON DUPLICATE KEY UPDATE
        avg_rating        = VALUES(avg_rating),
        total_orders      = VALUES(total_orders),
        cancelled_orders  = VALUES(cancelled_orders),
        returned_orders   = VALUES(returned_orders),
        cancellation_rate = VALUES(cancellation_rate),
        return_rate       = VALUES(return_rate),
        delivery_score    = VALUES(delivery_score),
        updated_at        = NOW()
    `;
    await pool.query(query);
  },

  
  getAllVendorIds: async () => {
    const [rows] = await pool.query(
      "SELECT id FROM vendors WHERE status = 'approved'"
    );
    return rows.map((r) => r.id);
  },

  
  getTopRankedProducts: async (limit = 50) => {
    const query = `
      SELECT
        prs.*,
        p.name, p.slug, p.sku, p.status,
        v.business_name
      FROM product_rank_scores prs
      JOIN products p ON prs.product_id = p.id
      JOIN vendors  v ON p.vendor_id = v.id
      ORDER BY prs.final_rank_score DESC
      LIMIT ?
    `;
    const [rows] = await pool.query(query, [limit]);
    return rows;
  },
};

module.exports = RankingQueries;
