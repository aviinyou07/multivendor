const RankingEngine = require('./ranking.engine');
const RankingQueries = require('./queries/ranking.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const RankingController = {
  recomputeAll: async (req, res, next) => {
    try {
      const result = await RankingEngine.recomputeAllRankScores();
      return res.status(200).json(
        responseHelper.success('Full marketplace rank recompute completed.', result)
      );
    } catch (error) {
      return next(error);
    }
  },

  recomputeProduct: async (req, res, next) => {
    try {
      const productId = parseInt(req.params.id);
      const score = await RankingEngine.recomputeProductRank(productId);
      if (score === null) {
        throw new ApiError(404, 'Product not found or not eligible for ranking.');
      }
      return res.status(200).json(
        responseHelper.success('Product rank score recomputed.', { productId, finalRankScore: score })
      );
    } catch (error) {
      return next(error);
    }
  },

  getProductScore: async (req, res, next) => {
    try {
      const score = await RankingQueries.getProductRankScore(parseInt(req.params.id));
      if (!score) {
        throw new ApiError(404, 'No rank score found for this product.');
      }
      return res.status(200).json(
        responseHelper.success('Product rank score breakdown.', score)
      );
    } catch (error) {
      return next(error);
    }
  },

  getLeaderboard: async (req, res, next) => {
    try {
      const limit = Math.min(parseInt(req.query.limit) || 50, 200);
      const products = await RankingQueries.getTopRankedProducts(limit);
      return res.status(200).json(
        responseHelper.success('Marketplace ranking leaderboard.', products)
      );
    } catch (error) {
      return next(error);
    }
  },

  getConfig: async (req, res, next) => {
    try {
      return res.status(200).json(
        responseHelper.success('Current ranking engine configuration.', {
          weights: RankingEngine.WEIGHTS,
          description: {
            organic:      'Sales velocity + recency + featured status',
            subscription: 'Vendor subscription visibility_weight from the active plan record',
            adBid:        'Highest active sponsored campaign bid normalized for ranking',
            ctr:          'Click-through rate (clicks / impressions)',
            conversion:   'Conversion rate (orders / clicks)',
            vendorRating: 'Avg vendor rating / 5.0',
            delivery:     'Vendor delivery performance score / 100',
          },
        })
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = RankingController;
