const Joi = require('joi');

const addToCartSchema = Joi.object({
  product_variant_id: Joi.number().integer().positive().required().messages({
    'number.base': 'Product variant ID must be a number',
    'any.required': 'Product variant ID is required',
  }),
  quantity: Joi.number().integer().positive().default(1).messages({
    'number.positive': 'Quantity must be at least 1',
  }),
});

const updateCartItemSchema = Joi.object({
  quantity: Joi.number().integer().positive().required().messages({
    'number.positive': 'Quantity must be at least 1',
    'any.required': 'Quantity is required',
  }),
});

module.exports = {
  addToCartSchema,
  updateCartItemSchema,
};
