const WishlistQueries = require('./queries/wishlist.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const WishlistController = {
  
  listWishlist: async (req, res, next) => {
    try {
      const items = await WishlistQueries.getWishlistByUserId(req.user.id);
      return res.status(200).json(
        responseHelper.success('Customer wishlist catalog retrieved.', items)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  addToWishlist: async (req, res, next) => {
    const { product_id } = req.body;

    try {
      
      const product = await WishlistQueries.getProductById(product_id);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }

      await WishlistQueries.addToWishlist(req.user.id, product_id);

      return res.status(200).json(
        responseHelper.success(`Product "${product.name}" successfully bookmarked in your wishlist.`)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  removeFromWishlist: async (req, res, next) => {
    const productId = parseInt(req.params.id);

    try {
      const removed = await WishlistQueries.removeFromWishlist(req.user.id, productId);
      if (!removed) {
        throw new ApiError(404, 'Item not found in your wishlist.');
      }

      return res.status(200).json(
        responseHelper.success('Item successfully removed from your wishlist.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = WishlistController;
