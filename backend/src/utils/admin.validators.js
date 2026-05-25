const Joi = require('joi');

const rejectVendorSchema = Joi.object({
  reason: Joi.string().min(5).max(255).required().messages({
    'string.empty': 'Rejection reason cannot be empty',
    'string.min': 'Rejection reason must be at least 5 characters long',
    'any.required': 'Rejection reason is required',
  }),
});

module.exports = {
  rejectVendorSchema,
};
