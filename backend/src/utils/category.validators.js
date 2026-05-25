const Joi = require('joi');

const slugValidator = Joi.string()
  .trim()
  .lowercase()
  .pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(255)
  .optional();

const createCategorySchema = Joi.object({
  name: Joi.string().trim().min(3).max(120).required(),
  slug: slugValidator,
  parent_id: Joi.number().integer().positive().optional().allow(null),
  description: Joi.string().trim().max(500).optional().allow('', null),
  is_active: Joi.boolean().optional(),
});

const updateCategorySchema = Joi.object({
  name: Joi.string().trim().min(3).max(120).optional(),
  slug: slugValidator,
  parent_id: Joi.number().integer().positive().optional().allow(null),
  description: Joi.string().trim().max(500).optional().allow('', null),
  is_active: Joi.boolean().optional(),
}).min(1);

module.exports = {
  createCategorySchema,
  updateCategorySchema,
};
