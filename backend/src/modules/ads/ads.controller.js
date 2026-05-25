const AdsQueries = require('./queries/ads.queries');
const VendorQueries = require('../vendors/queries/vendor.queries');
const AdminQueries = require('../admin/queries/admin.queries');
const RankingEngine = require('../ranking/ranking.engine');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');

const AdsController = {
  

  
  createCampaign: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');
      if (vendor.status !== 'approved') {
        throw new ApiError(403, 'Vendor account must be approved to run ads.');
      }

      const { product_id, campaign_name, ad_type, daily_budget, total_budget, bid_amount, keywords, category_ids } = req.body;

      if (!product_id || !campaign_name || !daily_budget || !total_budget || !bid_amount) {
        throw new ApiError(400, 'product_id, campaign_name, daily_budget, total_budget, and bid_amount are required.');
      }

      if (parseFloat(daily_budget) > parseFloat(total_budget)) {
        throw new ApiError(400, 'Daily budget cannot exceed total budget.');
      }

      if (parseFloat(bid_amount) <= 0) {
        throw new ApiError(400, 'Bid amount must be greater than 0.');
      }

      
      const product = await AdsQueries.findActiveProductForAd(product_id, vendor.id);
      if (!product) throw new ApiError(404, 'Product not found or does not belong to your account.');

      const campaignId = await AdsQueries.createCampaign({
        vendorId: vendor.id,
        productId: product_id,
        campaignName: campaign_name,
        adType: ad_type || 'search',
        dailyBudget: daily_budget,
        totalBudget: total_budget,
        bidAmount: bid_amount,
        keywords: keywords || null,
        categoryIds: category_ids || null,
      });

      logger.info(`Vendor ${vendor.id} created ad campaign ${campaignId} for product ${product_id}`);
      return res.status(201).json(
        responseHelper.success('Ad campaign created. Awaiting admin activation.', {
          campaignId,
          product: product.name,
          status: 'draft',
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listMyCampaigns: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const campaigns = await AdsQueries.getVendorCampaigns(vendor.id);
      return res.status(200).json(
        responseHelper.success('Ad campaigns retrieved successfully.', campaigns)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getCampaignAnalytics: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign) throw new ApiError(404, 'Campaign not found.');
      if (campaign.vendor_id !== vendor.id) throw new ApiError(403, 'You do not own this campaign.');

      const analytics = await AdsQueries.getCampaignAnalytics(campaign.id);
      return res.status(200).json(
        responseHelper.success('Campaign analytics retrieved.', analytics)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  updateCampaign: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign) throw new ApiError(404, 'Campaign not found.');
      if (campaign.vendor_id !== vendor.id) throw new ApiError(403, 'You do not own this campaign.');
      if (!['draft', 'paused'].includes(campaign.status)) {
        throw new ApiError(400, `Cannot edit a campaign with status "${campaign.status}". Pause it first.`);
      }
      const nextDailyBudget = req.body.daily_budget !== undefined ? parseFloat(req.body.daily_budget) : parseFloat(campaign.daily_budget);
      const nextTotalBudget = req.body.total_budget !== undefined ? parseFloat(req.body.total_budget) : parseFloat(campaign.total_budget);
      if (nextDailyBudget > nextTotalBudget) {
        throw new ApiError(400, 'Daily budget cannot exceed total budget.');
      }

      await AdsQueries.updateCampaign(campaign.id, req.body);
      return res.status(200).json(responseHelper.success('Campaign updated successfully.'));
    } catch (error) {
      return next(error);
    }
  },

  
  pauseCampaign: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign || campaign.vendor_id !== vendor.id) throw new ApiError(404, 'Campaign not found.');
      if (campaign.status !== 'active') throw new ApiError(400, 'Only active campaigns can be paused.');

      await AdsQueries.updateCampaignStatus(campaign.id, 'paused', { keepStarted: true });

      
      RankingEngine.recomputeProductRank(campaign.product_id).catch(() => {});

      return res.status(200).json(responseHelper.success('Campaign paused successfully.'));
    } catch (error) {
      return next(error);
    }
  },

  
  endCampaign: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(404, 'Vendor profile not found.');

      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign || campaign.vendor_id !== vendor.id) throw new ApiError(404, 'Campaign not found.');
      if (['ended', 'exhausted'].includes(campaign.status)) {
        throw new ApiError(400, 'Campaign is already ended.');
      }

      await AdsQueries.updateCampaignStatus(campaign.id, 'ended');
      RankingEngine.recomputeProductRank(campaign.product_id).catch(() => {});
      return res.status(200).json(responseHelper.success('Campaign ended successfully.'));
    } catch (error) {
      return next(error);
    }
  },

  

  
  adminListCampaigns: async (req, res, next) => {
    try {
      const { status, vendor_id } = req.query;
      const campaigns = await AdsQueries.getAllCampaigns({
        status: status || null,
        vendorId: vendor_id ? parseInt(vendor_id) : null,
      });
      return res.status(200).json(
        responseHelper.success('All ad campaigns retrieved.', campaigns)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminActivateCampaign: async (req, res, next) => {
    try {
      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign) throw new ApiError(404, 'Campaign not found.');
      if (!['draft', 'paused'].includes(campaign.status)) {
        throw new ApiError(400, `Campaign is "${campaign.status}". Only draft or paused campaigns can be activated.`);
      }

      await AdsQueries.updateCampaignStatus(campaign.id, 'active');

      await AdminQueries.logAdminActivity(null, {
        adminId: req.user.id,
        action: 'AD_CAMPAIGN_ACTIVATED',
        targetType: 'campaign',
        targetId: campaign.id,
        description: `Campaign "${campaign.campaign_name}" activated`,
      });

      
      RankingEngine.recomputeProductRank(campaign.product_id).catch(() => {});

      logger.info(`Admin ${req.user.id} activated campaign ${campaign.id}`);
      return res.status(200).json(
        responseHelper.success('Campaign activated. Ad will now appear in results.')
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminRejectCampaign: async (req, res, next) => {
    try {
      const { reason } = req.body;
      const campaign = await AdsQueries.getCampaignById(parseInt(req.params.id));
      if (!campaign) throw new ApiError(404, 'Campaign not found.');
      if (!['draft'].includes(campaign.status)) {
        throw new ApiError(400, 'Only draft campaigns can be rejected.');
      }

      await AdsQueries.updateCampaignStatus(campaign.id, 'rejected', { rejectionReason: reason });

      await AdminQueries.logAdminActivity(null, {
        adminId: req.user.id,
        action: 'AD_CAMPAIGN_REJECTED',
        targetType: 'campaign',
        targetId: campaign.id,
        description: `Campaign "${campaign.campaign_name}" rejected. Reason: ${reason || 'N/A'}`,
      });

      logger.info(`Admin ${req.user.id} rejected campaign ${campaign.id}`);
      return res.status(200).json(responseHelper.success('Campaign rejected.'));
    } catch (error) {
      return next(error);
    }
  },

  
  recordImpression: async (req, res, next) => {
    try {
      const productId = parseInt(req.params.id);

      
      const activeCampaign = await AdsQueries.getActiveCampaignByProductId(productId);

      if (activeCampaign) {
        
        AdsQueries.recordAdEvent(activeCampaign.id, activeCampaign.vendor_id, 'impression').catch(() => {});
      }

      
      const RankingQueries = require('../ranking/queries/ranking.queries');
      RankingQueries.recordImpression(productId).catch(() => {});

      return res.status(200).json({ recorded: true });
    } catch (error) {
      return next(error);
    }
  },

  
  recordClick: async (req, res, next) => {
    try {
      const productId = parseInt(req.params.id);

      const activeCampaign = await AdsQueries.getActiveCampaignByProductId(productId);

      if (activeCampaign) {
        AdsQueries.recordAdEvent(activeCampaign.id, activeCampaign.vendor_id, 'click').catch(() => {});
      }

      const RankingQueries = require('../ranking/queries/ranking.queries');
      RankingQueries.recordClick(productId).catch(() => {});

      return res.status(200).json({ recorded: true });
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = AdsController;
