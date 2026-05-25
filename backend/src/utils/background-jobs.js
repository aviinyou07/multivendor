const { pool } = require('../config/db');
const logger = require('./logger');

const BackgroundJobs = {
  
  queueJob: async (connection, jobType, payload, scheduledAt = null) => {
    const conn = connection || pool;
    const sql = `
      INSERT INTO background_jobs (job_type, payload, scheduled_at)
      VALUES (?, ?, COALESCE(?, NOW()))
    `;
    const [result] = await conn.query(sql, [jobType, JSON.stringify(payload), scheduledAt]);
    return result.insertId;
  },

  
  executeJob: async (job) => {
    const { job_type, payload } = job;
    const parsedPayload = typeof payload === 'string' ? JSON.parse(payload) : payload;

    switch (job_type) {
      case 'email': {
        const { sendMail } = require('../config/email');
        const { to, subject, html } = parsedPayload;
        await sendMail(to, subject, html);
        break;
      }
      case 'notification': {
        const { userId, title, message } = parsedPayload;
        await pool.query(
          'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)',
          [userId, title, message]
        );
        break;
      }
      case 'ranking_recompute': {
        const { recomputeAllRankScores } = require('../modules/ranking/ranking.engine');
        await recomputeAllRankScores();
        break;
      }
      case 'abandoned_cart': {
        
        logger.info('[BackgroundJobs] Sending cart recovery reminder to User ID %s', parsedPayload.userId);
        break;
      }
      case 'price_drop': {
        const { productId, newPrice, oldPrice } = parsedPayload;
        
        const [wishlists] = await pool.query(
          'SELECT DISTINCT user_id FROM wishlist WHERE product_id = ?',
          [productId]
        );
        const [products] = await pool.query('SELECT name FROM products WHERE id = ?', [productId]);
        const productName = products[0]?.name || 'A product in your wishlist';

        for (const w of wishlists) {
          await pool.query(
            'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)',
            [
              w.user_id,
              'Price Drop Alert!',
              `Great news! "${productName}" from your wishlist has dropped in price from ₹${oldPrice} to ₹${newPrice}. Buy it now!`
            ]
          );
        }
        logger.info('[BackgroundJobs] Processed price drop alerts for Product ID %s to %s users', productId, wishlists.length);
        break;
      }
      case 'stock_alert': {
        const { productId, variantId } = parsedPayload;
        
        const [wishlists] = await pool.query(
          'SELECT DISTINCT user_id FROM wishlist WHERE product_id = ?',
          [productId]
        );
        const [products] = await pool.query('SELECT name FROM products WHERE id = ?', [productId]);
        const productName = products[0]?.name || 'A product in your wishlist';

        for (const w of wishlists) {
          await pool.query(
            'INSERT INTO notifications (user_id, title, message) VALUES (?, ?, ?)',
            [
              w.user_id,
              'Back in Stock Alert!',
              `Good news! "${productName}" is back in stock. Grab yours before it runs out again!`
            ]
          );
        }
        logger.info('[BackgroundJobs] Processed stock alert notifications for Product ID %s to %s users', productId, wishlists.length);
        break;
      }
      default:
        throw new Error(`Unsupported job type: ${job_type}`);
    }
  },

  
  processNextJobs: async () => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      
      const [jobs] = await connection.query(`
        SELECT * FROM background_jobs
        WHERE status = 'pending' AND scheduled_at <= NOW() AND attempts < max_attempts
        ORDER BY scheduled_at ASC
        LIMIT 1
        FOR UPDATE
      `);

      const job = jobs[0];
      if (!job) {
        await connection.commit();
        return;
      }

      
      await connection.query(
        'UPDATE background_jobs SET status = "running", attempts = attempts + 1 WHERE id = ?',
        [job.id]
      );
      await connection.commit();

      logger.info(`[BackgroundJobs] Starting execution of job ID ${job.id} (type: ${job.job_type})`);

      try {
        await BackgroundJobs.executeJob(job);

        
        await pool.query(
          'UPDATE background_jobs SET status = "completed", error_message = NULL WHERE id = ?',
          [job.id]
        );
        logger.info(`[BackgroundJobs] Successfully finished job ID ${job.id}`);
      } catch (err) {
        const isFailed = job.attempts + 1 >= job.max_attempts;
        const nextStatus = isFailed ? 'failed' : 'pending';

        await pool.query(
          'UPDATE background_jobs SET status = ?, error_message = ? WHERE id = ?',
          [nextStatus, err.stack || err.message, job.id]
        );
        logger.error(`[BackgroundJobs] Execution failed for job ID ${job.id}: ${err.message}`);
      }

    } catch (err) {
      await connection.rollback();
      logger.error(`[BackgroundJobs] Poller iteration failed: ${err.message}`);
    } finally {
      connection.release();
    }
  },

  
  startRunner: (intervalMs = 5000) => {
    logger.info(`[BackgroundJobs] Booting background jobs poller runner (tick: ${intervalMs}ms)...`);
    setInterval(() => {
      BackgroundJobs.processNextJobs().catch((err) => {
        logger.error(`[BackgroundJobs] Processing tick error: ${err.message}`);
      });
    }, intervalMs);
  },
};

module.exports = BackgroundJobs;
