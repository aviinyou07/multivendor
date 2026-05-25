const SubscriptionQueries = require('./queries/subscription.queries');
const VendorQueries = require('../vendors/queries/vendor.queries');
const AdminQueries = require('../admin/queries/admin.queries');
const RankingEngine = require('../ranking/ranking.engine');
const { pool } = require('../../config/db');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');

const SubscriptionController = {
  
  listPlans: async (req, res, next) => {
    try {
      const plans = await SubscriptionQueries.getActivePlans();
      return res.status(200).json(
        responseHelper.success('Subscription plans retrieved successfully.', plans)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminListPlans: async (req, res, next) => {
    try {
      const plans = await SubscriptionQueries.getAllPlans();
      return res.status(200).json(
        responseHelper.success('All subscription plans retrieved successfully.', plans)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getMySubscription: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const subscription = await SubscriptionQueries.getActiveVendorSubscription(vendor.id);
      const history = await SubscriptionQueries.getVendorSubscriptionHistory(vendor.id);

      
      if (!subscription) {
        const freePlan = await SubscriptionQueries.getPlanByName('free');
        return res.status(200).json(
          responseHelper.success('No active paid subscription. Currently on Free tier.', {
            active: null,
            currentTier: freePlan,
            history,
          })
        );
      }

      return res.status(200).json(
        responseHelper.success('Vendor subscription retrieved.', {
          active: subscription,
          history,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  subscribeToPlan: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');
      if (vendor.status !== 'approved') {
        throw new ApiError(403, `Vendor account must be approved to subscribe. Current status: ${vendor.status}`);
      }

      const { plan_id, months = 1 } = req.body;
      if (!plan_id) throw new ApiError(400, 'plan_id is required.');
      if (months < 1 || months > 12) throw new ApiError(400, 'months must be between 1 and 12.');

      const plan = await SubscriptionQueries.getPlanById(plan_id);
      if (!plan || !plan.is_active) throw new ApiError(404, 'Subscription plan not found or inactive.');
      if (plan.name === 'free') throw new ApiError(400, 'Free tier is applied automatically. Select a paid plan.');

      
      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + months);

      const subscriptionId = await SubscriptionQueries.subscribeVendor(connection, {
        vendorId: vendor.id,
        planId: plan_id,
        expiresAt,
        assignedByAdmin: false,
      });

      await connection.commit();

      
      RankingEngine.updateVendorSubscriptionBoost(vendor.id).catch(() => {});

      logger.info(`Vendor ${vendor.id} subscribed to ${plan.name} plan for ${months} months`);

      return res.status(201).json(
        responseHelper.success(`Successfully subscribed to ${plan.display_name} plan.`, {
          subscriptionId,
          plan: plan.display_name,
          expiresAt,
          visibilityBoost: plan.visibility_weight,
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  cancelMySubscription: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const cancelled = await SubscriptionQueries.cancelVendorSubscription(vendor.id);
      if (!cancelled) throw new ApiError(400, 'No active subscription found to cancel.');

      
      RankingEngine.updateVendorSubscriptionBoost(vendor.id).catch(() => {});

      logger.info(`Vendor ${vendor.id} cancelled their subscription`);
      return res.status(200).json(
        responseHelper.success('Subscription cancelled successfully. Reverted to Free tier.')
      );
    } catch (error) {
      return next(error);
    }
  },

  

  
  adminListSubscriptions: async (req, res, next) => {
    try {
      const { status } = req.query;
      const subscriptions = await SubscriptionQueries.getAllVendorSubscriptions({ status: status || null });
      return res.status(200).json(
        responseHelper.success('Vendor subscription list retrieved.', subscriptions)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminAssignPlan: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const { vendor_id, plan_id, months = 1 } = req.body;
      if (!vendor_id || !plan_id) throw new ApiError(400, 'vendor_id and plan_id are required.');

      const vendor = await VendorQueries.findVendorById(vendor_id);
      if (!vendor) throw new ApiError(404, 'Vendor not found.');

      const plan = await SubscriptionQueries.getPlanById(plan_id);
      if (!plan || !plan.is_active) throw new ApiError(404, 'Plan not found or inactive.');

      const expiresAt = new Date();
      expiresAt.setMonth(expiresAt.getMonth() + months);

      const subscriptionId = await SubscriptionQueries.subscribeVendor(connection, {
        vendorId: vendor_id,
        planId: plan_id,
        expiresAt,
        assignedByAdmin: true,
      });

      await AdminQueries.logAdminActivity(connection, {
        adminId: req.user.id,
        action: 'SUBSCRIPTION_ASSIGNED',
        targetType: 'vendor',
        targetId: vendor_id,
        description: `Admin assigned ${plan.display_name} plan to vendor "${vendor.business_name}" for ${months} month(s)`,
      });

      await connection.commit();

      
      RankingEngine.updateVendorSubscriptionBoost(vendor_id).catch(() => {});

      logger.info(`Admin ${req.user.id} assigned ${plan.name} to vendor ${vendor_id}`);
      return res.status(201).json(
        responseHelper.success(`${plan.display_name} plan assigned to ${vendor.business_name}.`, {
          subscriptionId,
          vendorId: vendor_id,
          plan: plan.display_name,
          expiresAt,
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },

  
  adminUpdatePlan: async (req, res, next) => {
    try {
      const { name } = req.params; 
      const plan = await SubscriptionQueries.getPlanByName(name);
      if (!plan) throw new ApiError(404, `Plan "${name}" not found.`);

      await SubscriptionQueries.upsertPlan({
        name,
        displayName: req.body.display_name ?? plan.display_name,
        priceMonthly: req.body.price_monthly ?? plan.price_monthly,
        maxProducts: req.body.max_products ?? plan.max_products,
        visibilityWeight: req.body.visibility_weight ?? plan.visibility_weight,
        analyticsAccess: req.body.analytics_access ?? plan.analytics_access,
        homepageBoost: req.body.homepage_boost ?? plan.homepage_boost,
        prioritySupport: req.body.priority_support ?? plan.priority_support,
        fasterPayouts: req.body.faster_payouts ?? plan.faster_payouts,
        features: req.body.features ?? plan.features,
        isActive: req.body.is_active ?? plan.is_active,
      });

      logger.info(`Admin ${req.user.id} updated subscription plan: ${name}`);
      return res.status(200).json(
        responseHelper.success(`Subscription plan "${name}" updated successfully.`)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminCreatePlan: async (req, res, next) => {
    try {
      const { name, display_name } = req.body;
      if (!name || !display_name) {
        throw new ApiError(400, 'name and display_name are required.');
      }

      await SubscriptionQueries.upsertPlan({
        name,
        displayName: display_name,
        priceMonthly: req.body.price_monthly ?? 0,
        maxProducts: req.body.max_products ?? 10,
        visibilityWeight: req.body.visibility_weight ?? 0,
        analyticsAccess: req.body.analytics_access ?? false,
        homepageBoost: req.body.homepage_boost ?? false,
        prioritySupport: req.body.priority_support ?? false,
        fasterPayouts: req.body.faster_payouts ?? false,
        features: req.body.features ?? null,
        isActive: req.body.is_active ?? true,
      });

      return res.status(201).json(
        responseHelper.success(`Subscription plan "${name}" saved successfully.`)
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = SubscriptionController;
