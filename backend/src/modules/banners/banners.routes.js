const express = require('express');
const BannersController = require('./banners.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createBannerSchema } = require('../../utils/banners.validators');

const router = express.Router();


router.get(
  '/',
  (req, res, next) => {
    
    if (req.headers.authorization) {
      return auth(req, res, next);
    }
    return next();
  },
  BannersController.listBanners
);


router.post(
  '/admin',
  auth,
  allowRoles('admin'),
  validate(createBannerSchema),
  BannersController.adminCreateBanner
);


router.patch(
  '/admin/:id/toggle',
  auth,
  allowRoles('admin'),
  BannersController.adminToggleBanner
);

module.exports = router;
