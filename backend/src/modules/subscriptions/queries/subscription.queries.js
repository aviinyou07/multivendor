const { pool } = require('../../../config/db');

const SubscriptionQueries = {
  
  getAllPlans: async () => {
    const [rows] = await pool.query(
      'SELECT * FROM subscription_plans ORDER BY price_monthly ASC, id ASC'
    );
    return rows;
  },

  
  getActivePlans: async () => {
    const [rows] = await pool.query(
      'SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY price_monthly ASC'
    );
    return rows;
  },

  
  getPlanById: async (planId) => {
    const [rows] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    return rows[0] || null;
  },

  
  getPlanByName: async (name) => {
    const [rows] = await pool.query('SELECT * FROM subscription_plans WHERE name = ?', [name]);
    return rows[0] || null;
  },

  
  getVendorEffectivePlan: async (vendorId) => {
    const activeSubscription = await SubscriptionQueries.getActiveVendorSubscription(vendorId);
    if (activeSubscription) {
      return {
        subscription: activeSubscription,
        plan: {
          id: activeSubscription.plan_id,
          name: activeSubscription.plan_name,
          display_name: activeSubscription.display_name,
          price_monthly: activeSubscription.price_monthly,
          max_products: activeSubscription.max_products,
          visibility_weight: activeSubscription.visibility_weight,
          analytics_access: activeSubscription.analytics_access,
          homepage_boost: activeSubscription.homepage_boost,
          priority_support: activeSubscription.priority_support,
          faster_payouts: activeSubscription.faster_payouts,
          features: activeSubscription.features,
        },
      };
    }

    return {
      subscription: null,
      plan: await SubscriptionQueries.getPlanByName('free'),
    };
  },

  
  getActiveVendorSubscription: async (vendorId) => {
    const query = `
      SELECT vs.*, sp.name AS plan_name, sp.display_name, sp.price_monthly,
             sp.max_products, sp.visibility_weight, sp.analytics_access,
             sp.homepage_boost, sp.priority_support, sp.faster_payouts, sp.features
      FROM vendor_subscriptions vs
      JOIN subscription_plans sp ON vs.plan_id = sp.id
      WHERE vs.vendor_id = ? AND vs.status = 'active' AND vs.expires_at > NOW()
      ORDER BY vs.created_at DESC
      LIMIT 1
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows[0] || null;
  },

  
  getVendorSubscriptionHistory: async (vendorId) => {
    const query = `
      SELECT vs.*, sp.name AS plan_name, sp.display_name, sp.price_monthly
      FROM vendor_subscriptions vs
      JOIN subscription_plans sp ON vs.plan_id = sp.id
      WHERE vs.vendor_id = ?
      ORDER BY vs.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  subscribeVendor: async (connection, { vendorId, planId, expiresAt, assignedByAdmin = false }) => {
    const conn = connection || pool;

    
    await conn.query(
      "UPDATE vendor_subscriptions SET status = 'cancelled' WHERE vendor_id = ? AND status = 'active'",
      [vendorId]
    );

    const [result] = await conn.query(
      `INSERT INTO vendor_subscriptions (vendor_id, plan_id, status, started_at, expires_at, assigned_by_admin)
       VALUES (?, ?, 'active', NOW(), ?, ?)`,
      [vendorId, planId, expiresAt, assignedByAdmin]
    );
    return result.insertId;
  },

  
  cancelVendorSubscription: async (vendorId) => {
    const [result] = await pool.query(
      "UPDATE vendor_subscriptions SET status = 'cancelled' WHERE vendor_id = ? AND status = 'active'",
      [vendorId]
    );
    return result.affectedRows > 0;
  },

  
  getAllVendorSubscriptions: async ({ status = null } = {}) => {
    let query = `
      SELECT vs.*, sp.name AS plan_name, sp.display_name, sp.price_monthly,
             v.business_name, u.name AS owner_name, u.email AS owner_email
      FROM vendor_subscriptions vs
      JOIN subscription_plans sp ON vs.plan_id = sp.id
      JOIN vendors v ON vs.vendor_id = v.id
      JOIN users u ON v.user_id = u.id
    `;
    const params = [];
    if (status) {
      query += ' WHERE vs.status = ?';
      params.push(status);
    }
    query += ' ORDER BY vs.created_at DESC';
    const [rows] = await pool.query(query, params);
    return rows;
  },

  
  upsertPlan: async (planData) => {
    const {
      name,
      displayName,
      priceMonthly,
      maxProducts,
      visibilityWeight,
      analyticsAccess,
      homepageBoost,
      prioritySupport,
      fasterPayouts,
      features,
      isActive,
    } = planData;

    const query = `
      INSERT INTO subscription_plans
        (name, display_name, price_monthly, max_products, visibility_weight,
         analytics_access, homepage_boost, priority_support, faster_payouts, features, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        display_name      = VALUES(display_name),
        price_monthly     = VALUES(price_monthly),
        max_products      = VALUES(max_products),
        visibility_weight = VALUES(visibility_weight),
        analytics_access  = VALUES(analytics_access),
        homepage_boost    = VALUES(homepage_boost),
        priority_support  = VALUES(priority_support),
        faster_payouts    = VALUES(faster_payouts),
        features          = VALUES(features),
        is_active         = VALUES(is_active)
    `;
    const [result] = await pool.query(query, [
      name, displayName, priceMonthly, maxProducts, visibilityWeight,
      analyticsAccess, homepageBoost, prioritySupport, fasterPayouts,
      features ? JSON.stringify(features) : null,
      isActive,
    ]);
    return result.insertId || result.affectedRows;
  },

  
  expireStaleSubscriptions: async () => {
    const [result] = await pool.query(
      "UPDATE vendor_subscriptions SET status = 'expired' WHERE status = 'active' AND expires_at <= NOW()"
    );
    return result.affectedRows;
  },
};

module.exports = SubscriptionQueries;
