const express = require('express');
const VendorController = require('./vendor.controller');
const FlashSalesController = require('./flash-sales.controller');
const ShippingController = require('../orders/shipping.controller');
const PayoutController = require('./payout.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { updateOrderStatusSchema } = require('../../utils/vendor.validators');
const { dispatchOrderSchema } = require('../../utils/shipping.validators');

const router = express.Router();


router.use(auth, allowRoles('vendor'));


router.get(
  '/dashboard',
  VendorController.getDashboardStats
);


router.get(
  '/orders',
  VendorController.listVendorOrders
);


router.get('/orders/export-csv', VendorController.exportOrdersCsv);


router.get(
  '/orders/:id',
  VendorController.getVendorOrderDetail
);


router.post('/orders/:id/confirm', VendorController.confirmOrder);
router.post('/orders/:id/pack', VendorController.packOrder);


router.patch(
  '/orders/:id',
  validate(updateOrderStatusSchema),
  VendorController.updateVendorOrderStatus
);


router.post(
  '/orders/:id/dispatch',
  validate(dispatchOrderSchema),
  ShippingController.vendorDispatchOrder
);

router.post(
  '/orders/:id/ready-to-ship',
  validate(dispatchOrderSchema),
  ShippingController.vendorDispatchOrder
);


router.get(
  '/ledger',
  PayoutController.getVendorLedger
);


router.get(
  '/payouts',
  PayoutController.getVendorPayouts
);


router.get('/shipments', VendorController.listVendorShipments);


router.get('/profile', VendorController.getProfile);


router.post('/products/bulk-upload', VendorController.bulkUploadProducts);


router.get('/inventory/reservations', VendorController.getInventoryReservations);



router.put('/profile', VendorController.updateProfile);


router.get('/login-history', VendorController.getLoginHistory);


router.get('/sessions', VendorController.getActiveSessions);


router.delete('/sessions/:id', VendorController.revokeSession);


router.get('/analytics/sales', VendorController.getSalesAnalytics);
router.get('/analytics/financial-report', VendorController.getFinancialReport);
router.get('/analytics/customers', VendorController.getCustomerAnalytics);


router.get('/flash-sales', FlashSalesController.listFlashSales);
router.post('/flash-sales', FlashSalesController.createFlashSale);
router.put('/flash-sales/:id', FlashSalesController.updateFlashSale);
router.patch('/flash-sales/:id/cancel', FlashSalesController.cancelFlashSale);

module.exports = router;
