const express = require('express');
const WishlistController = require('./wishlist.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const { addToWishlistSchema } = require('../../utils/wishlist.validators');

const router = express.Router();


router.use(auth, allowRoles('customer'));


router.get(
  '/',
  WishlistController.listWishlist
);


router.post(
  '/',
  validate(addToWishlistSchema),
  WishlistController.addToWishlist
);


router.delete(
  '/:id',
  WishlistController.removeFromWishlist
);

module.exports = router;
