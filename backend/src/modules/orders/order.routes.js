const express = require('express');
const OrderController = require('./order.controller');
const ShippingController = require('./shipping.controller');
const RefundController = require('./refund.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { strictLimiter } = require('../../middlewares/rate-limit.middleware');
const {
  placeOrderSchema,
  addressSchema,
} = require('../../utils/order.validators');
const { requestRefundSchema } = require('../../utils/refund.validators');

const router = express.Router();


router.use(auth, allowRoles('customer'));




router.post(
  '/addresses',
  validate(addressSchema),
  OrderController.addAddress
);


router.get(
  '/addresses',
  OrderController.listAddresses
);




router.get(
  '/checkout/cod-eligibility',
  OrderController.checkCodEligibility
);


router.get(
  '/checkout/delivery-eta',
  OrderController.getDeliveryEta
);


router.post(
  '/',
  strictLimiter,
  validate(placeOrderSchema),
  OrderController.placeOrder
);


router.post(
  '/payments/verify',
  strictLimiter,
  OrderController.verifyPayment
);


router.get(
  '/',
  OrderController.listCustomerOrders
);


router.get(
  '/:id',
  OrderController.getOrderDetail
);


router.post(
  '/:id/cancel',
  strictLimiter,
  OrderController.cancelOrder
);


router.post(
  '/:id/retry-payment',
  strictLimiter,
  OrderController.retryPayment
);


router.get(
  '/:id/invoice',
  OrderController.getGSTInvoice
);


router.post(
  '/:id/refunds/:refundId/schedule-return',
  strictLimiter,
  OrderController.scheduleReturnPickup
);



router.get(
  '/:id/tracking',
  ShippingController.getCustomerTrackingLogs
);


router.post(
  '/:id/refunds',
  strictLimiter,
  validate(requestRefundSchema),
  RefundController.requestRefund
);


router.get(
  '/:id/refunds',
  OrderController.getOrderRefunds
);

module.exports = router;
