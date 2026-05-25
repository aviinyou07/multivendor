const Joi = require('joi');

const createCouponSchema = Joi.object({
  code: Joi.string().alphanum().min(3).max(20).uppercase().required().messages({
    'string.empty': 'Coupon code is required',
    'string.min': 'Coupon code must be at least 3 characters',
    'string.max': 'Coupon code must not exceed 20 characters',
  }),
  discount_type: Joi.string().valid('percentage', 'fixed').required().messages({
    'any.only': 'Discount type must be either percentage or fixed',
  }),
  discount_value: Joi.number().positive().required().messages({
    'number.positive': 'Discount value must be a positive number',
  }),
  min_order_amount: Joi.number().min(0).default(0),
  max_discount_amount: Joi.number().positive().optional(),
  expires_at: Joi.date().greater('now').optional().messages({
    'date.greater': 'Expiration date must be in the future',
  }),
});

const validateCouponSchema = Joi.object({
  code: Joi.string().alphanum().uppercase().required().messages({
    'string.empty': 'Coupon code is required',
  }),
  order_amount: Joi.number().positive().required().messages({
    'number.positive': 'Order amount must be a positive number',
  }),
});

module.exports = {
  createCouponSchema,
  validateCouponSchema,
};
