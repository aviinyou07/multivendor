const { pool } = require('../../config/db');
const AdminQueries = require('./queries/admin.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');
const NotificationsQueries = require('../notifications/queries/notifications.queries');
const { sendMail } = require('../../config/email');
const { vendorApprovalEmail, vendorRejectionEmail } = require('../../utils/email.templates');
const RankingEngine = require('../ranking/ranking.engine');


const AdminController = {
  
  getMasterDashboard: async (req, res, next) => {
    try {
      const stats = await AdminQueries.getMasterDashboardStats();
      return res.status(200).json(
        responseHelper.success('Master dashboard statistics loaded.', stats)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getAllVendors: async (req, res, next) => {
    try {
      const { status } = req.query;
      const vendors = await AdminQueries.getAllVendors({ status: status || null });
      return res.status(200).json(
        responseHelper.success('Vendor list retrieved successfully.', vendors)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listVendors: async (req, res, next) => {
    try {
      const vendors = await AdminQueries.getAllVendors();
      return res.status(200).json(
        responseHelper.success('Registered vendors list retrieved successfully.', vendors)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  approveVendor: async (req, res, next) => {
    const vendorId = parseInt(req.params.id);
    const connection = await pool.getConnection();

    try {
      
      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) {
        throw new ApiError(404, 'Vendor profile not found.');
      }

      if (vendor.status === 'approved') {
        throw new ApiError(400, 'Vendor profile is already approved.');
      }

      
      await connection.beginTransaction();

      
      await AdminQueries.updateVendorStatus(connection, vendorId, 'approved');

      
      await AdminQueries.verifyUserEmail(connection, vendor.user_id, true);

      
      await NotificationsQueries.createNotification(connection, {
        userId: vendor.user_id,
        title: 'Vendor Profile Approved',
        message: `Congratulations! Your vendor business account "${vendor.business_name}" has been approved by our administrators. You can now manage products and process orders.`,
      });

      
      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        actionType: 'VENDOR_APPROVE',
        entityType: 'vendor',
        entityId: vendorId,
        metadata: {
          businessName: vendor.business_name,
          approvedAt: new Date(),
        },
      });

      await connection.commit();

      logger.info(`Admin ID ${req.user.id} APPROVED Vendor ID ${vendorId} (${vendor.business_name})`);

      
      sendMail(
        vendor.owner_email || vendor.email,
        '\u2705 Your Vendor Account Has Been Approved!',
        vendorApprovalEmail(vendor.business_name)
      ).catch(() => {});

      return res.status(200).json(
        responseHelper.success(`Vendor "${vendor.business_name}" approved successfully.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  rejectVendor: async (req, res, next) => {
    const vendorId = parseInt(req.params.id);
    const { reason } = req.body;
    const connection = await pool.getConnection();

    try {
      
      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) {
        throw new ApiError(404, 'Vendor profile not found.');
      }

      
      await connection.beginTransaction();

      
      await AdminQueries.updateVendorStatus(connection, vendorId, 'rejected');

      
      await AdminQueries.verifyUserEmail(connection, vendor.user_id, false);

      
      await NotificationsQueries.createNotification(connection, {
        userId: vendor.user_id,
        title: 'Vendor Profile Rejected',
        message: `We regret to inform you that your business profile "${vendor.business_name}" has been rejected. Reason: ${reason}. Please update your profile details and submit again.`,
      });

      
      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        actionType: 'VENDOR_REJECT',
        entityType: 'vendor',
        entityId: vendorId,
        metadata: {
          businessName: vendor.business_name,
          reason,
          rejectedAt: new Date(),
        },
      });

      await connection.commit();

      logger.warn(`Admin ID ${req.user.id} REJECTED Vendor ID ${vendorId} (${vendor.business_name}). Reason: ${reason}`);

      
      sendMail(
        vendor.owner_email || vendor.email,
        'Update on Your Vendor Application',
        vendorRejectionEmail(vendor.business_name, reason)
      ).catch(() => {});

      return res.status(200).json(
        responseHelper.success(`Vendor "${vendor.business_name}" rejected successfully.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  listAllOrders: async (req, res, next) => {
    try {
      const orders = await AdminQueries.getAllOrders();
      return res.status(200).json(
        responseHelper.success('System order overview resolved.', orders)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listAllUsers: async (req, res, next) => {
    try {
      const users = await AdminQueries.getAllUsers();
      return res.status(200).json(
        responseHelper.success('System users list retrieved successfully.', users)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listAllProducts: async (req, res, next) => {
    try {
      const products = await AdminQueries.getAllProducts();
      return res.status(200).json(
        responseHelper.success('System product inventory overview resolved.', products)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  approveProduct: async (req, res, next) => {
    const productId = parseInt(req.params.id);
    const connection = await pool.getConnection();

    try {
      const product = await AdminQueries.findProductById(productId);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      await connection.beginTransaction();

      await AdminQueries.updateProductStatus(connection, productId, 'active');

      
      const vendorUser = await AdminQueries.findVendorUserId(connection, product.vendor_id);
      if (vendorUser) {
        await NotificationsQueries.createNotification(connection, {
          userId: vendorUser.user_id,
          title: 'Product Approved',
          message: `Your product listing "${product.name}" (SKU: ${product.sku}) has been reviewed and approved. It is now active on the public storefront.`,
        });
      }

      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        actionType: 'PRODUCT_APPROVE',
        entityType: 'product',
        entityId: productId,
        metadata: {
          productName: product.name,
          sku: product.sku,
          approvedAt: new Date(),
        },
      });

      await connection.commit();

      logger.info(`Admin ID ${req.user.id} APPROVED Product ID ${productId} (${product.name})`);

      return res.status(200).json(
        responseHelper.success(`Product "${product.name}" approved successfully.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  rejectProduct: async (req, res, next) => {
    const productId = parseInt(req.params.id);
    const { reason } = req.body;
    const connection = await pool.getConnection();

    try {
      const product = await AdminQueries.findProductById(productId);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      await connection.beginTransaction();

      await AdminQueries.updateProductStatus(connection, productId, 'inactive');

      
      const vendorUser = await AdminQueries.findVendorUserId(connection, product.vendor_id);
      if (vendorUser) {
        await NotificationsQueries.createNotification(connection, {
          userId: vendorUser.user_id,
          title: 'Product Suspended',
          message: `Your product listing "${product.name}" (SKU: ${product.sku}) has been suspended. Reason: ${reason}. Please review details.`,
        });
      }

      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        actionType: 'PRODUCT_REJECT',
        entityType: 'product',
        entityId: productId,
        metadata: {
          productName: product.name,
          sku: product.sku,
          reason,
          rejectedAt: new Date(),
        },
      });

      await connection.commit();

      logger.warn(`Admin ID ${req.user.id} REJECTED Product ID ${productId} (${product.name}). Reason: ${reason}`);

      return res.status(200).json(
        responseHelper.success(`Product "${product.name}" rejected/deactivated successfully.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  moderateProduct: async (req, res, next) => {
    const productId = parseInt(req.params.id);
    const { status, moderation_notes } = req.body;
    const connection = await pool.getConnection();

    const allowedStatuses = ['pending_approval', 'approved', 'rejected', 'blocked'];
    if (!allowedStatuses.includes(status)) {
      return next(new ApiError(400, `Invalid moderation status. Allowed values: ${allowedStatuses.join(', ')}`));
    }

    try {
      const product = await AdminQueries.findProductById(productId);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      await connection.beginTransaction();

      
      await AdminQueries.updateProductStatus(connection, productId, status);

      
      const vendorUser = await AdminQueries.findVendorUserIdAndBusinessName(connection, product.vendor_id);
      if (vendorUser) {
        let notifMessage;
        if (status === 'approved') {
          notifMessage = `Your product "${product.name}" has been approved and is now live on the storefront.`;
        } else if (status === 'rejected') {
          notifMessage = `Your product "${product.name}" has been rejected. ${moderation_notes ? 'Reason: ' + moderation_notes : 'Please review and resubmit.'}`;
        } else if (status === 'blocked') {
          notifMessage = `Your product "${product.name}" has been permanently blocked. ${moderation_notes ? 'Reason: ' + moderation_notes : 'Contact support for details.'}`;
        } else {
          notifMessage = `Your product "${product.name}" has been placed back under review.`;
        }

        await NotificationsQueries.createNotification(connection, {
          userId: vendorUser.user_id,
          title: `Product ${status.replace('_', ' ').toUpperCase()}`,
          message: notifMessage,
        });
      }

      
      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        actionType: `PRODUCT_${status.toUpperCase()}`,
        entityType: 'product',
        entityId: productId,
        metadata: {
          productName: product.name,
          sku: product.sku,
          previousStatus: product.status,
          newStatus: status,
          moderationNotes: moderation_notes || null,
          moderatedAt: new Date(),
        },
      });

      await connection.commit();

      logger.info(`Admin ID ${req.user.id} set Product ID ${productId} to '${status}'. Notes: ${moderation_notes || 'none'}`);

      return res.status(200).json(
        responseHelper.success(`Product "${product.name}" moderation status updated to '${status}'.`, {
          productId,
          previousStatus: product.status,
          newStatus: status,
          moderationNotes: moderation_notes || null,
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  listAuditLogs: async (req, res, next) => {
    try {
      const logs = await AdminQueries.getAuditLogs();
      return res.status(200).json(
        responseHelper.success('Admin activity audit trails resolved.', logs)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listAllRefunds: async (req, res, next) => {
    try {
      const { status } = req.query; 
      const refunds = await AdminQueries.getAllRefunds({ status: status || null });
      return res.status(200).json(
        responseHelper.success('All refund requests retrieved successfully.', refunds)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listVendorSettlements: async (req, res, next) => {
    try {
      const settlements = await AdminQueries.getAllVendorPayouts();
      return res.status(200).json(
        responseHelper.success('Vendor settlement payout records retrieved successfully.', settlements)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getVendorSettlementReport: async (req, res, next) => {
    try {
      const vendorId = req.params.id;

      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) {
        throw new ApiError(404, 'Vendor not found.');
      }

      const report = await AdminQueries.getVendorSettlementReport(vendorId);

      return res.status(200).json(
        responseHelper.success('Vendor settlement report resolved.', {
          vendorId: Number(vendorId),
          businessName: vendor.business_name,
          summary: report.summary,
          transactions: report.transactions,
          payouts: report.payouts,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  suspendVendor: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const vendorId = req.params.id;
      const { reason } = req.body;

      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) throw new ApiError(404, 'Vendor not found.');
      if (vendor.status === 'blocked') throw new ApiError(400, 'Vendor is blocked. Unblock first.');

      await AdminQueries.updateVendorStatusById(connection, vendorId, 'suspended', reason || 'Suspended by admin.');

      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        action: 'VENDOR_SUSPENDED',
        targetType: 'vendor',
        targetId: vendorId,
        description: `Vendor "${vendor.business_name}" suspended. Reason: ${reason || 'N/A'}`,
      });

      await connection.commit();

      logger.warn(`Admin ${req.user.id} SUSPENDED vendor ${vendorId} (${vendor.business_name}). Reason: ${reason}`);
      return res.status(200).json(
        responseHelper.success(`Vendor "${vendor.business_name}" has been suspended.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  blockVendor: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const vendorId = req.params.id;
      const { reason } = req.body;

      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) throw new ApiError(404, 'Vendor not found.');

      await AdminQueries.updateVendorStatusById(connection, vendorId, 'blocked', reason || 'Blocked by admin.');

      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        action: 'VENDOR_BLOCKED',
        targetType: 'vendor',
        targetId: vendorId,
        description: `Vendor "${vendor.business_name}" blocked. Reason: ${reason || 'N/A'}`,
      });

      await connection.commit();

      logger.warn(`Admin ${req.user.id} BLOCKED vendor ${vendorId} (${vendor.business_name})`);
      return res.status(200).json(
        responseHelper.success(`Vendor "${vendor.business_name}" has been blocked.`)
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  setVendorUnderReview: async (req, res, next) => {
    try {
      const vendorId = req.params.id;
      const vendor = await AdminQueries.findVendorById(vendorId);
      if (!vendor) throw new ApiError(404, 'Vendor not found.');

      await AdminQueries.setVendorUnderReview(vendorId);

      logger.info(`Admin ${req.user.id} moved vendor ${vendorId} to under_review`);
      return res.status(200).json(
        responseHelper.success(`Vendor "${vendor.business_name}" moved to under review.`)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  triggerRankingRecompute: async (req, res, next) => {
    try {
      const result = await RankingEngine.recomputeAllRankScores();
      return res.status(200).json(
        responseHelper.success('Marketplace ranking recompute completed.', result)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getDetailedAnalytics: async (req, res, next) => {
    try {
      const stats = await AdminQueries.getDetailedAnalyticsStats();
      const repeatCustomerRate = parseFloat(((stats.repeats / stats.totalCustomers) * 100).toFixed(2));

      return res.status(200).json(
        responseHelper.success('Granular commercial platform analytics resolved.', {
          kpis: {
            gmv: stats.gmv,
            aov: stats.aov,
            total_orders: stats.totalOrders,
            repeat_customer_rate: repeatCustomerRate,
            customer_acquisition_cost_est: 120.00, 
          },
          top_categories: stats.topCategories,
          top_products: stats.topProducts,
          refund_analytics: stats.refundHeatmap,
          fraud_alerts: {
            suspicious_refunds: stats.suspiciousRefunds,
            coupon_abuse: stats.couponAbuse,
            suspicious_logins: stats.suspiciousLogins,
          }
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  overrideShipmentStatus: async (req, res, next) => {
    const { pool } = require('../../config/db');
    const connection = await pool.getConnection();
    try {
      const shipmentId = parseInt(req.params.id);
      const { status, notes } = req.body;

      if (!status) {
        throw new ApiError(400, 'Manual override status is required.');
      }

      await connection.beginTransaction();

      
      const shipment = await AdminQueries.findShipmentById(connection, shipmentId);
      if (!shipment) {
        throw new ApiError(404, 'Shipment record not found.');
      }

      
      await AdminQueries.overrideShipmentStatus(connection, shipmentId, status);

      
      await AdminQueries.insertShipmentTrackingLog(connection, {
        shipmentId,
        status,
        remarks: notes || 'Shipment status manually forced by administrator override.'
      });

      
      const AuditLogger = require('../../utils/audit');
      await AuditLogger.logMutation(connection, {
        actorId: req.user.id,
        actionType: 'SHIPMENT_OVERRIDE',
        entityType: 'shipments',
        entityId: shipmentId,
        oldState: { status: shipment.status },
        newState: { status, notes },
        ipAddress: req.ip
      });

      await connection.commit();

      logger.warn(`Admin ID ${req.user.id} FORCED SHIPMENT OVERRIDE on ID ${shipmentId} to "${status}"`);

      return res.status(200).json(
        responseHelper.success('Logistics shipment state manually overridden.', {
          shipment_id: shipmentId,
          previous_status: shipment.status,
          overridden_status: status,
          notes
        })
      );
    } catch (e) {
      await connection.rollback();
      return next(e);
    } finally {
      connection.release();
    }
  },

  
  forceOverrideRefund: async (req, res, next) => {
    const { pool } = require('../../config/db');
    const connection = await pool.getConnection();
    try {
      const refundId = parseInt(req.params.id);
      const { notes } = req.body;

      await connection.beginTransaction();

      
      const refund = await AdminQueries.findRefundById(connection, refundId);
      if (!refund) {
        throw new ApiError(404, 'Refund record not found.');
      }

      if (refund.status === 'processed') {
        throw new ApiError(400, 'This refund is already processed.');
      }

      
      await AdminQueries.forceOverrideRefund(connection, refundId, notes || 'Force approved via Admin Override Portal.');

      
      await AdminQueries.updateOrderPaymentStatus(connection, refund.order_id, 'refunded');

      
      const AuditLogger = require('../../utils/audit');
      await AuditLogger.logMutation(connection, {
        actorId: req.user.id,
        actionType: 'REFUND_OVERRIDE',
        entityType: 'refunds',
        entityId: refundId,
        oldState: { status: refund.status },
        newState: { status: 'processed', notes },
        ipAddress: req.ip
      });

      await connection.commit();

      logger.warn(`Admin ID ${req.user.id} FORCED REFUND OVERRIDE on ID ${refundId}`);

      return res.status(200).json(
        responseHelper.success('Administrative refund manually forced and processed.', {
          refund_id: refundId,
          previous_status: refund.status,
          overridden_status: 'processed',
          notes
        })
      );
    } catch (e) {
      await connection.rollback();
      return next(e);
    } finally {
      connection.release();
    }
  },
};

module.exports = AdminController;

