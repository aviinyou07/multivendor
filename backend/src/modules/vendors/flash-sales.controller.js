const FlashSalesQueries = require('./queries/flash-sales.queries');
const VendorQueries = require('./queries/vendor.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const resolveFlashSaleStatus = (startsAt, endsAt) => {
  const now = new Date();
  if (endsAt <= now) return 'ended';
  if (startsAt > now) return 'scheduled';
  return 'active';
};

const FlashSalesController = {
  listFlashSales: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');

      const sales = await FlashSalesQueries.listVendorFlashSales(vendor.id);
      return res.status(200).json(
        responseHelper.success('Flash sales retrieved successfully.', sales)
      );
    } catch (error) {
      return next(error);
    }
  },

  createFlashSale: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');

      const { product_id, sale_price, max_quantity, starts_at, ends_at } = req.body;
      if (!product_id || !sale_price || !starts_at || !ends_at) {
        throw new ApiError(400, 'product_id, sale_price, starts_at, and ends_at are required.');
      }

      const startsAt = new Date(starts_at);
      const endsAt = new Date(ends_at);
      if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || startsAt >= endsAt) {
        throw new ApiError(400, 'Invalid flash sale date range.');
      }

      const product = await FlashSalesQueries.getEligibleProductForFlashSale(product_id, vendor.id);
      if (!product) throw new ApiError(404, 'Product not found or not eligible for flash sale.');
      if (parseFloat(sale_price) >= parseFloat(product.sale_price)) {
        throw new ApiError(400, 'Flash sale price must be lower than the product sale price.');
      }

      const flashSaleId = await FlashSalesQueries.createFlashSale({
        vendorId: vendor.id,
        productId: product_id,
        salePrice: sale_price,
        maxQuantity: max_quantity || null,
        startsAt,
        endsAt,
        status: resolveFlashSaleStatus(startsAt, endsAt),
      });

      return res.status(201).json(
        responseHelper.success('Flash sale created successfully.', { flashSaleId })
      );
    } catch (error) {
      return next(error);
    }
  },

  updateFlashSale: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');

      const flashSaleId = parseInt(req.params.id);
      const flashSale = await FlashSalesQueries.findFlashSaleById(flashSaleId);
      if (!flashSale || flashSale.vendor_id !== vendor.id) {
        throw new ApiError(404, 'Flash sale not found.');
      }
      if (flashSale.status === 'cancelled') {
        throw new ApiError(400, 'Cancelled flash sales cannot be edited.');
      }

      const startsAt = req.body.starts_at ? new Date(req.body.starts_at) : new Date(flashSale.starts_at);
      const endsAt = req.body.ends_at ? new Date(req.body.ends_at) : new Date(flashSale.ends_at);
      if (startsAt >= endsAt) throw new ApiError(400, 'Invalid flash sale date range.');

      await FlashSalesQueries.updateFlashSale(flashSaleId, {
        sale_price: req.body.sale_price ?? flashSale.sale_price,
        max_quantity: req.body.max_quantity ?? flashSale.max_quantity,
        starts_at: startsAt,
        ends_at: endsAt,
        status: resolveFlashSaleStatus(startsAt, endsAt),
      });

      return res.status(200).json(
        responseHelper.success('Flash sale updated successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  cancelFlashSale: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) throw new ApiError(403, 'Forbidden. Vendor profile not found.');

      const flashSaleId = parseInt(req.params.id);
      const flashSale = await FlashSalesQueries.findFlashSaleById(flashSaleId);
      if (!flashSale || flashSale.vendor_id !== vendor.id) {
        throw new ApiError(404, 'Flash sale not found.');
      }

      await FlashSalesQueries.cancelFlashSale(flashSaleId);
      return res.status(200).json(
        responseHelper.success('Flash sale cancelled successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = FlashSalesController;
