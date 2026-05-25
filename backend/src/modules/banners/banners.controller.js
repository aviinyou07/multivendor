const BannersQueries = require('./queries/banners.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');

const BannersController = {
  
  listBanners: async (req, res, next) => {
    try {
      if (req.user && req.user.role === 'admin') {
        const all = await BannersQueries.getAllBanners();
        return res.status(200).json(
          responseHelper.success('All system banners resolved.', all)
        );
      }

      const active = await BannersQueries.getActiveBanners();
      return res.status(200).json(
        responseHelper.success('Active storefront banners resolved.', active)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminCreateBanner: async (req, res, next) => {
    const { title, image_url, redirect_url } = req.body;

    try {
      const bannerId = await BannersQueries.createBanner(null, {
        title,
        image_url,
        redirect_url,
      });

      logger.info(`Admin ID ${req.user.id} generated promotional Banner ID ${bannerId}: "${title}"`);

      return res.status(201).json(
        responseHelper.success('Storefront banner created successfully.', {
          id: bannerId,
          title,
          image_url,
          redirect_url,
          is_active: 1,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  adminToggleBanner: async (req, res, next) => {
    const bannerId = parseInt(req.params.id);
    const { is_active } = req.body; 

    try {
      const banner = await BannersQueries.findBannerById(bannerId);
      if (!banner) {
        throw new ApiError(404, 'Promotional banner not found.');
      }

      const status = is_active ? 1 : 0;
      await BannersQueries.toggleBannerStatus(null, bannerId, status);

      logger.warn(`Admin ID ${req.user.id} toggled Banner ID ${bannerId} active status to ${status}`);

      return res.status(200).json(
        responseHelper.success(`Banner status updated to ${status ? 'active' : 'inactive'} successfully.`)
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = BannersController;
