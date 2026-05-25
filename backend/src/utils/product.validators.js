const Joi = require('joi');

const createProductSchema = Joi.object({
  name: Joi.string().min(3).max(255).required(),
  category_id: Joi.number().integer().required(),
  short_description: Joi.string().allow('').max(1000).optional(),
  description: Joi.string().allow('').max(10000).optional(),
  brand: Joi.string().allow('').max(120).optional(),
  sku: Joi.string().alphanum().min(3).max(120).required(),
  base_price: Joi.number().positive().required(),
  sale_price: Joi.number().positive().less(Joi.ref('base_price')).required().messages({
    'number.less': 'Sale price must be strictly less than the base price',
  }),
  status: Joi.string().valid('draft', 'active', 'inactive').default('draft'),
  is_featured: Joi.boolean().default(false),
  variants: Joi.array()
    .items(
      Joi.object({
        variant_name: Joi.string().min(2).max(255).required(),
        sku: Joi.string().alphanum().min(3).max(120).required(),
        price: Joi.number().positive().required(),
        sale_price: Joi.number().positive().less(Joi.ref('price')).required().messages({
          'number.less': 'Variant sale price must be less than variant base price',
        }),
        stock: Joi.number().integer().min(0).default(0),
        weight: Joi.number().positive().optional(),
        image_url: Joi.string().uri().allow('').optional(),
        attributes: Joi.array()
          .items(
            Joi.object({
              attribute_name: Joi.string().min(1).max(100).required(),
              attribute_value: Joi.string().min(1).max(100).required(),
            })
          )
          .optional(),
      })
    )
    .min(1)
    .required()
    .messages({
      'array.min': 'A product must have at least one variant configuration.',
    }),
  images: Joi.array()
    .items(
      Joi.object({
        image_url: Joi.string().uri().required(),
        sort_order: Joi.number().integer().default(0),
      })
    )
    .optional(),
});

const updateProductSchema = Joi.object({
  name: Joi.string().min(3).max(255).optional(),
  category_id: Joi.number().integer().optional(),
  short_description: Joi.string().allow('').max(1000).optional(),
  description: Joi.string().allow('').max(10000).optional(),
  brand: Joi.string().allow('').max(120).optional(),
  sku: Joi.string().alphanum().min(3).max(120).optional(),
  base_price: Joi.number().positive().optional(),
  sale_price: Joi.number().positive().optional(),
  status: Joi.string().valid('draft', 'active', 'inactive').optional(),
  is_featured: Joi.boolean().optional(),
});

const productQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  category: Joi.string().max(255).optional(),
  brand: Joi.string().max(120).optional(),
  search: Joi.string().allow('').max(255).optional(),
  sortBy: Joi.string().valid('price_asc', 'price_desc', 'newest').default('newest'),
  minPrice: Joi.number().positive().optional(),
  maxPrice: Joi.number().positive().optional(),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  productQuerySchema,
};
