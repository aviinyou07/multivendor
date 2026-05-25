const CouponsQueries = require('./queries/coupons.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');

const CouponsController = {
  
  listCoupons: async (req, res, next) => {
    try {
      const allCoupons = await CouponsQueries.getAllCoupons();
      
      
      if (req.user && req.user.role === 'admin') {
        return res.status(200).json(
          responseHelper.success('All system coupons resolved.', allCoupons)
        );
      }

      const activeCoupons = allCoupons.filter(c => {
        const isNotExpired = !c.expires_at || new Date(c.expires_at) > new Date();
        return c.is_active && isNotExpired;
      });

      return res.status(200).json(
        responseHelper.success('Active promotional coupons resolved.', activeCoupons)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  validateCoupon: async (req, res, next) => {
    const { code, order_amount } = req.body;

    try {
      const coupon = await CouponsQueries.findCouponByCode(code);
      if (!coupon) {
        throw new ApiError(404, `Coupon code "${code}" is invalid.`);
      }

      if (!coupon.is_active) {
        throw new ApiError(400, 'This coupon is no longer active.');
      }

      if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
        throw new ApiError(400, 'This coupon code has expired.');
      }

      if (order_amount < parseFloat(coupon.min_order_amount)) {
        throw new ApiError(400, `Minimum order amount of ${coupon.min_order_amount} is required to apply this coupon.`);
      }

      
      let discount = 0;
      if (coupon.discount_type === 'fixed') {
        discount = parseFloat(coupon.discount_value);
      } else {
        
        discount = order_amount * (parseFloat(coupon.discount_value) / 100);
        if (coupon.max_discount_amount) {
          discount = Math.min(discount, parseFloat(coupon.max_discount_amount));
        }
      }

      
      discount = Math.min(discount, order_amount);
      const finalAmount = order_amount - discount;

      return res.status(200).json(
        responseHelper.success('Coupon applied successfully.', {
          code: coupon.code,
          discount_type: coupon.discount_type,
          discount_value: parseFloat(coupon.discount_value),
          discount,
          final_amount: finalAmount,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminCreateCoupon: async (req, res, next) => {
    const { code, discount_type, discount_value, min_order_amount, max_discount_amount, expires_at } = req.body;

    try {
      const existing = await CouponsQueries.findCouponByCode(code);
      if (existing) {
        throw new ApiError(400, `A coupon with code "${code.toUpperCase()}" already exists.`);
      }

      const couponId = await CouponsQueries.createCoupon(null, {
        code,
        discount_type,
        discount_value,
        min_order_amount,
        max_discount_amount,
        expires_at,
      });

      logger.info(`Admin ID ${req.user.id} created Coupon: ${code.toUpperCase()} (${discount_type})`);

      return res.status(201).json(
        responseHelper.success('Promotional coupon created successfully.', {
          id: couponId,
          code: code.toUpperCase(),
          discount_type,
          discount_value,
          min_order_amount,
          max_discount_amount,
          expires_at,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  suggestCoupons: async (req, res, next) => {
    try {
      const cartAmount = parseFloat(req.query.cart_amount || 0);
      const allCoupons = await CouponsQueries.getAllCoupons();

      const applicable = [];
      const upcoming = [];

      for (const c of allCoupons) {
        const isNotExpired = !c.expires_at || new Date(c.expires_at) > new Date();
        if (!c.is_active || !isNotExpired) continue;

        
        if (c.max_usages !== null && c.usage_count >= c.max_usages) continue;

        
        if (req.user) {
          const usages = await CouponsQueries.findUserCouponUsage(req.user.id, c.id);
          if (usages.length > 0) continue;
        }

        const minReq = parseFloat(c.min_order_amount);
        const couponDetails = {
          id: c.id,
          code: c.code,
          discount_type: c.discount_type,
          discount_value: parseFloat(c.discount_value),
          min_order_amount: minReq,
          max_discount_amount: c.max_discount_amount ? parseFloat(c.max_discount_amount) : null,
          expires_at: c.expires_at,
        };

        if (cartAmount >= minReq) {
          applicable.push(couponDetails);
        } else {
          upcoming.push({
            ...couponDetails,
            amount_needed: minReq - cartAmount,
          });
        }
      }

      return res.status(200).json(
        responseHelper.success('Coupon suggestions resolved.', {
          applicable,
          upcoming,
        })
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = CouponsController;
