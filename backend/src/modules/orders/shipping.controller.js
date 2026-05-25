const ShippingQueries = require('./queries/shipping.queries');
const OrderQueries = require('./queries/order.queries');
const { pool } = require('../../config/db');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const ShippingController = {
  
  vendorDispatchOrder: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const orderId = req.params.id;
      const { courier_name = 'Monolith Express', awb_number, estimated_delivery_date } = req.body;

      
      const vendorRow = await ShippingQueries.findVendorByUserId(req.user.id);
      if (!vendorRow) {
        throw new ApiError(403, 'Unauthorized. No vendor profile found for this account.');
      }
      if (vendorRow.status !== 'approved') {
        throw new ApiError(403, `Vendor account is not approved. Current status: ${vendorRow.status}.`);
      }
      const vendorId = vendorRow.id;

      
      const order = await OrderQueries.findOrderById(orderId);
      if (!order) {
        throw new ApiError(404, 'Order not found.');
      }
      if (!['confirmed', 'packed'].includes(order.order_status)) {
        throw new ApiError(400, `Order must be confirmed or packed before dispatch. Current status: ${order.order_status}`);
      }

      
      const orderItems = await OrderQueries.getOrderItemsList(orderId);
      const vendorItems = orderItems.filter(item => item.vendor_id === vendorId);
      if (vendorItems.length === 0) {
        throw new ApiError(403, 'Unauthorized. You do not own any items in this order.');
      }

      
      const existingShipments = await ShippingQueries.findShipmentsByOrderId(orderId);
      const isDuplicate = existingShipments.some(s => s.vendor_id === vendorId);
      if (isDuplicate) {
        throw new ApiError(400, 'Shipment label has already been generated for your items in this order.');
      }

      
      const estDelivery = estimated_delivery_date
        ? new Date(estimated_delivery_date)
        : new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);

      
      const finalAwb = awb_number || `AWB-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

      
      const shipmentId = await ShippingQueries.createShipment(connection, {
        orderId,
        vendorId,
        awbNumber: finalAwb,
        courierName: courier_name,
        status: 'label_created',
        estimatedDeliveryDate: estDelivery,
      });

      
      await ShippingQueries.insertTrackingLog(connection, {
        shipmentId,
        status: 'label_created',
        remarks: 'Shipping label created. Awaiting package pickup by courier.',
        location: 'Vendor Warehouse',
      });

      
      if (order.order_status === 'confirmed') {
        await OrderQueries.updateOrderStatus(connection, orderId, {
          orderStatus: 'packed',
          paymentStatus: order.payment_status,
        });
      }

      await connection.commit();
      
      return res.status(201).json(
        responseHelper.success('Order successfully prepared and dispatched for shipment.', {
          shipmentId,
          awbNumber: finalAwb,
          courierName: courier_name,
          status: 'label_created',
          estimatedDeliveryDate: estDelivery,
        })
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },

  
  getCustomerTrackingLogs: async (req, res, next) => {
    try {
      const orderId = req.params.id;
      const userId = req.user.id;

      
      const ownsOrder = await OrderQueries.verifyOrderOwnership(orderId, userId);
      if (!ownsOrder && req.user.role !== 'admin') {
        throw new ApiError(403, 'Unauthorized. Access to this order history is blocked.');
      }

      
      const shipments = await ShippingQueries.findShipmentsByOrderId(orderId);
      
      
      const shipmentsTimeline = await Promise.all(
        shipments.map(async (shipment) => {
          const logs = await ShippingQueries.getShipmentTrackingLogs(shipment.id);
          return {
            shipmentId: shipment.id,
            awbNumber: shipment.awb_number,
            courierName: shipment.courier_name,
            status: shipment.status,
            estimatedDeliveryDate: shipment.estimated_delivery_date,
            timeline: logs.map(l => ({
              status: l.status,
              remarks: l.remarks,
              location: l.location,
              timestamp: l.created_at,
            })),
          };
        })
      );

      return res.status(200).json(
        responseHelper.success('Retrieved tracking details successfully.', shipmentsTimeline)
      );
    } catch (error) {
      next(error);
    }
  },

  
  updateShipmentStatus: async (req, res, next) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const shipmentId = parseInt(req.params.shipmentId, 10);
      const { status, remarks, location } = req.body;

      
      const shipment = await ShippingQueries.findShipmentByIdForUpdate(connection, shipmentId);
      if (!shipment) {
        throw new ApiError(404, 'Shipment record not found.');
      }

      const orderId = shipment.order_id;

      
      const getStatusRank = (s) => {
        const ranks = {
          pending: 1,
          label_created: 2,
          picked_up: 3,
          in_transit: 4,
          out_for_delivery: 5,
          delivered: 6,
          failed: 7
        };
        return ranks[s] || 0;
      };

      const currentRank = getStatusRank(shipment.status);
      const targetRank = getStatusRank(status);

      if (['delivered', 'failed'].includes(shipment.status)) {
        throw new ApiError(400, `Shipment is already in a terminal state (${shipment.status}). No further transitions allowed.`);
      }
      if (targetRank <= currentRank && status !== 'failed') {
        throw new ApiError(400, `Invalid shipment status transition. Cannot transition from '${shipment.status}' to '${status}'.`);
      }

      
      await ShippingQueries.updateShipmentStatus(connection, shipmentId, { status });
      await ShippingQueries.insertTrackingLog(connection, {
        shipmentId,
        status,
        remarks: remarks || `Shipment status updated to ${status}.`,
        location: location || 'Transit Hub',
      });

      
      const shipments = await ShippingQueries.findShipmentsByOrderIdForUpdate(connection, orderId);
      const effectiveStatuses = shipments.map((currentShipment) =>
        currentShipment.id === shipmentId ? status : currentShipment.status
      );
      const allDelivered = effectiveStatuses.length > 0 && effectiveStatuses.every((value) => value === 'delivered');
      const anyShipped = effectiveStatuses.some((value) =>
        ['in_transit', 'shipped', 'out_for_delivery', 'delivered'].includes(value)
      );

      const order = await ShippingQueries.findOrderById(connection, orderId);

      if (allDelivered) {
        const paymentRow = await ShippingQueries.findLatestPaymentMethod(connection, orderId);
        const finalPaymentStatus = paymentRow?.payment_method === 'COD' ? 'paid' : order.payment_status;
        await OrderQueries.updateOrderStatus(connection, orderId, {
          orderStatus: 'delivered',
          paymentStatus: finalPaymentStatus,
        });
        
        
        const PayoutQueries = require('../vendors/queries/payout.queries');
        await PayoutQueries.logVendorEarningsForOrder(connection, orderId);
      } else if (anyShipped && (order.order_status === 'pending' || order.order_status === 'confirmed' || order.order_status === 'packed')) {
        await OrderQueries.updateOrderStatus(connection, orderId, {
          orderStatus: 'shipped',
          paymentStatus: order.payment_status,
        });
      }

      await connection.commit();

      return res.status(200).json(
        responseHelper.success(`Shipment status successfully transitioned to '${status}'.`)
      );
    } catch (error) {
      await connection.rollback();
      next(error);
    } finally {
      connection.release();
    }
  },
};

module.exports = ShippingController;
