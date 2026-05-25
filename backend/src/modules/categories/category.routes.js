const express = require('express');
const CategoryController = require('./category.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const validate = require('../../middlewares/validate.middleware');
const {
  createCategorySchema,
  updateCategorySchema,
} = require('../../utils/category.validators');

const router = express.Router();


router.get('/', CategoryController.listCategories);
router.get('/tree', CategoryController.getCategoryTree);
router.get('/:id', CategoryController.getCategoryDetail);


router.post(
  '/',
  auth,
  allowRoles('admin'),
  validate(createCategorySchema),
  CategoryController.createCategory
);
router.put(
  '/:id',
  auth,
  allowRoles('admin'),
  validate(updateCategorySchema),
  CategoryController.updateCategory
);
router.delete(
  '/:id',
  auth,
  allowRoles('admin'),
  CategoryController.deleteCategory
);

module.exports = router;
