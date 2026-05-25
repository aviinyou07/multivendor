const express = require('express');
const ProductController = require('./product.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  createProductSchema,
  updateProductSchema,
  productQuerySchema,
} = require('../../utils/product.validators');

const router = express.Router();




router.get(
  '/products/autocomplete',
  ProductController.getAutocompleteSuggestions
);


router.get(
  '/products/trending',
  ProductController.getTrendingProducts
);


router.get(
  '/products/compare',
  ProductController.compareProducts
);


router.get(
  '/products/recommendations',
  auth,
  allowRoles('customer'),
  ProductController.getPersonalizedRecommendations
);


router.get(
  '/products/recently-viewed',
  auth,
  allowRoles('customer'),
  ProductController.getRecentlyViewed
);


router.get(
  '/products',
  validate(productQuerySchema, 'query'),
  ProductController.listProducts
);


router.get(
  '/products/:slug/related',
  ProductController.getRelatedProducts
);


router.get(
  '/products/:slug/frequently-bought-together',
  ProductController.getFrequentlyBoughtTogether
);


router.get(
  '/products/:slug',
  ProductController.getProductDetail
);


router.get(
  '/products/:slug/variants/:variantId',
  ProductController.getVariantDetail
);


router.post(
  '/products/search/log-query',
  ProductController.logSearchQuery
);





router.get(
  '/vendor/products',
  auth,
  allowRoles('vendor'),
  ProductController.listVendorProducts
);


router.post(
  '/vendor/products',
  auth,
  allowRoles('vendor'),
  validate(createProductSchema),
  ProductController.createProduct
);


router.put(
  '/vendor/products/:id',
  auth,
  allowRoles('vendor'),
  validate(updateProductSchema),
  ProductController.updateProduct
);


router.delete(
  '/vendor/products/:id',
  auth,
  allowRoles('vendor'),
  ProductController.deleteProduct
);

module.exports = router;
