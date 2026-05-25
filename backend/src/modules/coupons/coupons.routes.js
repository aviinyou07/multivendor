const express = require('express');
const CouponsController = require('./coupons.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createCouponSchema, validateCouponSchema } = require('../../utils/coupons.validators');

const router = express.Router();


router.use(auth);


router.get(
  '/suggestions',
  allowRoles('customer'),
  CouponsController.suggestCoupons
);


router.get(
  '/',
  CouponsController.listCoupons
);


router.post(
  '/validate',
  allowRoles('customer'),
  validate(validateCouponSchema),
  CouponsController.validateCoupon
);


router.post(
  '/admin',
  allowRoles('admin'),
  validate(createCouponSchema),
  CouponsController.adminCreateCoupon
);

module.exports = router;
