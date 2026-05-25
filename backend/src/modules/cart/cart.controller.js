const CartQueries = require('./queries/cart.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');

const CartController = {
  
  getCart: async (req, res, next) => {
    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);
      const items = await CartQueries.getCartItems(cartId);

      
      let subtotal = 0.00;
      let totalItems = 0;

      items.forEach((item) => {
        const itemPrice = item.sale_price !== null ? item.sale_price : item.base_price;
        subtotal += Number(itemPrice) * item.quantity;
        totalItems += item.quantity;
      });

      return res.status(200).json(
        responseHelper.success('Cart retrieved successfully.', {
          cartId,
          items,
          summary: {
            subtotal: parseFloat(subtotal.toFixed(2)),
            totalItems,
          },
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  addToCart: async (req, res, next) => {
    const { product_variant_id, quantity = 1 } = req.body;

    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);

      
      const variant = await CartQueries.checkVariantStock(product_variant_id);
      if (!variant) {
        throw new ApiError(404, 'The requested product variant does not exist.');
      }

      
      const existingItem = await CartQueries.findCartItem(cartId, product_variant_id);

      let targetQuantity = existingItem
        ? existingItem.quantity + quantity
        : quantity;

      
      if (targetQuantity > variant.stock) {
        throw new ApiError(
          400,
          `Cannot add ${quantity} item(s). The requested total (${targetQuantity}) exceeds available stock (${variant.stock}) for "${variant.variant_name}".`
        );
      }

      
      try {
        if (existingItem) {
          await CartQueries.updateCartItemQuantity(existingItem.id, targetQuantity);
        } else {
          await CartQueries.insertCartItem(cartId, product_variant_id, quantity);
        }
      } catch (err) {
        // Handle concurrent duplicate key insertion race condition gracefully
        if (err.code === 'ER_DUP_ENTRY' || err.errno === 1062 || (err.message && err.message.includes('Duplicate entry'))) {
          const itemAgain = await CartQueries.findCartItem(cartId, product_variant_id);
          if (itemAgain) {
            const nextQuantity = parseInt(itemAgain.quantity || 0, 10) + parseInt(quantity, 10);
            await CartQueries.updateCartItemQuantity(itemAgain.id, nextQuantity);
            targetQuantity = nextQuantity;
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }

      logger.info(`Cart updated: User ${req.user.id} added ${quantity} unit(s) of Variant ID ${product_variant_id}`);

      return res.status(200).json(
        responseHelper.success('Cart updated successfully.', {
          product_variant_id,
          quantity: targetQuantity,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  updateCartItem: async (req, res, next) => {
    const itemId = parseInt(req.params.itemId);
    const { quantity } = req.body;

    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);

      
      const isOwner = await CartQueries.verifyCartItemOwnership(itemId, cartId);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. This cart item does not belong to your cart.');
      }

      
      const cartItem = await CartQueries.findCartItemById(itemId);
      if (!cartItem) {
        throw new ApiError(404, 'Cart item not found.');
      }
      const variantId = cartItem.product_variant_id;

      
      const variant = await CartQueries.checkVariantStock(variantId);
      if (!variant) {
        throw new ApiError(404, 'Product variant no longer available.');
      }

      if (quantity > variant.stock) {
        throw new ApiError(
          400,
          `Cannot update quantity to ${quantity}. It exceeds the available stock (${variant.stock}) for "${variant.variant_name}".`
        );
      }

      
      await CartQueries.updateCartItemQuantity(itemId, quantity);

      logger.info(`Cart item ID ${itemId} quantity updated to ${quantity} by User ${req.user.id}`);

      return res.status(200).json(
        responseHelper.success('Cart item quantity updated successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  
  removeFromCart: async (req, res, next) => {
    const itemId = parseInt(req.params.itemId);

    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);

      
      const isOwner = await CartQueries.verifyCartItemOwnership(itemId, cartId);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. This cart item does not belong to your cart.');
      }

      
      await CartQueries.deleteCartItem(itemId);

      logger.info(`Cart item ID ${itemId} removed by User ${req.user.id}`);

      return res.status(200).json(
        responseHelper.success('Item removed from cart.')
      );
    } catch (error) {
      return next(error);
    }
  },

  
  clearCart: async (req, res, next) => {
    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);
      await CartQueries.clearCart(cartId);

      logger.info(`Cart cleared for User ${req.user.id}`);

      return res.status(200).json(
        responseHelper.success('Cart cleared successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = CartController;
