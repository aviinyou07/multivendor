const Joi = require('joi');

const registerCustomerSchema = Joi.object({
  name: Joi.string().min(2).max(120).required().messages({
    'string.empty': 'Name cannot be empty',
    'string.min': 'Name must be at least 2 characters long',
  }),
  email: Joi.string().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'string.empty': 'Email is required',
  }),
  phone: Joi.string().pattern(/^[0-9]{10,15}$/).required().messages({
    'string.pattern.base': 'Phone number must be between 10 and 15 digits',
    'string.empty': 'Phone number is required',
  }),
  password: Joi.string().min(6).required().messages({
    'string.min': 'Password must be at least 6 characters long',
    'string.empty': 'Password is required',
  }),
});

const registerVendorSchema = Joi.object({
  name: Joi.string().min(2).max(120).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().pattern(/^[0-9]{10,15}$/).required(),
  password: Joi.string().min(6).required(),
  business_name: Joi.string().min(2).max(255).required(),
  gst_number: Joi.string().min(15).max(15).alphanum().required().messages({
    'string.min': 'GST number must be exactly 15 alphanumeric characters',
    'string.max': 'GST number must be exactly 15 alphanumeric characters',
  }),
  pan_number: Joi.string().min(10).max(10).alphanum().required().messages({
    'string.min': 'PAN number must be exactly 10 alphanumeric characters',
    'string.max': 'PAN number must be exactly 10 alphanumeric characters',
  }),
  description: Joi.string().allow('').max(1000).optional(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  role: Joi.string().valid('customer', 'vendor', 'admin').required().messages({
    'any.only': 'Role must be one of [customer, vendor, admin]',
  }),
});

const refreshTokenSchema = Joi.object({
  refreshToken: Joi.string().required(),
});

module.exports = {
  registerCustomerSchema,
  registerVendorSchema,
  loginSchema,
  refreshTokenSchema,
};
