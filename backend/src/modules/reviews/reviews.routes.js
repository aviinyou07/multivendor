const express = require('express');
const ReviewsController = require('./reviews.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { createReviewSchema } = require('../../utils/reviews.validators');

const router = express.Router();


router.get(
  '/product/:productId',
  ReviewsController.listProductReviews
);


router.post(
  '/',
  auth,
  allowRoles('customer'),
  validate(createReviewSchema),
  ReviewsController.createReview
);

router.put(
  '/:id',
  auth,
  allowRoles('customer'),
  ReviewsController.updateReview
);

router.delete(
  '/:id',
  auth,
  ReviewsController.deleteReview
);

router.patch(
  '/:id/moderate',
  auth,
  allowRoles('admin'),
  ReviewsController.moderateReview
);

module.exports = router;
