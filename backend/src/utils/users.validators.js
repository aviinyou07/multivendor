const Joi = require('joi');

const updateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(120).required().messages({
    'string.empty': 'Name cannot be empty',
  }),
  email: Joi.string().email().required().messages({
    'string.email': 'Please enter a valid email address',
  }),
  phone: Joi.string().pattern(/^[0-9]{10,15}$/).required().messages({
    'string.pattern.base': 'Phone number must be between 10 and 15 digits',
  }),
});

const updatePasswordSchema = Joi.object({
  old_password: Joi.string().required().messages({
    'string.empty': 'Current password is required',
  }),
  new_password: Joi.string().min(6).required().messages({
    'string.min': 'New password must be at least 6 characters long',
    'string.empty': 'New password is required',
  }),
});

module.exports = {
  updateProfileSchema,
  updatePasswordSchema,
};
