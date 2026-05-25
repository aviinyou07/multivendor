const Joi = require('joi');

const requestRefundSchema = Joi.object().keys({
  reason: Joi.string().min(5).max(500).required(),
  items: Joi.array().items(
    Joi.object().keys({
      order_item_id: Joi.number().integer().positive().required(),
      quantity: Joi.number().integer().positive().min(1).required(),
    })
  ).min(1).required(),
});

const moderateRefundSchema = Joi.object().keys({
  status: Joi.string().valid('approved', 'rejected').required(),
  admin_notes: Joi.string().max(500).allow('').optional(),
});

module.exports = {
  requestRefundSchema,
  moderateRefundSchema,
};
