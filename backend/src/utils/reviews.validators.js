const Joi = require('joi');

const createReviewSchema = Joi.object({
  product_id: Joi.number().integer().positive().required().messages({
    'number.base': 'Product ID must be a number',
    'any.required': 'Product ID is required',
  }),
  rating: Joi.number().integer().min(1).max(5).required().messages({
    'number.base': 'Rating must be a number',
    'number.min': 'Rating must be at least 1 star',
    'number.max': 'Rating must not exceed 5 stars',
    'any.required': 'Rating is required',
  }),
  comment: Joi.string().allow('').optional(),
});

module.exports = {
  createReviewSchema,
};
