const ReviewsQueries = require('./queries/reviews.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const ReviewsController = {
  
  listProductReviews: async (req, res, next) => {
    const productId = parseInt(req.params.productId);

    try {
      
      const product = await ReviewsQueries.getProductById(productId);
      if (!product) {
        throw new ApiError(404, 'Product catalog item not found.');
      }

      const reviews = await ReviewsQueries.getProductReviews(productId);
      const stats = await ReviewsQueries.getProductRatingStats(productId);

      return res.status(200).json(
        responseHelper.success('Product catalog reviews resolved successfully.', {
          product_name: product.name,
          statistics: {
            total_reviews: stats.total_reviews,
            average_rating: parseFloat(parseFloat(stats.average_rating).toFixed(1)),
          },
          reviews,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  createReview: async (req, res, next) => {
    const { product_id, rating, comment } = req.body;

    try {
      
      const product = await ReviewsQueries.getProductById(product_id);
      if (!product) {
        throw new ApiError(404, 'Product catalog item not found.');
      }

      
      const hasPurchased = await ReviewsQueries.hasPurchasedProduct(req.user.id, product_id);
      if (!hasPurchased) {
        throw new ApiError(400, 'Security Constraint: You are only allowed to review products you have successfully purchased and received.');
      }

      
      const hasReviewed = await ReviewsQueries.checkUserReviewExists(req.user.id, product_id);
      if (hasReviewed) {
        throw new ApiError(400, 'You have already reviewed this product catalog item.');
      }

      const reviewId = await ReviewsQueries.createReview(null, {
        userId: req.user.id,
        productId: product_id,
        rating,
        comment,
      });

      return res.status(201).json(
        responseHelper.success('Verified product review submitted successfully.', {
          id: reviewId,
          product_id,
          rating,
          comment,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  updateReview: async (req, res, next) => {
    const reviewId = parseInt(req.params.id);
    const { rating, comment } = req.body;

    try {
      if (rating !== undefined && (rating < 1 || rating > 5)) {
        throw new ApiError(400, 'Rating must be between 1 and 5.');
      }

      const review = await ReviewsQueries.getReviewById(reviewId);
      if (!review) throw new ApiError(404, 'Review not found.');

      // Ownership check: only author can edit
      if (review.user_id !== req.user.id) {
        throw new ApiError(403, 'You do not own this review.');
      }

      await ReviewsQueries.updateReview(reviewId, rating || review.rating, comment || review.comment);
      return res.status(200).json(responseHelper.success('Review updated successfully.'));
    } catch (error) {
      return next(error);
    }
  },

  deleteReview: async (req, res, next) => {
    const reviewId = parseInt(req.params.id);

    try {
      const review = await ReviewsQueries.getReviewById(reviewId);
      if (!review) throw new ApiError(404, 'Review not found.');

      // Only author or admin can delete
      if (review.user_id !== req.user.id && req.user.role !== 'admin') {
        throw new ApiError(403, 'Permission denied. You cannot delete this review.');
      }

      await ReviewsQueries.deleteReview(reviewId);
      return res.status(200).json(responseHelper.success('Review deleted successfully.'));
    } catch (error) {
      return next(error);
    }
  },

  moderateReview: async (req, res, next) => {
    const reviewId = parseInt(req.params.id);
    const { comment } = req.body;

    try {
      if (req.user.role !== 'admin') {
        throw new ApiError(403, 'Only administrators can moderate reviews.');
      }

      const review = await ReviewsQueries.getReviewById(reviewId);
      if (!review) throw new ApiError(404, 'Review not found.');

      await ReviewsQueries.moderateReview(reviewId, comment || '[Censored by Moderator]');
      return res.status(200).json(responseHelper.success('Review moderated successfully.'));
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = ReviewsController;
