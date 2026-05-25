const express = require('express');
const AuthController = require('./auth.controller');
const validate = require('../../middlewares/validate.middleware');
const { strictLimiter } = require('../../middlewares/rate-limit.middleware');
const {
  registerCustomerSchema,
  registerVendorSchema,
  loginSchema,
  refreshTokenSchema,
} = require('../../utils/validators');
const {
  forgotPasswordSchema,
  resetPasswordSchema,
} = require('../../utils/auth.validators');


const router = express.Router();


router.post(
  '/register',
  strictLimiter,
  validate(registerCustomerSchema),
  AuthController.registerCustomer
);


router.post(
  '/vendors/register',
  strictLimiter,
  validate(registerVendorSchema),
  AuthController.registerVendor
);


router.post(
  '/login',
  strictLimiter,
  validate(loginSchema),
  AuthController.login
);


router.post(
  '/refresh',
  strictLimiter,
  validate(refreshTokenSchema),
  AuthController.refreshToken
);


router.post(
  '/logout',
  validate(refreshTokenSchema),
  AuthController.logout
);


router.post(
  '/forgot-password',
  strictLimiter,
  validate(forgotPasswordSchema),
  AuthController.forgotPassword
);


router.post(
  '/reset-password',
  strictLimiter,
  validate(resetPasswordSchema),
  AuthController.resetPassword
);

module.exports = router;
