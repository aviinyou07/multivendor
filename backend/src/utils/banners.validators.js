const Joi = require('joi');

const createBannerSchema = Joi.object({
  title: Joi.string().min(3).max(100).required().messages({
    'string.empty': 'Banner title is required',
    'string.min': 'Banner title must be at least 3 characters',
    'string.max': 'Banner title must not exceed 100 characters',
  }),
  image_url: Joi.string().uri().required().messages({
    'string.empty': 'Banner image URL is required',
    'string.uri': 'Banner image URL must be a valid URI format',
  }),
  redirect_url: Joi.string().uri().optional().allow('').messages({
    'string.uri': 'Redirect URL must be a valid URI format',
  }),
});

module.exports = {
  createBannerSchema,
};
