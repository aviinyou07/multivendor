const express = require('express');
const { pool } = require('../config/db');
const responseHelper = require('../utils/response');
const logger = require('../utils/logger');
const authRoutes = require('../modules/auth/auth.routes');
const productRoutes = require('../modules/products/product.routes');
const cartRoutes = require('../modules/cart/cart.routes');
const orderRoutes = require('../modules/orders/order.routes');
const vendorRoutes = require('../modules/vendors/vendor.routes');
const adminRoutes = require('../modules/admin/admin.routes');
const couponsRoutes = require('../modules/coupons/coupons.routes');
const bannersRoutes = require('../modules/banners/banners.routes');
const wishlistRoutes = require('../modules/wishlist/wishlist.routes');
const reviewsRoutes = require('../modules/reviews/reviews.routes');
const notificationsRoutes = require('../modules/notifications/notifications.routes');
const usersRoutes = require('../modules/users/users.routes');
const supportRoutes = require('../modules/support/support.routes');
const categoryRoutes = require('../modules/categories/category.routes');

const rankingRoutes = require('../modules/ranking/ranking.routes');
const subscriptionRoutes = require('../modules/subscriptions/subscription.routes');
const adsRoutes = require('../modules/ads/ads.routes');

const router = express.Router();


router.use('/auth', authRoutes);


router.use('/', productRoutes);


router.use('/cart', cartRoutes);


router.use('/orders', orderRoutes);


router.use('/vendor', vendorRoutes);


router.use('/admin', adminRoutes);


router.use('/admin/ranking', rankingRoutes);


router.use('/subscriptions', subscriptionRoutes);


router.use('/ads', adsRoutes);


router.use('/coupons', couponsRoutes);


router.use('/categories', categoryRoutes);


router.use('/banners', bannersRoutes);


router.use('/wishlist', wishlistRoutes);


router.use('/reviews', reviewsRoutes);


router.use('/notifications', notificationsRoutes);


router.use('/users', usersRoutes);


router.use('/support', supportRoutes);



router.get('/health', async (req, res, next) => {
  try {
    
    const startTime = Date.now();
    const [rows] = await pool.query('SELECT 1 as live');
    const dbLatency = Date.now() - startTime;

    if (!rows || rows[0].live !== 1) {
      throw new Error('Database response not as expected');
    }

    
    const [jobStats] = await pool.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending_jobs,
        COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) as failed_jobs,
        COALESCE(SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END), 0) as running_jobs
      FROM background_jobs
    `);
    const pendingCount = parseInt(jobStats[0]?.pending_jobs || 0);
    const failedCount = parseInt(jobStats[0]?.failed_jobs || 0);
    const runningCount = parseInt(jobStats[0]?.running_jobs || 0);

    
    const [logStats] = await pool.query(`
      SELECT COUNT(*) as recent_errors
      FROM system_logs
      WHERE level IN ('error', 'warn') AND created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)
    `);
    const recentErrors = logStats[0]?.recent_errors || 0;

    return res.status(200).json(
      responseHelper.success('Multi-Vendor Monolith Backend API is healthy.', {
        status: 'UP',
        database: 'CONNECTED',
        dbLatencyMs: dbLatency,
        uptime: process.uptime(),
        timestamp: new Date(),
        background_jobs: {
          pending: pendingCount,
          running: runningCount,
          failed: failedCount,
        },
        observability: {
          recent_errors_last_hour: recentErrors,
        }
      })
    );
  } catch (error) {
    logger.error('Health Check Failed: %s', error.message);
    return res.status(500).json(
      responseHelper.error('Backend API is unhealthy. Database check failed.', {
        status: 'DOWN',
        error: error.message,
      })
    );
  }
});

module.exports = router;
