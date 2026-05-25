const express = require('express');
const CartController = require('./cart.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  addToCartSchema,
  updateCartItemSchema,
} = require('../../utils/cart.validators');

const router = express.Router();


router.use(auth, allowRoles('customer'));


router.get(
  '/',
  CartController.getCart
);


router.post(
  '/',
  validate(addToCartSchema),
  CartController.addToCart
);


router.put(
  '/:itemId',
  validate(updateCartItemSchema),
  CartController.updateCartItem
);


router.delete(
  '/:itemId',
  CartController.removeFromCart
);


router.delete(
  '/',
  CartController.clearCart
);

module.exports = router;
