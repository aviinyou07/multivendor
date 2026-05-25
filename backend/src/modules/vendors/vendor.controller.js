const VendorQueries = require('./queries/vendor.queries');
const VendorAnalytics = require('./vendor.analytics');
const OrderQueries = require('../orders/queries/order.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');
const NotificationsQueries = require('../notifications/queries/notifications.queries');

const VendorController = {
  getVendorOrThrow: async (userId) => {
    const vendor = await VendorQueries.findVendorByUserId(userId);
    if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');
    if (vendor.status !== 'approved') {
      throw new ApiError(403, `Access denied. Your vendor account status is "${vendor.status}".`);
    }
    return vendor;
  },

  
  getDashboardStats: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const vendorId = vendor.id;

      const [
        stats,
        chartData,
        kpisData,
      ] = await Promise.all([
        VendorQueries.getVendorDashboardStats(vendorId),
        VendorQueries.getVendorChartData(vendorId),
        VendorQueries.getDashboardKpis(vendorId),
      ]);

      const metrics = {
        earnings: stats.earnings,
        productsCount: stats.productsCount,
        ordersCount: stats.ordersCount,
      };

      return res.status(200).json(
        responseHelper.success('Vendor dashboard statistics loaded.', {
          metrics,
          kpis: {
            totalEarnings:    stats.earnings,
            todaySales:       kpisData.todaySales,
            weeklySales:      kpisData.weeklySales,
            monthlySales:     kpisData.monthlySales,
            totalOrders:      stats.ordersCount,
            cancelledOrders:  kpisData.cancelledOrders,
            returnedOrders:   kpisData.returnedOrders,
            refunds:          kpisData.refundsCount,
            pendingPayout:    kpisData.pendingPayout,
            activeProducts:   stats.productsCount,
          },
          topSellingProducts: kpisData.topSellingProducts,
          lowStockAlerts:     kpisData.lowStockAlerts,
          salesChart:         chartData,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  getSalesAnalytics: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const analytics = await VendorAnalytics.getSalesAnalytics(vendor.id);
      return res.status(200).json(
        responseHelper.success('Vendor sales analytics loaded.', analytics)
      );
    } catch (error) {
      return next(error);
    }
  },

  getFinancialReport: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const report = await VendorAnalytics.getFinancialReport(vendor.id, {
        startDate: req.query.start_date || null,
        endDate: req.query.end_date || null,
      });
      return res.status(200).json(
        responseHelper.success('Vendor financial report loaded.', report)
      );
    } catch (error) {
      return next(error);
    }
  },

  getCustomerAnalytics: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const analytics = await VendorAnalytics.getCustomerAnalytics(vendor.id);
      return res.status(200).json(
        responseHelper.success('Vendor customer analytics loaded.', analytics)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listVendorOrders: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      }

      const orders = await VendorQueries.getVendorOrders(vendor.id);

      return res.status(200).json(
        responseHelper.success('Vendor order catalog resolved.', orders)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getVendorOrderDetail: async (req, res, next) => {
    const orderId = parseInt(req.params.id);

    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      }

      
      const isAssociated = await VendorQueries.verifyOrderOwnershipForVendor(orderId, vendor.id);
      if (!isAssociated) {
        throw new ApiError(403, 'Access denied. This order does not contain items from your catalog.');
      }

      
      const order = await OrderQueries.findOrderById(orderId);
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      
      const items = await VendorQueries.getVendorOrderItems(orderId, vendor.id);

      return res.status(200).json(
        responseHelper.success('Vendor order details resolved successfully.', {
          ...order,
          items,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  updateVendorOrderStatus: async (req, res, next) => {
    const orderId = parseInt(req.params.id);
    const { order_status } = req.body;

    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      }

      
      const isAssociated = await VendorQueries.verifyOrderOwnershipForVendor(orderId, vendor.id);
      if (!isAssociated) {
        throw new ApiError(403, 'Access denied. You cannot modify the status of this order.');
      }

      const { pool } = require('../../config/db');

      
      await VendorQueries.updateVendorOrderStatus(orderId, order_status);

      
      const RankingQueries = require('../ranking/queries/ranking.queries');
      await RankingQueries.upsertVendorPerformance(vendor.id).catch(() => {});

      
      const orderUser = await VendorQueries.findOrderCustomerUserId(orderId);
      if (orderUser) {
        await NotificationsQueries.createNotification(null, {
          userId: orderUser.user_id,
          title: `Order Shipment Status Updated: ${order_status.toUpperCase()}`,
          message: `Your order ID ${orderId} has been successfully updated to status "${order_status}". Thank you for shopping with us!`,
        });
      }

      logger.info(`Vendor ID ${vendor.id} updated Order ID ${orderId} shipment status to "${order_status}"`);

      return res.status(200).json(
        responseHelper.success(`Order shipping status successfully updated to "${order_status}".`)
      );
    } catch (error) {
      return next(error);
    }
  },

  confirmOrder: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const orderId = parseInt(req.params.id);
      const order = await VendorQueries.getVendorOrderSummary(orderId, vendor.id);
      if (!order) throw new ApiError(404, 'Order not found for this vendor.');
      if (order.order_status !== 'pending') {
        throw new ApiError(400, `Only pending orders can be confirmed. Current status: ${order.order_status}`);
      }

      await VendorQueries.updateVendorOrderStatus(orderId, 'confirmed');

      const RankingQueries = require('../ranking/queries/ranking.queries');
      await RankingQueries.upsertVendorPerformance(vendor.id).catch(() => {});

      return res.status(200).json(
        responseHelper.success(`Order ${order.order_number} confirmed successfully.`)
      );
    } catch (error) {
      return next(error);
    }
  },

  packOrder: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const orderId = parseInt(req.params.id);
      const order = await VendorQueries.getVendorOrderSummary(orderId, vendor.id);
      if (!order) throw new ApiError(404, 'Order not found for this vendor.');
      if (order.order_status !== 'confirmed') {
        throw new ApiError(400, `Only confirmed orders can be packed. Current status: ${order.order_status}`);
      }

      await VendorQueries.updateVendorOrderStatus(orderId, 'packed');

      const RankingQueries = require('../ranking/queries/ranking.queries');
      await RankingQueries.upsertVendorPerformance(vendor.id).catch(() => {});

      return res.status(200).json(
        responseHelper.success(`Order ${order.order_number} packed successfully.`)
      );
    } catch (error) {
      return next(error);
    }
  },

  exportOrdersCsv: async (req, res, next) => {
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const orders = await VendorQueries.getVendorOrders(vendor.id);
      const headers = ['id', 'order_number', 'payment_status', 'order_status', 'created_at', 'shipping_name', 'city', 'state'];
      const escapeCsv = (value) => {
        if (value === null || value === undefined) return '';
        const stringValue = String(value).replace(/"/g, '""');
        return /[",\n]/.test(stringValue) ? `"${stringValue}"` : stringValue;
      };
      const csv = [
        headers.join(','),
        ...orders.map((order) => headers.map((header) => escapeCsv(order[header])).join(',')),
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="vendor-orders-${vendor.id}.csv"`);
      return res.status(200).send(csv);
    } catch (error) {
      return next(error);
    }
  },

  /**
   * Vendor lists all their dispatched shipments with order info and tracking status
   */
  listVendorShipments: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      if (vendor.status !== 'approved') {
        throw new ApiError(403, `Access denied. Your vendor account status is "${vendor.status}".`);
      }
      const ShippingQueries = require('../orders/queries/shipping.queries');
      const shipments = await ShippingQueries.getVendorShipments(vendor.id);
      return res.status(200).json(
        responseHelper.success('Vendor shipments list retrieved successfully.', shipments)
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * GET /vendor/profile — Full vendor profile including bank details, addresses, store branding
   */
  getProfile: async (req, res, next) => {
    try {
      const profile = await VendorQueries.getFullVendorProfile(req.user.id);
      if (!profile) throw new ApiError(404, 'Vendor profile not found.');
      // Never expose sensitive bank data in full — mask account number
      if (profile.bank_account_number) {
        profile.bank_account_number = '****' + profile.bank_account_number.slice(-4);
      }
      return res.status(200).json(
        responseHelper.success('Vendor profile retrieved successfully.', profile)
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * PUT /vendor/profile — Update vendor profile (bank, addresses, store branding, documents)
   */
  updateProfile: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      await VendorQueries.updateVendorProfile(vendor.id, req.body);

      logger.info(`Vendor ID ${vendor.id} updated their profile`);
      return res.status(200).json(
        responseHelper.success('Vendor profile updated successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * GET /vendor/login-history — Last 50 login attempts for this vendor account
   */
  getLoginHistory: async (req, res, next) => {
    try {
      const history = await VendorQueries.getVendorLoginHistory(req.user.id);
      return res.status(200).json(
        responseHelper.success('Login history retrieved successfully.', history)
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * GET /vendor/sessions — Active sessions for this vendor account
   */
  getActiveSessions: async (req, res, next) => {
    try {
      const sessions = await VendorQueries.getActiveSessions(req.user.id);
      return res.status(200).json(
        responseHelper.success('Active sessions retrieved successfully.', sessions)
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * DELETE /vendor/sessions/:id — Revoke a specific session (security: force logout device)
   */
  revokeSession: async (req, res, next) => {
    try {
      const sessionId = parseInt(req.params.id);
      const revoked = await VendorQueries.revokeSession(sessionId, req.user.id);
      if (!revoked) throw new ApiError(404, 'Session not found or does not belong to your account.');
      return res.status(200).json(
        responseHelper.success('Session revoked successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  /**
   * Bulk CSV Catalog Products Upload Mockup
   */
  bulkUploadProducts: async (req, res, next) => {
    const { pool } = require('../../config/db');
    const connection = await pool.getConnection();
    try {
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const vendorId = vendor.id;

      // In real scenarios, parses multi-part form CSV payload.
      // We process mock products list representing a CSV batch import.
      const mockCsvRows = [
        { name: 'Echo Smart Speaker', brand: 'MockBrand', sku: `BULK-ECH-${Date.now()}`, base_price: 3499, sale_price: 2999, stock: 45, category_slug: 'gadgets-complete' },
        { name: 'Fire TV Stick Lite', brand: 'MockBrand', sku: `BULK-FIR-${Date.now()}`, base_price: 2999, sale_price: 2499, stock: 60, category_slug: 'gadgets-complete' }
      ];

      await connection.beginTransaction();

      const ProductQueries = require('../products/queries/product.queries');

      const importedProducts = [];
      for (const row of mockCsvRows) {
        // Find category ID matching slug
        const cat = await VendorQueries.findCategoryBySlug(connection, row.category_slug);
        let categoryId = cat?.id;
        if (!categoryId) {
          const fallbackCat = await VendorQueries.findFallbackCategory(connection);
          categoryId = fallbackCat?.id || 1;
        }

        // Generate dynamic unique slug
        const slug = `${row.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

        // Insert base product
        const productId = await ProductQueries.insertProduct(connection, {
          vendorId,
          categoryId,
          name: row.name,
          slug,
          shortDescription: 'Imported via CSV Catalog Bulk Upload.',
          description: 'A premium product imported via CSV catalog bulk upload pipeline.',
          brand: row.brand,
          sku: row.sku,
          basePrice: row.base_price,
          salePrice: row.sale_price,
          status: 'active',
          lowStockThreshold: 5
        });

        // Insert variant
        const variantId = await ProductQueries.insertVariant(connection, {
          productId,
          variantName: 'Standard Edition',
          sku: `${row.sku}-STD`,
          price: row.base_price,
          salePrice: row.sale_price,
          stock: row.stock
        });

        importedProducts.push({ product_id: productId, variant_id: variantId, name: row.name });
      }

      await connection.commit();

      // Log activity
      const AuditLogger = require('../../utils/audit');
      await AuditLogger.logMutation(null, {
        actorId: req.user.id,
        actionType: 'BULK_CSV_PRODUCT_UPLOAD',
        entityType: 'vendors',
        entityId: vendorId,
        newState: { imported_count: importedProducts.length },
        ipAddress: req.ip
      });

      return res.status(200).json(
        responseHelper.success('Bulk CSV products catalog successfully uploaded.', {
          processed_records: mockCsvRows.length,
          successful_imports: importedProducts
        })
      );
    } catch (e) {
      await connection.rollback();
      return next(e);
    } finally {
      connection.release();
    }
  },

  /**
   * Get active inventory stock units reserved under unfulfilled customer orders
   */
  getInventoryReservations: async (req, res, next) => {
    try {
      const { pool } = require('../../config/db');
      const vendor = await VendorController.getVendorOrThrow(req.user.id);
      const vendorId = vendor.id;

      const rows = await VendorQueries.getInventoryReservations(vendorId);

      return res.status(200).json(
        responseHelper.success('Active inventory reservations resolved.', rows)
      );
    } catch (e) {
      return next(e);
    }
  },
};

module.exports = VendorController;

