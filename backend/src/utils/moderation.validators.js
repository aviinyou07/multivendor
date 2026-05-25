const Joi = require('joi');

const moderateProductSchema = Joi.object().keys({
  status: Joi.string()
    .valid('pending_approval', 'approved', 'rejected', 'blocked')
    .required(),
  moderation_notes: Joi.string().max(1000).allow('').optional(),
});

module.exports = { moderateProductSchema };
