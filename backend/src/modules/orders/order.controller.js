const { pool } = require('../../config/db');
const OrderQueries = require('./queries/order.queries');
const CartQueries = require('../cart/queries/cart.queries');
const CouponsQueries = require('../coupons/queries/coupons.queries');
const RefundQueries = require('./queries/refund.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');
const logger = require('../../utils/logger');
const Razorpay = require('razorpay');
const config = require('../../config/env');
const { sendMail } = require('../../config/email');
const { orderConfirmationEmail } = require('../../utils/email.templates');


const rzpInstance = new Razorpay({
  key_id: config.razorpay.keyId || 'mock',
  key_secret: config.razorpay.keySecret || 'mock',
});

const OrderController = {
  
  addAddress: async (req, res, next) => {
    const { full_name, phone, address_line1, address_line2, landmark, city, state, pincode, country } = req.body;

    try {
      const addressId = await OrderQueries.insertAddress({
        userId: req.user.id,
        fullName: full_name,
        phone,
        addressLine1: address_line1,
        addressLine2: address_line2,
        landmark,
        city,
        state,
        pincode,
        country,
      });

      logger.info(`Address ID ${addressId} successfully added for User ${req.user.id}`);

      return res.status(201).json(
        responseHelper.success('Address saved successfully.', { id: addressId })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  listAddresses: async (req, res, next) => {
    try {
      const addresses = await OrderQueries.getCustomerAddresses(req.user.id);
      return res.status(200).json(
        responseHelper.success('Saved addresses retrieved successfully.', addresses)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  placeOrder: async (req, res, next) => {
    const { address_id, payment_method = 'COD', coupon_code = null } = req.body;
    const connection = await pool.getConnection();

    try {
      const cartId = await CartQueries.findOrCreateCart(req.user.id);

      
      const cartItems = await CartQueries.getCartItems(cartId);
      if (cartItems.length === 0) {
        throw new ApiError(400, 'Checkout failed. Your shopping cart is empty.');
      }

      
      const isAddressOwner = await OrderQueries.verifyAddressOwnership(address_id, req.user.id);
      if (!isAddressOwner) {
        throw new ApiError(400, 'Invalid shipping address. Please select a valid saved address.');
      }

      
      await connection.beginTransaction();

      let subtotal = 0.00;

      
      for (const item of cartItems) {
        
        const variant = await OrderQueries.lockProductVariantStock(connection, item.variant_id);
        if (!variant) {
          throw new Error(`Product variant ID ${item.variant_id} is no longer available.`);
        }

        
        if (variant.stock < item.quantity) {
          throw new Error(
            `Insufficient stock. The variant "${variant.variant_name}" has only ${variant.stock} unit(s) available, but your cart has ${item.quantity}.`
          );
        }

        const price = variant.sale_price !== null ? variant.sale_price : variant.price;
        subtotal += Number(price) * item.quantity;
      }

      
      const deliveryFee = subtotal >= 500 ? 0.00 : 40.00; 
      
      let discountVal = 0.00;
      if (coupon_code) {
        
        const coupon = await OrderQueries.findCouponByCodeForUpdate(connection, coupon_code.toUpperCase());

        if (!coupon) {
          throw new Error(`Coupon code "${coupon_code}" is invalid.`);
        }
        if (!coupon.is_active) {
          throw new Error('This coupon is no longer active.');
        }
        if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
          throw new Error('This coupon code has expired.');
        }
        if (subtotal < parseFloat(coupon.min_order_amount)) {
          throw new Error(`Minimum order amount of ${coupon.min_order_amount} is required to apply this coupon.`);
        }

        
        if (coupon.max_usages !== null && coupon.usage_count >= coupon.max_usages) {
          throw new Error('This coupon has reached its maximum global usage limit.');
        }

        
        const usageRows = await OrderQueries.findUserCouponUsageForUpdate(connection, coupon.id, req.user.id);
        if (usageRows.length > 0) {
          throw new Error('You have already redeemed this coupon code.');
        }

        if (coupon.discount_type === 'fixed') {
          discountVal = parseFloat(coupon.discount_value);
        } else {
          discountVal = subtotal * (parseFloat(coupon.discount_value) / 100);
          if (coupon.max_discount_amount) {
            discountVal = Math.min(discountVal, parseFloat(coupon.max_discount_amount));
          }
        }
        discountVal = Math.min(discountVal, subtotal);

        
        await OrderQueries.incrementCouponUsageCount(connection, coupon.id);
        await OrderQueries.insertUserCouponUsage(connection, req.user.id, coupon.id);
      }

      const totalAmount = subtotal + deliveryFee - discountVal;

      
      const orderNumber = `ORD-${Math.random().toString(36).substr(2, 9).toUpperCase()}-${Date.now().toString().slice(-4)}`;

      const orderStatus = payment_method === 'COD' ? 'confirmed' : 'pending';
      const paymentStatus = 'pending';

      
      const orderId = await OrderQueries.insertOrder(connection, {
        orderNumber,
        userId: req.user.id,
        addressId: address_id,
        subtotal,
        deliveryFee,
        discount: discountVal,
        totalAmount,
        paymentStatus,
        orderStatus,
      });

      
      for (const item of cartItems) {
        const itemPrice = item.sale_price !== null ? item.sale_price : item.base_price;

        
        await OrderQueries.deductVariantStock(connection, item.variant_id, item.quantity);

        
        await OrderQueries.insertOrderItem(connection, {
          orderId,
          productId: item.product_id,
          variantId: item.variant_id,
          vendorId: item.vendor_id,
          quantity: item.quantity,
          price: itemPrice,
        });
      }

      
      await OrderQueries.deleteCartItems(connection, cartId);

      
      let paymentRecordId = null;
      if (payment_method === 'Razorpay') {
        let rzpOrderId = null;
        const isMockRzp = !config.razorpay.keyId || config.razorpay.keyId.includes('mock');

        if (isMockRzp) {
          
          rzpOrderId = `rzp_order_mock_${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        } else {
          try {
            const rzpOrder = await rzpInstance.orders.create({
              amount: Math.round(totalAmount * 100), 
              currency: 'INR',
              receipt: orderNumber,
            });
            rzpOrderId = rzpOrder.id;
          } catch (rzpErr) {
            throw new Error(`Payment gateway order creation failed: ${rzpErr.message}`);
          }
        }

        paymentRecordId = await OrderQueries.insertPaymentRecord(connection, {
          orderId,
          razorpayOrderId: rzpOrderId,
          amount: totalAmount,
          paymentMethod: 'Razorpay',
          paymentStatus: 'created',
        });
      } else {
        
        paymentRecordId = await OrderQueries.insertPaymentRecord(connection, {
          orderId,
          amount: totalAmount,
          paymentMethod: 'COD',
          paymentStatus: 'created',
        });
      }

      
      await connection.commit();

      logger.info(`Checkout Succeeded! Placed Order ID ${orderId}, Number ${orderNumber} for User ${req.user.id}`);

      
      
      OrderQueries.findUserEmailAndName(req.user.id)
        .then((userRow) => {
          if (userRow) {
            sendMail(
              userRow.email,
              `✅ Order Confirmed: ${orderNumber}`,
              orderConfirmationEmail(orderNumber, cartItems, totalAmount)
            ).catch(() => {});
          }
        })
        .catch(() => {});

      return res.status(201).json(
        responseHelper.success('Order placed successfully.', {
          orderId,
          orderNumber,
          totalAmount,
          paymentMethod: payment_method,
          orderStatus,
          paymentStatus,
        })
      );
    } catch (error) {
      
      await connection.rollback();
      logger.error('Order checkout transaction aborted: %s', error.message);
      return next(new ApiError(400, error.message));
    } finally {
      connection.release();
    }
  },

  
  listCustomerOrders: async (req, res, next) => {
    try {
      const orders = await OrderQueries.getCustomerOrders(req.user.id);
      return res.status(200).json(
        responseHelper.success('Order history retrieved successfully.', orders)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getOrderDetail: async (req, res, next) => {
    const orderId = parseInt(req.params.id);

    try {
      
      const isOwner = await OrderQueries.verifyOrderOwnership(orderId, req.user.id);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. You do not own this order record.');
      }

      const order = await OrderQueries.findOrderById(orderId);
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      const items = await OrderQueries.getOrderItemsList(orderId);

      return res.status(200).json(
        responseHelper.success('Order details resolved successfully.', {
          ...order,
          items,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  verifyPayment: async (req, res, next) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const connection = await pool.getConnection();

    try {
      
      const payment = await OrderQueries.findPaymentByRazorpayOrderId(razorpay_order_id);
      if (!payment) {
        throw new ApiError(404, 'Payment transaction record not found.');
      }

      const order = await OrderQueries.findOrderById(payment.order_id);
      if (!order) {
        throw new ApiError(404, 'Order linked to this payment was not found.');
      }
      if (order.user_id !== req.user.id) {
        throw new ApiError(403, 'Access denied. This payment does not belong to your account.');
      }
      if (payment.payment_status === 'paid' || order.payment_status === 'paid') {
        throw new ApiError(400, 'This payment has already been verified.');
      }

      
      const isMockRzp = !config.razorpay.keyId || config.razorpay.keyId.includes('mock');
      let isSignatureValid = false;

      if (isMockRzp) {
        
        isSignatureValid = true;
      } else {
        const crypto = require('crypto');
        const hmac = crypto.createHmac('sha256', config.razorpay.keySecret);
        hmac.update(`${razorpay_order_id}|${razorpay_payment_id}`);
        const generatedSignature = hmac.digest('hex');
        isSignatureValid = generatedSignature === razorpay_signature;
      }

      if (!isSignatureValid) {
        throw new ApiError(400, 'Invalid payment signature. Transaction validation failed.');
      }

      
      await connection.beginTransaction();

      
      await OrderQueries.updatePaymentStatus(connection, payment.id, {
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        status: 'paid',
      });

      
      await OrderQueries.updateOrderStatus(connection, payment.order_id, {
        orderStatus: 'confirmed',
        paymentStatus: 'paid',
      });

      
      const PayoutQueries = require('../vendors/queries/payout.queries');
      await PayoutQueries.logVendorEarningsForOrder(connection, payment.order_id);

      await connection.commit();

      logger.info(`Payment verified successfully! Order ID ${payment.order_id}, Razorpay Order ID ${razorpay_order_id}`);

      return res.status(200).json(
        responseHelper.success('Payment verified and order confirmed successfully.')
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },
  
  getOrderRefunds: async (req, res, next) => {
    const orderId = parseInt(req.params.id);
    try {
      
      const isOwner = await OrderQueries.verifyOrderOwnership(orderId, req.user.id);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. You do not own this order record.');
      }

      const refunds = await RefundQueries.findRefundsByOrderId(orderId);

      return res.status(200).json(
        responseHelper.success('Refund records retrieved successfully.', refunds)
      );
    } catch (error) {
      return next(error);
    }
  },
  
  cancelOrder: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      const orderId = parseInt(req.params.id);
      const userId = req.user.id;

      await connection.beginTransaction();

      
      const isOwner = await OrderQueries.verifyOrderOwnership(orderId, userId);
      if (!isOwner) {
        throw new ApiError(403, 'Forbidden. You do not own this order.');
      }

      
      const order = await OrderQueries.findOrderByIdForUpdate(connection, orderId);
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      
      if (!['pending', 'confirmed'].includes(order.order_status)) {
        throw new ApiError(400, `Order cannot be cancelled because its current status is '${order.order_status}'.`);
      }

      
      const orderItems = await OrderQueries.getOrderItemsList(orderId);
      for (const item of orderItems) {
        await OrderQueries.revertProductVariantStock(connection, item.variant_id, item.quantity);
      }

      
      const newPaymentStatus = order.payment_status === 'paid' ? 'refunded' : 'failed';

      
      await OrderQueries.updateOrderStatus(connection, orderId, {
        orderStatus: 'cancelled',
        paymentStatus: newPaymentStatus,
      });

      
      await OrderQueries.updatePaymentStatusForOrder(connection, orderId, newPaymentStatus);

      
      await OrderQueries.updateShipmentStatusForOrder(connection, orderId, 'failed');

      await connection.commit();

      logger.info(`Customer successfully cancelled Order ID ${orderId}`);

      return res.status(200).json(
        responseHelper.success('Order successfully cancelled and inventory restored.', {
          orderId,
          orderStatus: 'cancelled',
          paymentStatus: newPaymentStatus,
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },

  
  checkCodEligibility: async (req, res, next) => {
    try {
      const cartAmount = parseFloat(req.query.cart_amount || 0);
      const userId = req.user.id;

      
      if (cartAmount > 10000) {
        return res.status(200).json(
          responseHelper.success('COD eligibility resolved.', {
            eligible: false,
            reason: 'Cash on Delivery (COD) is not eligible for orders exceeding ₹10,000. Please select an online payment option.',
          })
        );
      }

      
      const cancellationsCount = await OrderQueries.findOrderCancellationsCount(userId);
      if (cancellationsCount >= 3) {
        return res.status(200).json(
          responseHelper.success('COD eligibility resolved.', {
            eligible: false,
            reason: 'Cash on Delivery (COD) is unavailable due to high historical cancellation rate. Please complete online payment.',
          })
        );
      }

      return res.status(200).json(
        responseHelper.success('COD eligibility resolved.', {
          eligible: true,
          reason: 'Eligible for cash on delivery.',
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getDeliveryEta: async (req, res, next) => {
    try {
      const { pincode } = req.query;
      if (!pincode || !/^\d{6}$/.test(pincode)) {
        throw new ApiError(400, 'Please provide a valid 6-digit postal pincode.');
      }

      const prefix = pincode[0];
      let days = 5;
      let carrier = 'Standard Post';

      if (prefix === '1' || prefix === '2') {
        days = 2; 
        carrier = 'Delhivery Express';
      } else if (prefix === '3' || prefix === '4') {
        days = 3; 
        carrier = 'BlueDart Air';
      } else if (prefix === '5' || prefix === '6') {
        days = 4; 
        carrier = 'XpressBees Priority';
      } else {
        days = 5; 
        carrier = 'Ekart Logistics';
      }

      const etaDate = new Date();
      etaDate.setDate(etaDate.getDate() + days);

      return res.status(200).json(
        responseHelper.success('Delivery ETA resolved successfully.', {
          pincode,
          estimated_days: days,
          carrier,
          estimated_delivery_date: etaDate.toISOString().split('T')[0],
          shipping_milestones: [
            { milestone: 'Order Confirmed', day: 0 },
            { milestone: 'Packed & Dispatched', day: 1 },
            { milestone: 'In Transit', day: Math.floor(days / 2) },
            { milestone: 'Out for Delivery', day: days },
          ]
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  retryPayment: async (req, res, next) => {
    try {
      const orderId = req.params.id;
      const userId = req.user.id;

      
      const orders = await OrderQueries.findOrderByIdAndUserId(orderId, userId);
      const order = orders[0];
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      if (order.payment_status === 'paid') {
        throw new ApiError(400, 'This order is already paid.');
      }
      if (order.order_status === 'cancelled') {
        throw new ApiError(400, 'Cannot retry payment on a cancelled order.');
      }

      
      const amountInPaise = Math.round(order.total_amount * 100);
      
      
      return res.status(200).json(
        responseHelper.success('Payment retry details generated.', {
          order_id: order.id,
          amount: order.total_amount,
          currency: 'INR',
          razorpay_order_id: `rzp_test_retry_${order.id}_${Date.now()}`,
          prefill: {
            contact: req.user.phone || '9999999999',
            email: req.user.email
          }
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  getGSTInvoice: async (req, res, next) => {
    try {
      const orderId = req.params.id;

      
      const orders = await OrderQueries.findOrderBillingDetails(orderId);
      const order = orders[0];
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }

      
      const items = await OrderQueries.findOrderInvoiceItems(orderId);

      
      const invoiceItems = items.map(item => {
        const itemTotal = parseFloat(item.price) * item.quantity;
        
        const basePrice = itemTotal / 1.18;
        const totalGst = itemTotal - basePrice;
        const cgst = totalGst / 2;
        const sgst = totalGst / 2;

        return {
          item_id: item.id,
          product_name: item.product_name,
          brand: item.brand,
          quantity: item.quantity,
          unit_price: parseFloat(item.price),
          base_amount: parseFloat(basePrice.toFixed(2)),
          cgst: parseFloat(cgst.toFixed(2)),
          sgst: parseFloat(sgst.toFixed(2)),
          gst_rate: '18%',
          total_amount: parseFloat(itemTotal.toFixed(2)),
          vendor: {
            name: item.vendor_name,
            gst: item.vendor_gst || 'N/A',
            pan: item.vendor_pan || 'N/A',
            address: item.vendor_address || 'N/A'
          }
        };
      });

      const totalBase = invoiceItems.reduce((acc, i) => acc + i.base_amount, 0);
      const totalCgst = invoiceItems.reduce((acc, i) => acc + i.cgst, 0);
      const totalSgst = invoiceItems.reduce((acc, i) => acc + i.sgst, 0);

      return res.status(200).json(
        responseHelper.success('GST Invoice generated successfully.', {
          invoice_number: `INV-${order.id}-${new Date(order.created_at).getFullYear()}`,
          order_id: order.id,
          order_date: order.created_at,
          payment_status: order.payment_status,
          billing_details: {
            customer_name: order.customer_name,
            customer_email: order.customer_email,
            customer_phone: order.customer_phone || 'N/A',
            shipping_address: `${order.address_line1 || ''}, ${order.address_line2 || ''}, ${order.city || ''}, ${order.state || ''} - ${order.pincode || ''}`
          },
          items: invoiceItems,
          financial_summary: {
            aggregate_base_amount: parseFloat(totalBase.toFixed(2)),
            aggregate_cgst: parseFloat(totalCgst.toFixed(2)),
            aggregate_sgst: parseFloat(totalSgst.toFixed(2)),
            shipping_charges: parseFloat(order.delivery_fee || 0),
            discount_amount: parseFloat(order.discount || 0),
            total_net_amount: parseFloat(order.total_amount)
          }
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  
  scheduleReturnPickup: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      const orderId = req.params.id;
      const refundId = req.params.refundId;

      await connection.beginTransaction();

      
      const refunds = await OrderQueries.findRefundByIdAndOrderId(connection, refundId, orderId);
      const refund = refunds[0];
      if (!refund) {
        throw new ApiError(404, 'Active refund or return request not found.');
      }

      
      const AuditLogger = require('../../utils/audit');
      await AuditLogger.logMutation(connection, {
        actorId: req.user.id,
        actionType: 'RETURN_PICKUP_SCHEDULED',
        entityType: 'refunds',
        entityId: refund.id,
        oldState: { pickup_status: 'pending' },
        newState: { pickup_status: 'scheduled', carrier: 'Delhivery Return-Logistics' },
        ipAddress: req.ip
      });

      
      await OrderQueries.approveRefundWithNotes(connection, refund.id, 'Return pickup scheduled tomorrow.');

      
      const BackgroundJobs = require('../../utils/background-jobs');
      await BackgroundJobs.queueJob(connection, 'notification', {
        userId: req.user.id,
        title: 'Return Pickup Scheduled',
        message: `Your return pickup for Order ID ${orderId} has been scheduled for tomorrow. A courier from Delhivery will contact you.`
      });

      await connection.commit();

      return res.status(200).json(
        responseHelper.success('Return pickup scheduled successfully.', {
          refund_id: refund.id,
          scheduled_date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
          carrier: 'Delhivery Return-Logistics',
          tracking_number: `RET-DLV-${refund.id}-${Date.now()}`,
          pickup_address: 'Registered customer billing location'
        })
      );
    } catch (error) {
      await connection.rollback();
      return next(error);
    } finally {
      connection.release();
    }
  },
};

module.exports = OrderController;

