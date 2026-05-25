const { pool } = require('../../../config/db');

const VendorQueries = {
  
  findVendorByUserId: async (userId) => {
    const query = 'SELECT * FROM vendors WHERE user_id = ?';
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  },

  
  getVendorDashboardStats: async (vendorId) => {
    
    const earningsQuery = `
      SELECT COALESCE(SUM(oi.price * oi.quantity), 0.00) as earnings
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE oi.vendor_id = ? AND o.order_status != 'cancelled'
    `;
    const [earningsRows] = await pool.query(earningsQuery, [vendorId]);
    const earnings = earningsRows[0].earnings;

    
    const productsQuery = 'SELECT COUNT(*) as count FROM products WHERE vendor_id = ? AND status != "inactive"';
    const [productsRows] = await pool.query(productsQuery, [vendorId]);
    const productsCount = productsRows[0].count;

    
    const ordersQuery = 'SELECT COUNT(DISTINCT order_id) as count FROM order_items WHERE vendor_id = ?';
    const [ordersRows] = await pool.query(ordersQuery, [vendorId]);
    const ordersCount = ordersRows[0].count;

    return {
      earnings: parseFloat(Number(earnings).toFixed(2)),
      productsCount,
      ordersCount,
    };
  },

  
  getVendorChartData: async (vendorId) => {
    const query = `
      SELECT 
        DATE_FORMAT(o.created_at, '%Y-%m-%d') as date,
        COALESCE(SUM(oi.price * oi.quantity), 0.00) as revenue
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE oi.vendor_id = ? AND o.order_status != 'cancelled'
      GROUP BY DATE_FORMAT(o.created_at, '%Y-%m-%d')
      ORDER BY DATE_FORMAT(o.created_at, '%Y-%m-%d') ASC
      LIMIT 30
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  getVendorOrders: async (vendorId) => {
    const query = `
      SELECT DISTINCT 
        o.id,
        o.order_number,
        o.delivery_fee,
        o.discount,
        o.payment_status,
        o.order_status,
        o.created_at,
        a.full_name as shipping_name,
        a.city,
        a.state
      FROM orders o
      JOIN order_items oi ON o.id = oi.order_id
      LEFT JOIN addresses a ON o.address_id = a.id
      WHERE oi.vendor_id = ?
      ORDER BY o.created_at DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },

  
  verifyOrderOwnershipForVendor: async (orderId, vendorId) => {
    const query = 'SELECT 1 FROM order_items WHERE order_id = ? AND vendor_id = ? LIMIT 1';
    const [rows] = await pool.query(query, [orderId, vendorId]);
    return rows.length > 0;
  },

  
  getVendorOrderItems: async (orderId, vendorId) => {
    const query = `
      SELECT 
        oi.id as order_item_id,
        oi.quantity,
        oi.price,
        pv.variant_name,
        pv.sku as variant_sku,
        pv.image_url as variant_image,
        p.id as product_id,
        p.name as product_name,
        p.slug as product_slug
      FROM order_items oi
      JOIN product_variants pv ON oi.variant_id = pv.id
      JOIN products p ON oi.product_id = p.id
      WHERE oi.order_id = ? AND oi.vendor_id = ?
    `;
    const [rows] = await pool.query(query, [orderId, vendorId]);
    return rows;
  },

  
  updateVendorOrderStatus: async (orderId, status) => {
    const query = 'UPDATE orders SET order_status = ? WHERE id = ?';
    const [result] = await pool.query(query, [status, orderId]);
    return result.affectedRows > 0;
  },

  
  getFullVendorProfile: async (userId) => {
    const query = `
      SELECT
        v.*,
        u.name  AS owner_name,
        u.email AS owner_email,
        u.phone AS owner_phone
      FROM vendors v
      JOIN users u ON v.user_id = u.id
      WHERE v.user_id = ?
    `;
    const [rows] = await pool.query(query, [userId]);
    return rows[0] || null;
  },

  
  updateVendorProfile: async (vendorId, fields) => {
    const allowed = [
      'business_name', 'description', 'store_logo', 'store_banner',
      'bank_account_number', 'bank_ifsc', 'bank_name', 'bank_holder_name',
      'pickup_address', 'warehouse_address', 'documents',
    ];

    const updates = {};
    for (const key of allowed) {
      if (fields[key] !== undefined) {
        updates[key] = key === 'documents' ? JSON.stringify(fields[key]) : fields[key];
      }
    }

    if (Object.keys(updates).length === 0) return true;

    const setClauses = Object.keys(updates).map((k) => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), vendorId];

    const [result] = await pool.query(
      `UPDATE vendors SET ${setClauses} WHERE id = ?`,
      values
    );
    return result.affectedRows > 0;
  },

  
  getVendorLoginHistory: async (userId) => {
    const [rows] = await pool.query(
      `SELECT id, ip_address, user_agent, status, created_at
       FROM login_history
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    );
    return rows;
  },

  
  getActiveSessions: async (userId) => {
    const [rows] = await pool.query(
      `SELECT id, ip_address, user_agent, created_at, expires_at
       FROM user_sessions
       WHERE user_id = ? AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [userId]
    );
    return rows;
  },

  
  revokeSession: async (sessionId, userId) => {
    const [result] = await pool.query(
      'DELETE FROM user_sessions WHERE id = ? AND user_id = ?',
      [sessionId, userId]
    );
    return result.affectedRows > 0;
  },

  
  findVendorById: async (vendorId) => {
    const [rows] = await pool.query(
      `SELECT v.*, u.name AS owner_name, u.email AS owner_email
       FROM vendors v JOIN users u ON v.user_id = u.id
       WHERE v.id = ?`,
      [vendorId]
    );
    return rows[0] || null;
  },

  getVendorOrderSummary: async (orderId, vendorId) => {
    const [rows] = await pool.query(
      `SELECT o.id, o.order_number, o.order_status, o.payment_status
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = ? AND oi.vendor_id = ?
       GROUP BY o.id, o.order_number, o.order_status, o.payment_status`,
      [orderId, vendorId]
    );
    return rows[0] || null;
  },

  getVendorSalesAnalytics: async (vendorId) => {
    const [topSkus] = await pool.query(
      `SELECT
         p.id AS product_id,
         p.name AS product_name,
         p.sku,
         SUM(oi.quantity) AS units_sold,
         ROUND(SUM(oi.price * oi.quantity), 2) AS revenue
       FROM order_items oi
       JOIN products p ON oi.product_id = p.id
       JOIN orders o ON oi.order_id = o.id
       WHERE oi.vendor_id = ? AND o.order_status NOT IN ('cancelled')
       GROUP BY p.id, p.name, p.sku
       ORDER BY units_sold DESC, revenue DESC
       LIMIT 10`,
      [vendorId]
    );

    const [categoryPerformance] = await pool.query(
      `SELECT
         c.id AS category_id,
         c.name AS category_name,
         SUM(oi.quantity) AS units_sold,
         ROUND(SUM(oi.price * oi.quantity), 2) AS revenue
       FROM order_items oi
       JOIN products p ON oi.product_id = p.id
       LEFT JOIN categories c ON p.category_id = c.id
       JOIN orders o ON oi.order_id = o.id
       WHERE oi.vendor_id = ? AND o.order_status NOT IN ('cancelled')
       GROUP BY c.id, c.name
       ORDER BY revenue DESC, units_sold DESC`,
      [vendorId]
    );

    return { topSkus, categoryPerformance };
  },

  getVendorFinancialReport: async (vendorId, { startDate = null, endDate = null } = {}) => {
    const params = [vendorId];
    let dateFilter = '';

    if (startDate) {
      dateFilter += ' AND vt.created_at >= ?';
      params.push(startDate);
    }
    if (endDate) {
      dateFilter += ' AND vt.created_at <= ?';
      params.push(endDate);
    }

    const [summaryRows] = await pool.query(
      `SELECT
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.amount ELSE 0 END), 0), 2) AS gross_revenue,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.commission_amount ELSE 0 END), 0), 2) AS commission_total,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.gst_amount ELSE 0 END), 0), 2) AS gst_total,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.net_amount ELSE 0 END), 0), 2) AS net_revenue,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'debit' THEN vt.net_amount ELSE 0 END), 0), 2) AS debit_adjustments
       FROM vendor_transactions vt
       WHERE vt.vendor_id = ?${dateFilter}`,
      params
    );

    const [periodRows] = await pool.query(
      `SELECT
         DATE_FORMAT(vt.created_at, '%Y-%m') AS period,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.amount ELSE 0 END), 0), 2) AS gross_revenue,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.net_amount ELSE 0 END), 0), 2) AS net_revenue,
         ROUND(COALESCE(SUM(CASE WHEN vt.type = 'credit' THEN vt.gst_amount ELSE 0 END), 0), 2) AS gst_total
       FROM vendor_transactions vt
       WHERE vt.vendor_id = ?${dateFilter}
       GROUP BY DATE_FORMAT(vt.created_at, '%Y-%m')
       ORDER BY period DESC`,
      params
    );

    return {
      summary: summaryRows[0],
      periods: periodRows,
    };
  },

  getVendorCustomerAnalytics: async (vendorId) => {
    const [[customerRows], [adRows], [viewRows]] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) AS unique_customers,
           SUM(CASE WHEN customer_orders.order_count > 1 THEN 1 ELSE 0 END) AS repeat_buyers,
           ROUND(COALESCE(AVG(customer_orders.total_spend), 0), 2) AS average_customer_ltv,
           ROUND(COALESCE(AVG(customer_orders.order_value_avg), 0), 2) AS average_order_value
         FROM (
           SELECT
             o.user_id,
             COUNT(DISTINCT o.id) AS order_count,
             SUM(oi.price * oi.quantity) AS total_spend,
             AVG(oi.price * oi.quantity) AS order_value_avg
           FROM order_items oi
           JOIN orders o ON oi.order_id = o.id
           WHERE oi.vendor_id = ? AND o.order_status NOT IN ('cancelled')
           GROUP BY o.user_id
         ) customer_orders`,
        [vendorId]
      ),
      pool.query(
        `SELECT
           COUNT(*) AS total_campaigns,
           SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_campaigns,
           ROUND(COALESCE(SUM(total_spend), 0), 2) AS total_ad_spend,
           SUM(impressions) AS total_impressions,
           SUM(clicks) AS total_clicks,
           SUM(conversions) AS total_conversions
         FROM ad_campaigns
         WHERE vendor_id = ?`,
        [vendorId]
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(prs.impressions), 0) AS total_views,
           COALESCE(SUM(prs.clicks), 0) AS total_clicks
         FROM products p
         LEFT JOIN product_rank_scores prs ON prs.product_id = p.id
         WHERE p.vendor_id = ?`,
        [vendorId]
      ),
    ]);

    const uniqueCustomers = parseInt(customerRows[0]?.unique_customers || 0);
    const repeatBuyers = parseInt(customerRows[0]?.repeat_buyers || 0);
    const totalViews = parseInt(viewRows[0]?.total_views || 0);
    const totalClicks = parseInt(viewRows[0]?.total_clicks || 0);

    return {
      repeatBuyers,
      uniqueCustomers,
      repeatBuyerRate: uniqueCustomers > 0 ? parseFloat(((repeatBuyers / uniqueCustomers) * 100).toFixed(2)) : 0,
      averageOrderValue: parseFloat(customerRows[0]?.average_order_value || 0),
      averageCustomerLtv: parseFloat(customerRows[0]?.average_customer_ltv || 0),
      catalogViews: totalViews,
      catalogClicks: totalClicks,
      catalogCtr: totalViews > 0 ? parseFloat(((totalClicks / totalViews) * 100).toFixed(2)) : 0,
      adPerformance: {
        totalCampaigns: parseInt(adRows[0]?.total_campaigns || 0),
        activeCampaigns: parseInt(adRows[0]?.active_campaigns || 0),
        totalSpend: parseFloat(adRows[0]?.total_ad_spend || 0),
        impressions: parseInt(adRows[0]?.total_impressions || 0),
        clicks: parseInt(adRows[0]?.total_clicks || 0),
        conversions: parseInt(adRows[0]?.total_conversions || 0),
      },
    };
  },

  getDashboardKpis: async (vendorId) => {
    const periodQuery = `
      SELECT
        COALESCE(SUM(CASE WHEN DATE(o.created_at) = CURDATE() THEN oi.price * oi.quantity ELSE 0 END), 0) AS today_sales,
        COALESCE(SUM(CASE WHEN o.created_at >= DATE_SUB(NOW(), INTERVAL 7  DAY) THEN oi.price * oi.quantity ELSE 0 END), 0) AS weekly_sales,
        COALESCE(SUM(CASE WHEN o.created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN oi.price * oi.quantity ELSE 0 END), 0) AS monthly_sales
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      WHERE oi.vendor_id = ? AND o.order_status NOT IN ('cancelled')
    `;
    const [periodRows] = await pool.query(periodQuery, [vendorId]);

    const cancelQuery = `
      SELECT
        SUM(CASE WHEN o.order_status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_count,
        SUM(CASE WHEN o.order_status = 'returned'  THEN 1 ELSE 0 END) AS returned_count,
        COUNT(DISTINCT r.id) AS refund_count
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      LEFT JOIN refunds r ON r.order_id = o.id
      WHERE oi.vendor_id = ?
    `;
    const [cancelRows] = await pool.query(cancelQuery, [vendorId]);

    const topQuery = `
      SELECT p.id, p.name, p.sku, SUM(oi.quantity) AS units_sold,
             SUM(oi.price * oi.quantity) AS revenue
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON oi.order_id = o.id
      WHERE oi.vendor_id = ? AND o.order_status NOT IN ('cancelled')
      GROUP BY oi.product_id
      ORDER BY units_sold DESC
      LIMIT 5
    `;
    const [topRows] = await pool.query(topQuery, [vendorId]);

    const stockQuery = `
      SELECT pv.id, pv.variant_name, pv.sku, pv.stock, p.name AS product_name,
             p.low_stock_threshold
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE p.vendor_id = ? AND pv.stock <= p.low_stock_threshold AND pv.stock >= 0
      ORDER BY pv.stock ASC
      LIMIT 20
    `;
    const [stockRows] = await pool.query(stockQuery, [vendorId]);

    const payoutQuery = `
      SELECT
        COALESCE(SUM(CASE WHEN type='credit' AND status='pending' THEN net_amount ELSE 0 END), 0)
        - COALESCE(SUM(CASE WHEN type='debit'  AND status='pending' THEN net_amount ELSE 0 END), 0)
        AS pending_balance
      FROM vendor_transactions
      WHERE vendor_id = ?
    `;
    const [payoutRows] = await pool.query(payoutQuery, [vendorId]);

    return {
      todaySales: parseFloat(periodRows[0]?.today_sales || 0),
      weeklySales: parseFloat(periodRows[0]?.weekly_sales || 0),
      monthlySales: parseFloat(periodRows[0]?.monthly_sales || 0),
      cancelledOrders: parseInt(cancelRows[0]?.cancelled_count || 0),
      returnedOrders: parseInt(cancelRows[0]?.returned_count || 0),
      refundsCount: parseInt(cancelRows[0]?.refund_count || 0),
      topSellingProducts: topRows,
      lowStockAlerts: stockRows,
      pendingPayout: parseFloat(payoutRows[0]?.pending_balance || 0),
    };
  },

  findOrderCustomerUserId: async (orderId) => {
    const [rows] = await pool.query('SELECT user_id FROM orders WHERE id = ?', [orderId]);
    return rows[0] || null;
  },

  findCategoryBySlug: async (connection, slug) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT id FROM categories WHERE slug = ? LIMIT 1', [slug]);
    return rows[0] || null;
  },

  findFallbackCategory: async (connection) => {
    const conn = connection || pool;
    const [rows] = await conn.query('SELECT id FROM categories LIMIT 1');
    return rows[0] || null;
  },

  getInventoryReservations: async (vendorId) => {
    const query = `
      SELECT 
        oi.product_id,
        p.name AS product_name,
        oi.variant_id,
        pv.variant_name,
        pv.sku,
        SUM(oi.quantity) AS reserved_quantity,
        COUNT(DISTINCT oi.order_id) AS orders_count
      FROM order_items oi
      JOIN orders o ON oi.order_id = o.id
      JOIN products p ON oi.product_id = p.id
      JOIN product_variants pv ON oi.variant_id = pv.id
      WHERE oi.vendor_id = ? AND o.order_status IN ('pending', 'confirmed', 'packed')
      GROUP BY oi.variant_id, oi.product_id, p.name, pv.variant_name, pv.sku
      ORDER BY reserved_quantity DESC
    `;
    const [rows] = await pool.query(query, [vendorId]);
    return rows;
  },
};

module.exports = VendorQueries;
