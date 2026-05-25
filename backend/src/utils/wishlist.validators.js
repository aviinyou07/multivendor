const Joi = require('joi');

const addToWishlistSchema = Joi.object({
  product_id: Joi.number().integer().positive().required().messages({
    'number.base': 'Product ID must be a number',
    'any.required': 'Product ID is required',
  }),
});

module.exports = {
  addToWishlistSchema,
};
