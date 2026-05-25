const Joi = require('joi');

const placeOrderSchema = Joi.object({
  address_id: Joi.number().integer().positive().required().messages({
    'number.base': 'Shipping address ID must be a number',
    'any.required': 'Shipping address ID is required',
  }),
  payment_method: Joi.string().valid('COD', 'Razorpay').default('COD').messages({
    'any.only': 'Payment method must be one of [COD, Razorpay]',
  }),
  coupon_code: Joi.string().alphanum().allow(null, '').optional(),
});

const addressSchema = Joi.object({
  full_name: Joi.string().min(2).max(120).required(),
  phone: Joi.string().pattern(/^[0-9]{10,15}$/).required().messages({
    'string.pattern.base': 'Phone number must be between 10 and 15 digits',
  }),
  address_line1: Joi.string().min(5).max(255).required(),
  address_line2: Joi.string().allow('').max(255).optional(),
  landmark: Joi.string().allow('').max(255).optional(),
  city: Joi.string().min(2).max(120).required(),
  state: Joi.string().min(2).max(120).required(),
  pincode: Joi.string().pattern(/^[0-9]{5,10}$/).required().messages({
    'string.pattern.base': 'Pincode must be between 5 and 10 digits',
  }),
  country: Joi.string().min(2).max(120).default('India'),
});

module.exports = {
  placeOrderSchema,
  addressSchema,
};
