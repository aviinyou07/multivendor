const { pool } = require('../../config/db');
const ProductQueries = require('./queries/product.queries');
const RankingQueries = require('../ranking/queries/ranking.queries');
const SubscriptionQueries = require('../subscriptions/queries/subscription.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');


const generateSlug = (name) => {
  return `${name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '') // remove non-alphanumeric except space/dash
    .replace(/[\s_]+/g, '-')     // replace spaces with dash
    .replace(/-+/g, '-')         // collapse multiple dashes
    .replace(/(^-|-$)/g, '')}-${Date.now()}`; 
};

const ProductController = {
  
  listProducts: async (req, res, next) => {
    try {
      const { page = 1, limit = 10, category, brand, search, sortBy, minPrice, maxPrice, inStock, minRating } = req.query;
      
      const offset = (parseInt(page) - 1) * parseInt(limit);
      const limitVal = parseInt(limit);

      const filters = { category, brand, search, sortBy, minPrice, maxPrice, inStock, minRating };

      
      const total = await ProductQueries.countProducts(filters);
      const rows = await ProductQueries.searchProducts(filters, limitVal, offset);

      
      const enrichedRows = await Promise.all(
        rows.map(async (row) => {
          const badges = await ProductQueries.computeProductBadges(row);
          return {
            ...row,
            badges,
          };
        })
      );

      const totalPages = Math.ceil(total / limitVal);

      const pagination = {
        totalItems: total,
        itemsPerPage: limitVal,
        currentPage: parseInt(page),
        totalPages,
      };

      return res.status(200).json(
        responseHelper.success('Products fetched successfully.', enrichedRows, pagination)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getProductDetail: async (req, res, next) => {
    const { slug } = req.params;

    try {
      
      const product = await ProductQueries.findProductBySlug(slug);
      if (!product) {
        throw new ApiError(404, 'Product not found or currently unavailable.');
      }

      
      const variants = await ProductQueries.findProductVariants(product.id);

      
      const detailedVariants = await Promise.all(
        variants.map(async (variant) => {
          const attributes = await ProductQueries.findVariantAttributes(variant.id);
          return {
            ...variant,
            attributes,
          };
        })
      );

      
      const images = await ProductQueries.findProductImages(product.id);

      
      const badges = await ProductQueries.computeProductBadges(product);

      
      if (req.headers.authorization) {
        try {
          const jwt = require('jsonwebtoken');
          const token = req.headers.authorization.split(' ')[1];
          const decoded = jwt.decode(token);
          if (decoded && decoded.id) {
            await ProductQueries.saveRecentlyViewed(decoded.id, product.id).catch(() => {});
          }
        } catch (jwtErr) {
          
        }
      }

      
      RankingQueries.recordClick(product.id).catch(() => {});

      return res.status(200).json(
        responseHelper.success('Product details resolved successfully.', {
          ...product,
          variants: detailedVariants,
          images,
          badges,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listVendorProducts: async (req, res, next) => {
    try {
      const vendor = await ProductQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      }

      if (vendor.status !== 'approved') {
        throw new ApiError(403, `Access denied. Your vendor profile is currently ${vendor.status}.`);
      }

      const products = await ProductQueries.findVendorProducts(vendor.id);
      const enriched = await Promise.all(
        products.map(async (p) => {
          const badges = await ProductQueries.computeProductBadges(p);
          return { ...p, badges };
        })
      );

      return res.status(200).json(
        responseHelper.success('Vendor product catalog resolved.', enriched)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  createProduct: async (req, res, next) => {
    const { name, category_id, short_description, description, brand, sku, base_price, sale_price, status, is_featured, variants, images } = req.body;
    const connection = await pool.getConnection();

    try {
      
      const vendor = await ProductQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Forbidden. Vendor profile not found.');
      }

      if (vendor.status !== 'approved') {
        throw new ApiError(403, `Access denied. Your vendor status is currently "${vendor.status}".`);
      }

      const [{ plan }, currentProductCount] = await Promise.all([
        SubscriptionQueries.getVendorEffectivePlan(vendor.id),
        ProductQueries.countVendorActiveProducts(vendor.id),
      ]);

      if (plan && currentProductCount >= plan.max_products) {
        throw new ApiError(
          403,
          `Your ${plan.display_name} plan allows up to ${plan.max_products} products. Upgrade your subscription to add more listings.`
        );
      }

      
      const existingProductSku = await ProductQueries.findProductBySku(sku);
      if (existingProductSku) {
        throw new ApiError(400, `A product with the SKU "${sku}" already exists.`);
      }

      
      for (const variant of variants) {
        const existingVariantSku = await ProductQueries.findVariantBySku(variant.sku);
        if (existingVariantSku) {
          throw new ApiError(400, `A product variant with the SKU "${variant.sku}" already exists.`);
        }
      }

      const slug = generateSlug(name);

      
      await connection.beginTransaction();

      const productId = await ProductQueries.insertProduct(connection, {
        vendorId: vendor.id,
        categoryId: category_id,
        name,
        slug,
        shortDescription: short_description,
        description,
        brand,
        sku,
        basePrice: base_price,
        salePrice: sale_price,
        status: status || 'draft',
        barcode: req.body.barcode || null,
        tags: req.body.tags || null,
        specifications: req.body.specifications || null,
        metaTitle: req.body.meta_title || null,
        metaDescription: req.body.meta_description || null,
        lowStockThreshold: req.body.low_stock_threshold || 5,
      });

      
      for (const variant of variants) {
        const variantId = await ProductQueries.insertVariant(connection, {
          productId,
          variantName: variant.variant_name,
          sku: variant.sku,
          price: variant.price,
          salePrice: variant.sale_price,
          stock: variant.stock || 0,
          weight: variant.weight || null,
          imageUrl: variant.image_url || null,
        });

        
        if (variant.attributes && Array.isArray(variant.attributes)) {
          for (const attr of variant.attributes) {
            await ProductQueries.insertAttribute(connection, {
              variantId,
              attributeName: attr.attribute_name,
              attributeValue: attr.attribute_value,
            });
          }
        }
      }

      
      if (images && Array.isArray(images)) {
        for (const img of images) {
          await ProductQueries.insertImage(connection, {
            productId,
            imageUrl: img.image_url,
            sortOrder: img.sort_order || 0,
          });
        }
      }

      await connection.commit();

      
      RankingQueries.initProductRankScore(productId).catch(() => {});

      logger.info(`Product created successfully: ID ${productId}, Slug ${slug}`);

      return res.status(201).json(
        responseHelper.success('Product and all variants created successfully.', {
          id: productId,
          name,
          slug,
          sku,
          status: status || 'draft',
          plan: plan ? {
            name: plan.name,
            display_name: plan.display_name,
            max_products: plan.max_products,
          } : null,
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  updateProduct: async (req, res, next) => {
    const productId = parseInt(req.params.id);
    const updates = req.body;
    const connection = await pool.getConnection();

    try {
      
      const isOwner = await ProductQueries.verifyProductOwnership(productId, req.user.id);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. You do not own this product.');
      }

      
      await connection.beginTransaction();
      const updateFields = {};
      const allowedFields = [
        'name', 'category_id', 'short_description', 'description', 
        'brand', 'base_price', 'sale_price', 'status', 'is_featured'
      ];
      for (const key of allowedFields) {
        if (updates[key] !== undefined) {
          updateFields[key] = updates[key];
        }
      }

      await ProductQueries.updateProductBase(connection, productId, updateFields);

      await connection.commit();

      logger.info(`Product updated successfully: ID ${productId}`);

      return res.status(200).json(
        responseHelper.success('Product updated successfully.', { id: productId })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  deleteProduct: async (req, res, next) => {
    const productId = parseInt(req.params.id);

    try {
      
      const isOwner = await ProductQueries.verifyProductOwnership(productId, req.user.id);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. You do not own this product.');
      }

      
      await ProductQueries.updateProductStatus(null, productId, 'inactive');

      logger.info(`Product soft deleted (marked inactive): ID ${productId}`);

      return res.status(200).json(
        responseHelper.success('Product deleted successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getRelatedProducts: async (req, res, next) => {
    try {
      const slug = req.params.slug;
      const product = await ProductQueries.findProductBySlug(slug);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }
      const limit = req.query.limit ? parseInt(req.query.limit) : 4;
      const related = await ProductQueries.getRelatedProducts(product.id, product.category_id, limit);
      const enriched = await Promise.all(related.map(async r => {
        const badges = await ProductQueries.computeProductBadges(r);
        return { ...r, badges };
      }));
      return res.status(200).json(responseHelper.success('Related products fetched.', enriched));
    } catch (e) {
      return next(e);
    }
  },

  
  getFrequentlyBoughtTogether: async (req, res, next) => {
    try {
      const slug = req.params.slug;
      const product = await ProductQueries.findProductBySlug(slug);
      if (!product) {
        throw new ApiError(404, 'Product not found.');
      }
      const limit = req.query.limit ? parseInt(req.query.limit) : 3;
      const correlated = await ProductQueries.getFrequentlyBoughtTogether(product.id, limit);
      const enriched = await Promise.all(correlated.map(async r => {
        const badges = await ProductQueries.computeProductBadges(r);
        return { ...r, badges };
      }));
      return res.status(200).json(responseHelper.success('Frequently bought together resolved.', enriched));
    } catch (e) {
      return next(e);
    }
  },

  
  getTrendingProducts: async (req, res, next) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit) : 10;
      const trending = await ProductQueries.getTrendingProducts(limit);
      const enriched = await Promise.all(trending.map(async r => {
        const badges = await ProductQueries.computeProductBadges(r);
        return { ...r, badges };
      }));
      return res.status(200).json(responseHelper.success('Trending products fetched.', enriched));
    } catch (e) {
      return next(e);
    }
  },

  
  getRecentlyViewed: async (req, res, next) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit) : 8;
      const items = await ProductQueries.getRecentlyViewed(req.user.id, limit);
      const enriched = await Promise.all(items.map(async r => {
        const badges = await ProductQueries.computeProductBadges(r);
        return { ...r, badges };
      }));
      return res.status(200).json(responseHelper.success('Recently viewed products resolved.', enriched));
    } catch (e) {
      return next(e);
    }
  },

  
  getAutocompleteSuggestions: async (req, res, next) => {
    try {
      const q = req.query.q || '';
      const limit = req.query.limit ? parseInt(req.query.limit) : 5;
      const suggestions = await ProductQueries.getAutocompleteSuggestions(q, limit);
      return res.status(200).json(responseHelper.success('Search autocomplete list suggested.', suggestions));
    } catch (e) {
      return next(e);
    }
  },

  
  getPersonalizedRecommendations: async (req, res, next) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit) : 6;
      
      const rows = await ProductQueries.getPersonalizedRecommendations(req.user.id, limit);

      let recommendations = rows;
      if (recommendations.length === 0) {
        
        recommendations = await ProductQueries.getTrendingProducts(limit);
      }

      const enriched = await Promise.all(recommendations.map(async r => {
        const badges = await ProductQueries.computeProductBadges(r);
        return { ...r, badges };
      }));

      return res.status(200).json(responseHelper.success('Personalized recommendation decks suggested.', enriched));
    } catch (e) {
      return next(e);
    }
  },

  
  compareProducts: async (req, res, next) => {
    try {
      const ids = req.query.ids ? req.query.ids.split(',').map(Number).filter(Boolean) : [];
      if (ids.length === 0) {
        throw new ApiError(400, 'Compare list must specify at least one product ID.');
      }
      const products = await ProductQueries.getProductsByIds(ids);
      const detailed = await Promise.all(products.map(async p => {
        const variants = await ProductQueries.findProductVariants(p.id);
        const images = await ProductQueries.findProductImages(p.id);
        const badges = await ProductQueries.computeProductBadges(p);
        return {
          ...p,
          variants,
          images,
          badges,
        };
      }));
      return res.status(200).json(responseHelper.success('Product comparison resolved.', detailed));
    } catch (e) {
      return next(e);
    }
  },

  
  getVariantDetail: async (req, res, next) => {
    try {
      const { slug, variantId } = req.params;
      const product = await ProductQueries.findProductIdBySlug(slug);
      if (!product) {
        throw new ApiError(404, 'Product not found or unavailable.');
      }
      const variant = await ProductQueries.findVariantByIdAndProductId(variantId, product.id);
      if (!variant) {
        throw new ApiError(404, 'Variant not found for the specified product.');
      }
      const attributes = await ProductQueries.findAttributesByVariantId(variant.id);
      return res.status(200).json(
        responseHelper.success('Product variant details resolved.', {
          ...variant,
          attributes,
        })
      );
    } catch (e) {
      return next(e);
    }
  },

  
  logSearchQuery: async (req, res, next) => {
    try {
      const { query } = req.body;
      if (!query || typeof query !== 'string' || !query.trim()) {
        throw new ApiError(400, 'Search query text is required.');
      }
      const normalizedQuery = query.toLowerCase().trim();
      await ProductQueries.logSearchQuery(normalizedQuery);
      return res.status(200).json(responseHelper.success('Search query logged successfully.'));
    } catch (e) {
      return next(e);
    }
  },
};

module.exports = ProductController;

