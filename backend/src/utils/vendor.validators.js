const Joi = require('joi');

const updateOrderStatusSchema = Joi.object({
  order_status: Joi.string().valid('confirmed', 'packed', 'shipped', 'delivered', 'cancelled').required().messages({
    'any.only': 'Order status must be one of [confirmed, packed, shipped, delivered, cancelled]',
    'any.required': 'Order status is required',
  }),
});

module.exports = {
  updateOrderStatusSchema,
};
