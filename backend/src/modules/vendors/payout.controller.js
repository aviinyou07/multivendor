const PayoutQueries = require('./queries/payout.queries');
const VendorQueries = require('./queries/vendor.queries');
const { pool } = require('../../config/db');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const PayoutController = {
  
  getVendorLedger: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Unauthorized. Vendor context is missing.');
      }
      const vendorId = vendor.id;

      const ledger = await PayoutQueries.getVendorLedger(vendorId);
      const summary = await PayoutQueries.getVendorEarningsSummary(vendorId);

      return res.status(200).json(
        responseHelper.success('Vendor ledger statement resolved successfully.', {
          summary: {
            pendingBalance: parseFloat(summary.pending_balance),
            settledBalance: parseFloat(summary.settled_balance),
            totalEarnings: parseFloat(summary.total_earnings),
          },
          transactions: ledger,
        })
      );
    } catch (error) {
      next(error);
    }
  },

  
  getVendorPayouts: async (req, res, next) => {
    try {
      const vendor = await VendorQueries.findVendorByUserId(req.user.id);
      if (!vendor) {
        throw new ApiError(403, 'Unauthorized. Vendor context is missing.');
      }
      const vendorId = vendor.id;

      const payouts = await PayoutQueries.getVendorPayoutsList(vendorId);
      return res.status(200).json(
        responseHelper.success('Vendor payouts list retrieved successfully.', payouts)
      );
    } catch (error) {
      next(error);
    }
  },

  
  adminCreateCommissionRate: async (req, res, next) => {
    try {
      const { category_id, commission_percentage } = req.body;

      if (commission_percentage < 0 || commission_percentage > 100) {
        throw new ApiError(400, 'Commission percentage must be between 0 and 100.');
      }

      const success = await PayoutQueries.createCommissionRate({
        categoryId: category_id,
        commissionPercentage: commission_percentage,
      });

      if (!success) {
        throw new ApiError(500, 'Failed to update category commission rate.');
      }

      return res.status(200).json(
        responseHelper.success('Category commission percentage updated successfully.')
      );
    } catch (error) {
      next(error);
    }
  },

  
  adminProcessVendorPayout: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const vendorId = req.params.id;

      
      const pendingTrans = await PayoutQueries.getPendingVendorTransactions(connection, vendorId);
      if (pendingTrans.length === 0) {
        throw new ApiError(400, 'Settlement failed. Vendor has no outstanding pending transactions for payout.');
      }

      
      const totalPayoutAmount = pendingTrans.reduce((sum, vt) => sum + parseFloat(vt.net_amount), 0.00);
      const transactionIds = pendingTrans.map(vt => vt.id);

      
      const referenceNumber = `PAY-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
      const payoutId = await PayoutQueries.insertVendorPayout(connection, {
        vendorId,
        amount: totalPayoutAmount,
        payoutStatus: 'processed',
        referenceNumber,
        payoutDate: new Date(),
      });

      
      await PayoutQueries.settleVendorTransactions(connection, vendorId, transactionIds);

      await connection.commit();

      return res.status(200).json(
        responseHelper.success('Vendor settlement payout processed successfully.', {
          payoutId,
          amount: totalPayoutAmount,
          referenceNumber,
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },
};

module.exports = PayoutController;
