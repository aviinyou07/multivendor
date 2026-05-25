const express = require('express');
const AdminController = require('./admin.controller');
const ShippingController = require('../orders/shipping.controller');
const PayoutController = require('../vendors/payout.controller');
const RefundController = require('../orders/refund.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { strictLimiter } = require('../../middlewares/rate-limit.middleware');
const { rejectVendorSchema } = require('../../utils/admin.validators');
const { updateShipmentStatusSchema } = require('../../utils/shipping.validators');
const { moderateRefundSchema } = require('../../utils/refund.validators');
const { moderateProductSchema } = require('../../utils/moderation.validators');

const router = express.Router();


router.use(auth, allowRoles('admin'));


router.get('/dashboard', AdminController.getMasterDashboard);


router.get('/analytics/detailed', AdminController.getDetailedAnalytics);


router.get('/vendors', AdminController.getAllVendors);


router.patch('/vendors/:id/approve', strictLimiter, AdminController.approveVendor);


router.patch('/vendors/:id/reject', strictLimiter, validate(rejectVendorSchema), AdminController.rejectVendor);


router.patch('/vendors/:id/review', AdminController.setVendorUnderReview);


router.patch('/vendors/:id/suspend', AdminController.suspendVendor);


router.patch('/vendors/:id/block', AdminController.blockVendor);


router.get('/orders', AdminController.listAllOrders);


router.get('/users', AdminController.listAllUsers);


router.get('/logs', AdminController.listAuditLogs);


router.get('/products', AdminController.listAllProducts);


router.patch('/products/:id/approve', AdminController.approveProduct);


router.patch('/products/:id/reject', validate(rejectVendorSchema), AdminController.rejectProduct);


router.patch('/products/:id/moderate', validate(moderateProductSchema), AdminController.moderateProduct);


router.patch('/shipments/:shipmentId/status', validate(updateShipmentStatusSchema), ShippingController.updateShipmentStatus);


router.post('/commissions', PayoutController.adminCreateCommissionRate);


router.post('/vendors/:id/payout', strictLimiter, PayoutController.adminProcessVendorPayout);


router.patch('/refunds/:refundId/moderate', strictLimiter, validate(moderateRefundSchema), RefundController.adminModerateRefund);


router.get('/refunds', AdminController.listAllRefunds);


router.get('/settlements', AdminController.listVendorSettlements);


router.get('/vendors/:id/settlement-report', AdminController.getVendorSettlementReport);


router.post('/refunds/:refundId/sync', RefundController.syncRefundStatus);


router.post('/ranking/recompute', AdminController.triggerRankingRecompute);


router.post('/shipments/:id/override', AdminController.overrideShipmentStatus);


router.post('/refunds/:id/override', AdminController.forceOverrideRefund);

module.exports = router;

