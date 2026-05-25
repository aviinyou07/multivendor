const CategoryQueries = require('./queries/category.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const buildCategoryTree = (categories) => {
  const lookup = new Map();
  categories.forEach((category) => {
    lookup.set(category.id, { ...category, children: [] });
  });

  const tree = [];
  lookup.forEach((category) => {
    if (category.parent_id && lookup.has(category.parent_id)) {
      lookup.get(category.parent_id).children.push(category);
    } else {
      tree.push(category);
    }
  });
  return tree;
};

const generateSlug = (name) => {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/(^-|-$)/g, '');
};

const CategoryController = {
  listCategories: async (req, res, next) => {
    try {
      const categories = await CategoryQueries.listActiveCategories();
      return res.status(200).json(
        responseHelper.success('Categories loaded successfully.', categories)
      );
    } catch (error) {
      return next(error);
    }
  },

  getCategoryTree: async (req, res, next) => {
    try {
      const categories = await CategoryQueries.listCategories();
      return res.status(200).json(
        responseHelper.success('Category tree retrieved successfully.', buildCategoryTree(categories))
      );
    } catch (error) {
      return next(error);
    }
  },

  getCategoryDetail: async (req, res, next) => {
    try {
      const categoryId = parseInt(req.params.id, 10);
      const category = await CategoryQueries.findCategoryById(categoryId);
      if (!category) {
        throw new ApiError(404, 'Category not found.');
      }
      return res.status(200).json(
        responseHelper.success('Category details retrieved successfully.', category)
      );
    } catch (error) {
      return next(error);
    }
  },

  createCategory: async (req, res, next) => {
    try {
      const { name, slug, parent_id, description, is_active } = req.body;
      const finalSlug = slug ? slug : generateSlug(name);
      const existing = await CategoryQueries.findCategoryBySlug(finalSlug);
      if (existing) {
        throw new ApiError(400, 'Category slug already exists. Please choose a unique name.');
      }
      const categoryId = await CategoryQueries.createCategory({
        name,
        slug: finalSlug,
        parentId: parent_id || null,
        description,
        isActive: is_active !== undefined ? is_active : true,
      });
      return res.status(201).json(
        responseHelper.success('Category created successfully.', { categoryId })
      );
    } catch (error) {
      return next(error);
    }
  },

  updateCategory: async (req, res, next) => {
    try {
      const categoryId = parseInt(req.params.id, 10);
      const category = await CategoryQueries.findCategoryById(categoryId);
      if (!category) {
        throw new ApiError(404, 'Category not found.');
      }
      const { name, slug, parent_id, description, is_active } = req.body;
      const finalSlug = slug || (name ? generateSlug(name) : category.slug);
      if (finalSlug !== category.slug) {
        const existing = await CategoryQueries.findCategoryBySlug(finalSlug);
        if (existing && existing.id !== categoryId) {
          throw new ApiError(400, 'Category slug already exists. Please choose a unique name.');
        }
      }
      await CategoryQueries.updateCategory(categoryId, {
        name,
        slug: finalSlug,
        parentId: parent_id === undefined ? category.parent_id : parent_id,
        description,
        isActive: is_active,
      });
      return res.status(200).json(
        responseHelper.success('Category updated successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  deleteCategory: async (req, res, next) => {
    try {
      const categoryId = parseInt(req.params.id, 10);
      const category = await CategoryQueries.findCategoryById(categoryId);
      if (!category) {
        throw new ApiError(404, 'Category not found.');
      }
      await CategoryQueries.deleteCategory(categoryId);
      return res.status(200).json(
        responseHelper.success('Category deleted successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = CategoryController;
