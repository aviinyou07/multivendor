const RefundQueries = require('./queries/refund.queries');
const OrderQueries = require('./queries/order.queries');
const PayoutQueries = require('../vendors/queries/payout.queries');
const { pool } = require('../../config/db');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');
const Razorpay = require('razorpay');
const config = require('../../config/env');
const crypto = require('crypto');


const getRzpInstance = () =>
  new Razorpay({
    key_id: config.razorpay.keyId || 'mock',
    key_secret: config.razorpay.keySecret || 'mock',
  });

const isMockRzp = () =>
  !config.razorpay.keyId || config.razorpay.keyId.includes('mock');

const RefundController = {
  
  requestRefund: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      const orderId = req.params.id;
      const userId = req.user.id;
      const { reason, items } = req.body;

      if (!items || items.length === 0) {
        throw new ApiError(400, 'Refund request must specify at least one item.');
      }

      
      await connection.beginTransaction();

      
      const ownsOrder = await OrderQueries.verifyOrderOwnership(orderId, userId);
      if (!ownsOrder) {
        throw new ApiError(403, 'Unauthorized. Access to this order record is blocked.');
      }

      const order = await OrderQueries.findOrderById(orderId);
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      
      if (order.payment_status !== 'paid') {
        throw new ApiError(400, 'Refund requests are only allowed for successfully paid orders.');
      }

      if (order.order_status === 'cancelled' || order.order_status === 'returned') {
        throw new ApiError(400, `Refunds cannot be requested for order with status '${order.order_status}'.`);
      }

      
      const payments = await RefundQueries.findPaymentsByOrderId(connection, orderId);
      const payment = payments[0];
      if (!payment) {
        throw new ApiError(400, 'Matching paid transaction record was not found for this order.');
      }

      
      const orderItems = await OrderQueries.getOrderItemsList(orderId);
      const requestedQuantities = new Map();

      let totalRefundAmount = 0.00;
      const refundItemsToInsert = [];

      for (const reqItem of items) {
        const matchingItem = orderItems.find(oi => oi.id === reqItem.order_item_id);
        if (!matchingItem) {
          throw new ApiError(400, `Item ID ${reqItem.order_item_id} does not exist in this order.`);
        }

        const cumulativeRequestedQuantity = (requestedQuantities.get(reqItem.order_item_id) || 0) + reqItem.quantity;
        requestedQuantities.set(reqItem.order_item_id, cumulativeRequestedQuantity);

        
        const alreadyRefundedQuantity = await RefundQueries.getRefundedQuantityByOrderItemId(connection, reqItem.order_item_id);
        const remainingRefundableQuantity = matchingItem.quantity - alreadyRefundedQuantity;

        if (reqItem.quantity <= 0 || cumulativeRequestedQuantity > remainingRefundableQuantity) {
          throw new ApiError(
            400,
            `Invalid refund quantity for item "${matchingItem.product_name}". Remaining refundable quantity is ${remainingRefundableQuantity}.`
          );
        }

        const itemRefundAmount = Number(matchingItem.price) * reqItem.quantity;
        totalRefundAmount += itemRefundAmount;

        refundItemsToInsert.push({
          orderItemId: reqItem.order_item_id,
          quantity: reqItem.quantity,
          amount: itemRefundAmount,
        });
      }

      const refundId = await RefundQueries.createRefund(connection, {
        orderId,
        paymentId: payment.id,
        amount: totalRefundAmount,
        status: 'requested',
        reason,
      });

      for (const item of refundItemsToInsert) {
        await RefundQueries.insertRefundItem(connection, {
          refundId,
          orderItemId: item.orderItemId,
          quantity: item.quantity,
          amount: item.amount,
        });
      }

      await connection.commit();

      return res.status(201).json(
        responseHelper.success('Refund request successfully submitted for review.', {
          refundId,
          totalRefundAmount,
          status: 'requested',
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },

  
  adminModerateRefund: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      const refundId = req.params.refundId;
      const { status, admin_notes } = req.body;

      if (!['approved', 'rejected'].includes(status)) {
        throw new ApiError(400, 'Invalid moderation status. Choose approved or rejected.');
      }

      
      const refund = await RefundQueries.findRefundById(refundId);
      if (!refund) {
        throw new ApiError(404, 'Refund record not found.');
      }

      if (refund.status !== 'requested') {
        throw new ApiError(400, `Refund has already been moderated with status '${refund.status}'.`);
      }

      const refundItems = await RefundQueries.getRefundItemsList(refundId);

      if (status === 'approved') {
        
        const payment = await RefundQueries.findPaymentById(null, refund.payment_id);
        if (!payment) {
          throw new ApiError(400, 'Associated payment record not found. Cannot execute gateway refund.');
        }

        
        
        
        let rzpRefundId = null;
        let gatewayStatus = 'mock_processed';
        const refundAmountPaisa = Math.round(Number(refund.amount) * 100); 

        if (isMockRzp()) {
          
          rzpRefundId = `rfnd_mock_${Date.now()}`;
          gatewayStatus = 'processed';
          logger.info(`[Refund] Mock Razorpay refund created: ${rzpRefundId} for ₹${refund.amount}`);
        } else {
          
          if (!payment.razorpay_payment_id) {
            throw new ApiError(400, 'No Razorpay payment ID found. Cannot initiate gateway refund for non-Razorpay payments.');
          }

          try {
            const rzp = getRzpInstance();
            const rzpRefund = await rzp.payments.refund(payment.razorpay_payment_id, {
              amount: refundAmountPaisa,
              speed: 'normal', 
              notes: {
                refund_id: refundId.toString(),
                order_id: refund.order_id.toString(),
                reason: refund.reason || 'Customer refund request',
              },
              receipt: `ref_${refundId}_${Date.now()}`,
            });

            rzpRefundId = rzpRefund.id;
            gatewayStatus = rzpRefund.status; 

            logger.info(`[Refund] Razorpay refund initiated: ${rzpRefundId}, Status: ${gatewayStatus}, Amount: ₹${refund.amount}`);
          } catch (rzpError) {
            logger.error(`[Refund] Razorpay API error for refund ${refundId}: ${rzpError.message}`);
            throw new ApiError(502, `Gateway refund failed: ${rzpError.error?.description || rzpError.message}`);
          }
        }

        
        
        
        await connection.beginTransaction();

        
        for (const item of refundItems) {
          await OrderQueries.revertProductVariantStock(connection, item.variant_id, item.quantity);

          
          const commissionPercentage = await PayoutQueries.getCommissionRateByCategory(item.category_id);
          const totalAmount = Number(item.price) * item.quantity;
          const commissionAmount = totalAmount * (commissionPercentage / 100);
          const gstAmount = commissionAmount * 0.18;
          const netAmount = totalAmount - (commissionAmount + gstAmount);

          await PayoutQueries.insertVendorTransaction(connection, {
            vendorId: item.vendor_id,
            orderId: refund.order_id,
            type: 'debit',
            amount: totalAmount,
            commissionAmount,
            gstAmount,
            netAmount,
            status: 'pending',
          });
        }

        
        const order = await OrderQueries.findOrderById(refund.order_id);
        const totalItemCount = await RefundQueries.getTotalOrderItemsCount(connection, refund.order_id);
        const refundedCount = refundItems.reduce((sum, item) => sum + item.quantity, 0);
        const isFullRefund = refundedCount >= totalItemCount;

        await OrderQueries.updateOrderStatus(connection, refund.order_id, {
          orderStatus: isFullRefund ? 'returned' : order.order_status,
          paymentStatus: isFullRefund ? 'refunded' : 'paid',
        });

        
        
        
        const finalRefundStatus = gatewayStatus === 'processed' ? 'processed' : 'approved';
        const referenceNumber = rzpRefundId || `REF-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

        await RefundQueries.updateRefundWithGatewayDetails(connection, refundId, {
          status: finalRefundStatus,
          refundReference: referenceNumber,
          razorpayRefundId: rzpRefundId,
          gatewayStatus,
          adminNotes: admin_notes || `Refund approved. Gateway refund ID: ${rzpRefundId}`,
        });

        await connection.commit();

        return res.status(200).json(
          responseHelper.success(`Refund approved and gateway refund initiated.`, {
            refundId,
            razorpayRefundId: rzpRefundId,
            gatewayStatus,
            refundStatus: finalRefundStatus,
            amount: refund.amount,
          })
        );
      } else {
        
        await connection.beginTransaction();

        await RefundQueries.updateRefundStatus(connection, refundId, {
          status: 'rejected',
          adminNotes: admin_notes || 'Refund request rejected by administrator.',
        });

        await connection.commit();

        return res.status(200).json(
          responseHelper.success("Refund request rejected successfully.")
        );
      }
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },

  
  syncRefundStatus: async (req, res, next) => {
    try {
      const refundId = req.params.refundId;

      const refund = await RefundQueries.findRefundById(refundId);
      if (!refund) {
        throw new ApiError(404, 'Refund record not found.');
      }

      if (!refund.razorpay_refund_id) {
        throw new ApiError(400, 'No Razorpay refund ID on record. This refund may not have been submitted to the gateway yet.');
      }

      if (isMockRzp()) {
        return res.status(200).json(
          responseHelper.success('Mock environment: gateway sync skipped.', {
            refundId,
            razorpayRefundId: refund.razorpay_refund_id,
            currentStatus: refund.status,
          })
        );
      }

      
      const rzp = getRzpInstance();
      const rzpRefund = await rzp.refunds.fetch(refund.razorpay_refund_id);

      logger.info(`[Refund Sync] Razorpay refund ${refund.razorpay_refund_id} status: ${rzpRefund.status}`);

      
      const newDbStatus = rzpRefund.status === 'processed' ? 'processed'
        : rzpRefund.status === 'failed' ? 'failed'
        : refund.status; 

      await RefundQueries.updateRefundWithGatewayDetails(null, refundId, {
        status: newDbStatus,
        gatewayStatus: rzpRefund.status,
        razorpayRefundId: rzpRefund.id,
      });

      return res.status(200).json(
        responseHelper.success('Refund status synced from Razorpay.', {
          refundId,
          razorpayRefundId: rzpRefund.id,
          gatewayStatus: rzpRefund.status,
          dbStatus: newDbStatus,
          amount: rzpRefund.amount / 100, 
        })
      );
    } catch (error) {
      next(error);
    }
  },

  
  handleWebhook: async (req, res, next) => {
    try {
      const webhookSecret = config.razorpay.webhookSecret;
      const signature = req.headers['x-razorpay-signature'];

      
      if (webhookSecret) {
        if (!signature) {
          logger.warn('[Webhook] Missing X-Razorpay-Signature header');
          return res.status(400).json({ error: 'Missing signature header' });
        }

        const expectedSig = crypto
          .createHmac('sha256', webhookSecret)
          .update(req.rawBody) 
          .digest('hex');

        if (expectedSig !== signature) {
          logger.warn('[Webhook] Invalid Razorpay webhook signature — possible spoofing attempt');
          return res.status(400).json({ error: 'Invalid signature' });
        }
      }

      const event = req.body;
      const eventType = event.event;
      const payload = event.payload;

      logger.info(`[Webhook] Received Razorpay event: ${eventType}`);

      switch (eventType) {
        
        case 'refund.processed': {
          const rzpRefund = payload.refund?.entity;
          if (!rzpRefund) break;

          const refund = await RefundQueries.findRefundByRazorpayId(rzpRefund.id);
          if (!refund) {
            logger.warn(`[Webhook] refund.processed: No local refund found for Razorpay ID ${rzpRefund.id}`);
            break;
          }

          await RefundQueries.updateRefundWithGatewayDetails(null, refund.id, {
            status: 'processed',
            gatewayStatus: 'processed',
            razorpayRefundId: rzpRefund.id,
            adminNotes: `Webhook confirmed: Razorpay refund processed at ${new Date().toISOString()}`,
          });

          logger.info(`[Webhook] Refund ID ${refund.id} marked as processed via webhook`);
          break;
        }

        
        case 'refund.failed': {
          const rzpRefund = payload.refund?.entity;
          if (!rzpRefund) break;

          const refund = await RefundQueries.findRefundByRazorpayId(rzpRefund.id);
          if (!refund) {
            logger.warn(`[Webhook] refund.failed: No local refund found for Razorpay ID ${rzpRefund.id}`);
            break;
          }

          await RefundQueries.updateRefundWithGatewayDetails(null, refund.id, {
            status: 'approved', 
            gatewayStatus: 'failed',
            razorpayRefundId: rzpRefund.id,
            adminNotes: `Gateway refund FAILED. Reason: ${rzpRefund.description || 'Unknown'}. Manual action required.`,
          });

          logger.error(`[Webhook] Refund ID ${refund.id} FAILED at Razorpay gateway. RZP ID: ${rzpRefund.id}`);
          break;
        }

        
        case 'payment.captured': {
          const rzpPayment = payload.payment?.entity;
          if (!rzpPayment) break;

          const payment = await RefundQueries.findPaymentByRazorpayOrderId(null, rzpPayment.order_id);

          if (payment && payment.payment_status !== 'paid') {
            await RefundQueries.updatePaymentStatusAndGatewayId(null, payment.id, 'paid', rzpPayment.id);
            await RefundQueries.updateOrderStatusAndPaymentStatus(null, payment.order_id, 'confirmed', 'paid');
            await PayoutQueries.logVendorEarningsForOrder(null, payment.order_id);
            logger.info(`[Webhook] payment.captured: Payment ID ${payment.id} synced to paid via webhook`);
          }
          break;
        }

        
        case 'payment.failed': {
          const rzpPayment = payload.payment?.entity;
          if (!rzpPayment) break;

          const payment = await RefundQueries.findPaymentByRazorpayOrderId(null, rzpPayment.order_id);

          if (payment && payment.payment_status !== 'paid') {
            await RefundQueries.updatePaymentStatus(null, payment.id, 'failed');
            logger.warn(`[Webhook] payment.failed: Payment ID ${payment.id} marked failed`);
          }
          break;
        }

        default:
          logger.info(`[Webhook] Unhandled event type: ${eventType}`);
      }

      
      return res.status(200).json({ received: true });
    } catch (error) {
      logger.error(`[Webhook] Error processing webhook: ${error.message}`);
      
      return res.status(200).json({ received: true });
    }
  },
};

module.exports = RefundController;
