const { pool } = require('../../../config/db');

const AdsQueries = {
  
  MAX_BID_FOR_NORMALIZATION: 500,

  findActiveProductForAd: async (productId, vendorId) => {
    const [rows] = await pool.query(
      'SELECT id, name FROM products WHERE id = ? AND vendor_id = ? AND status IN ("active", "approved")',
      [productId, vendorId]
    );
    return rows[0] || null;
  },

  
  createCampaign: async ({
    vendorId, productId, campaignName, adType, dailyBudget,
    totalBudget, bidAmount, keywords, categoryIds,
  }) => {
    const [result] = await pool.query(
      `INSERT INTO ad_campaigns
         (vendor_id, product_id, campaign_name, ad_type, daily_budget, total_budget,
          bid_amount, keywords, category_ids, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft')`,
      [
        vendorId, productId, campaignName, adType, dailyBudget, totalBudget, bidAmount,
        keywords ? JSON.stringify(keywords) : null,
        categoryIds ? JSON.stringify(categoryIds) : null,
      ]
    );
    return result.insertId;
  },

  
  getVendorCampaigns: async (vendorId) => {
    const query = `
      SELECT
        ac.*,
        p.name AS product_name, p.slug AS product_slug, p.sku AS product_sku,
        CASE WHEN ac.impressions > 0 THEN ROUND(100.0 * ac.clicks / ac.impressions, 2) ELSE 0 END AS ctr,
        CASE WHEN ac.clicks > 0 THEN ROUND(100.0 * ac.conversions / ac.clicks, 2) ELSE 0 END AS cvr,
        CASE WHEN ac.total_spend > 0 THEN ROUND(ac.conversions / (ac.total_spend / 1000), 2) ELSE 0 END AS roas
      FROM ad_campaigns ac
      JOIN products p ON ac.product_id = p.id
      WHERE ac.vendor_id = ?
      ORDER BY ac.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  getCampaignById: async (campaignId) => {
    const [rows] = await pool.query('SELECT * FROM ad_campaigns WHERE id = ?', [campaignId]);
    return rows[0] || null;
  },

  
  getActiveCampaignByProductId: async (productId) => {
    const [rows] = await pool.query(
      `SELECT *
       FROM ad_campaigns
       WHERE product_id = ? AND status = 'active' AND (total_budget - total_spend) > 0
       ORDER BY bid_amount DESC, created_at ASC
       LIMIT 1`,
      [productId]
    );
    return rows[0] || null;
  },

  
  updateCampaign: async (campaignId, fields) => {
    const allowed = ['campaign_name', 'daily_budget', 'total_budget', 'bid_amount', 'keywords', 'category_ids', 'ad_type'];
    const updates = {};
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        updates[key] = (key === 'keywords' || key === 'category_ids')
          ? JSON.stringify(fields[key])
          : fields[key];
      }
    }
    if (Object.keys(updates).length === 0) return true;
    const setClauses = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
    const [result] = await pool.query(
      `UPDATE ad_campaigns SET ${setClauses} WHERE id = ?`,
      [...Object.values(updates), campaignId]
    );
    return result.affectedRows > 0;
  },

  
  updateCampaignStatus: async (campaignId, status, extra = {}) => {
    let query = 'UPDATE ad_campaigns SET status = ?';
    const params = [status];
    if (status === 'active' && !extra.keepStarted) {
      query += ', started_at = COALESCE(started_at, NOW())';
    }
    if (status === 'ended' || status === 'exhausted') {
      query += ', ended_at = NOW()';
    }
    if (extra.rejectionReason) {
      query += ', rejection_reason = ?';
      params.push(extra.rejectionReason);
    }
    query += ' WHERE id = ?';
    params.push(campaignId);
    const [result] = await pool.query(query, params);
    return result.affectedRows > 0;
  },

  
  getMaxActiveBidForProduct: async (productId) => {
    const [rows] = await pool.query(
      `SELECT MAX(bid_amount) AS max_bid
       FROM ad_campaigns
       WHERE product_id = ? AND status = 'active'
         AND (total_budget - total_spend) > 0`,
      [productId]
    );
    return parseFloat(rows[0]?.max_bid || 0);
  },

  
  recordAdEvent: async (campaignId, vendorId, eventType) => {
    
    const [rows] = await pool.query(
      'SELECT * FROM ad_campaigns WHERE id = ? AND status = "active"',
      [campaignId]
    );
    const campaign = rows[0];
    if (!campaign) return false;

    
    const costPerEvent = eventType === 'click' ? parseFloat(campaign.bid_amount) : 0;

    if (eventType === 'click' && parseFloat(campaign.today_spend) + costPerEvent > parseFloat(campaign.daily_budget)) {
      
      await pool.query(
        "UPDATE ad_campaigns SET status = 'paused' WHERE id = ?",
        [campaignId]
      );
      return false;
    }

    
    const counterField = `${eventType}s`; 
    await pool.query(
      `UPDATE ad_campaigns SET
         ${counterField} = ${counterField} + 1,
         total_spend  = total_spend + ?,
         today_spend  = today_spend + ?,
         status = CASE
           WHEN total_spend + ? >= total_budget THEN 'exhausted'
           ELSE status
         END
       WHERE id = ?`,
      [costPerEvent, costPerEvent, costPerEvent, campaignId]
    );

    
    await pool.query(
      'INSERT INTO ad_spend_log (campaign_id, vendor_id, event_type, amount) VALUES (?, ?, ?, ?)',
      [campaignId, vendorId, eventType, costPerEvent]
    );

    return true;
  },

  
  getCampaignAnalytics: async (campaignId) => {
    const [[campaign]] = await pool.query('SELECT * FROM ad_campaigns WHERE id = ?', [campaignId]);
    if (!campaign) return null;

    const [dailyStats] = await pool.query(
      `SELECT
         DATE(created_at) AS date,
         SUM(CASE WHEN event_type = 'impression' THEN 1 ELSE 0 END) AS impressions,
         SUM(CASE WHEN event_type = 'click'      THEN 1 ELSE 0 END) AS clicks,
         SUM(CASE WHEN event_type = 'conversion' THEN 1 ELSE 0 END) AS conversions,
         SUM(amount) AS spend
       FROM ad_spend_log
       WHERE campaign_id = ?
       GROUP BY DATE(created_at)
       ORDER BY date DESC
       LIMIT 30`,
      [campaignId]
    );

    const ctr  = campaign.impressions > 0 ? (campaign.clicks / campaign.impressions * 100).toFixed(2) : 0;
    const cvr  = campaign.clicks > 0      ? (campaign.conversions / campaign.clicks * 100).toFixed(2) : 0;
    const roas = campaign.total_spend > 0 ? (campaign.conversions / (campaign.total_spend / 1000)).toFixed(2) : 0;
    const remainingBudget = parseFloat(campaign.total_budget) - parseFloat(campaign.total_spend);

    return {
      campaign: {
        ...campaign,
        ctr: parseFloat(ctr),
        cvr: parseFloat(cvr),
        roas: parseFloat(roas),
        remaining_budget: Math.max(0, remainingBudget),
      },
      dailyStats,
    };
  },

  
  getAllCampaigns: async ({ status = null, vendorId = null } = {}) => {
    let query = `
      SELECT ac.*, p.name AS product_name, v.business_name,
             CASE WHEN ac.impressions > 0 THEN ROUND(100.0 * ac.clicks / ac.impressions, 2) ELSE 0 END AS ctr
      FROM ad_campaigns ac
      JOIN products p ON ac.product_id = p.id
      JOIN vendors v ON ac.vendor_id = v.id
      WHERE 1=1
    `;
    const params = [];
    if (status) { query += ' AND ac.status = ?'; params.push(status); }
    if (vendorId) { query += ' AND ac.vendor_id = ?'; params.push(vendorId); }
    query += ' ORDER BY ac.created_at DESC';
    const [rows] = await pool.query(query, params);
    return rows;
  },

  
  resetDailySpend: async () => {
    
    const [result] = await pool.query(
      `UPDATE ad_campaigns SET today_spend = 0.00,
         status = CASE WHEN status = 'paused' AND ended_at IS NULL THEN 'active' ELSE status END
       WHERE status IN ('active', 'paused')`
    );
    return result.affectedRows;
  },
};

module.exports = AdsQueries;
