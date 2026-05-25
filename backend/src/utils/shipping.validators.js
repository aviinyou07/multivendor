const Joi = require('joi');

const dispatchOrderSchema = Joi.object().keys({
  courier_name: Joi.string().max(120).default('Monolith Express'),
  awb_number: Joi.string().max(100).allow('').optional(),
  estimated_delivery_date: Joi.date().iso().optional(),
});

const updateShipmentStatusSchema = Joi.object().keys({
  status: Joi.string().valid(
    'pending',
    'label_created',
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'failed'
  ).required(),
  remarks: Joi.string().max(500).allow('').optional(),
  location: Joi.string().max(255).allow('').optional(),
});

module.exports = {
  dispatchOrderSchema,
  updateShipmentStatusSchema,
};
