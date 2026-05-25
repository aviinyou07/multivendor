const SupportQueries = require('./queries/support.queries');
const VendorQueries = require('../vendors/queries/vendor.queries');
const OrderQueries = require('../orders/queries/order.queries');
const NotificationsQueries = require('../notifications/queries/notifications.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const ALLOWED_TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

const ensureTicketAccess = async (ticket, user) => {
  if (!ticket) throw new ApiError(404, 'Support ticket not found.');
  if (user.role === 'admin') return { vendorAccess: null };
  if (user.role === 'customer') {
    if (ticket.customer_user_id !== user.id) throw new ApiError(403, 'Access denied for this support ticket.');
    return { vendorAccess: null };
  }

  const vendor = await VendorQueries.findVendorByUserId(user.id);
  if (!vendor || ticket.vendor_id !== vendor.id) {
    throw new ApiError(403, 'Access denied for this support ticket.');
  }
  return { vendorAccess: vendor };
};

const SupportController = {
  createTicket: async (req, res, next) => {
    try {
      if (req.user.role !== 'customer') {
        throw new ApiError(403, 'Only customers can create support tickets.');
      }

      const { order_id, vendor_id, subject, message } = req.body;
      if (!subject || !message) throw new ApiError(400, 'subject and message are required.');

      let resolvedVendorId = vendor_id || null;
      if (resolvedVendorId) {
        const vendor = await VendorQueries.findVendorById(resolvedVendorId);
        if (!vendor) throw new ApiError(404, 'Vendor not found.');
      }
      if (order_id) {
        const isOwner = await OrderQueries.verifyOrderOwnership(order_id, req.user.id);
        if (!isOwner) throw new ApiError(403, 'You do not own the referenced order.');

        if (!resolvedVendorId) {
          const vendorIds = await SupportQueries.deriveVendorIdFromOrder(order_id);
          if (vendorIds.length === 1) {
            resolvedVendorId = vendorIds[0];
          } else if (vendorIds.length > 1) {
            throw new ApiError(400, 'This order belongs to multiple vendors. Please provide vendor_id.');
          }
        }
      }

      const ticketId = await SupportQueries.createTicket({
        orderId: order_id || null,
        customerUserId: req.user.id,
        vendorId: resolvedVendorId,
        subject,
      });
      await SupportQueries.createMessage({
        ticketId,
        senderId: req.user.id,
        senderRole: 'customer',
        message,
      });

      if (resolvedVendorId) {
        const vendor = await VendorQueries.findVendorById(resolvedVendorId);
        if (vendor) {
          NotificationsQueries.createNotification(null, {
            userId: vendor.user_id,
            title: 'New Support Ticket',
            message: `A new support ticket "${subject}" has been opened for your store.`,
          }).catch(() => {});
        }
      }

      return res.status(201).json(
        responseHelper.success('Support ticket created successfully.', { ticketId })
      );
    } catch (error) {
      return next(error);
    }
  },

  listTickets: async (req, res, next) => {
    try {
      let tickets;
      if (req.user.role === 'customer') {
        tickets = await SupportQueries.listCustomerTickets(req.user.id);
      } else if (req.user.role === 'admin') {
        tickets = await SupportQueries.listAllTickets({
          status: req.query.status || null,
          vendorId: req.query.vendor_id ? parseInt(req.query.vendor_id) : null,
        });
      } else {
        const vendor = await VendorQueries.findVendorByUserId(req.user.id);
        if (!vendor) throw new ApiError(403, 'Vendor access context not found.');
        tickets = await SupportQueries.listVendorTickets(vendor.id);
      }

      return res.status(200).json(
        responseHelper.success('Support tickets retrieved successfully.', tickets)
      );
    } catch (error) {
      return next(error);
    }
  },

  getTicketDetail: async (req, res, next) => {
    try {
      const ticket = await SupportQueries.findTicketById(parseInt(req.params.id));
      await ensureTicketAccess(ticket, req.user);

      const messages = await SupportQueries.listMessages(ticket.id);
      return res.status(200).json(
        responseHelper.success('Support ticket details retrieved successfully.', {
          ...ticket,
          messages,
        })
      );
    } catch (error) {
      return next(error);
    }
  },

  addMessage: async (req, res, next) => {
    try {
      const { message } = req.body;
      if (!message) throw new ApiError(400, 'message is required.');

      const ticket = await SupportQueries.findTicketById(parseInt(req.params.id));
      const { vendorAccess } = await ensureTicketAccess(ticket, req.user);

      const senderRole = req.user.role === 'admin'
        ? 'admin'
        : req.user.role === 'customer'
          ? 'customer'
          : 'vendor';

      const senderId = req.user.id;

      await SupportQueries.createMessage({
        ticketId: ticket.id,
        senderId,
        senderRole,
        message,
      });

      const recipientUserId = senderRole === 'customer'
        ? (await VendorQueries.findVendorById(ticket.vendor_id))?.user_id
        : ticket.customer_user_id;
      if (recipientUserId) {
        NotificationsQueries.createNotification(null, {
          userId: recipientUserId,
          title: 'Support Ticket Updated',
          message: `New activity on support ticket "${ticket.subject}".`,
        }).catch(() => {});
      }

      return res.status(201).json(
        responseHelper.success('Support ticket message added successfully.')
      );
    } catch (error) {
      return next(error);
    }
  },

  updateStatus: async (req, res, next) => {
    try {
      const { status } = req.body;
      if (!ALLOWED_TICKET_STATUSES.includes(status)) {
        throw new ApiError(400, `Invalid status. Allowed values: ${ALLOWED_TICKET_STATUSES.join(', ')}`);
      }

      const ticket = await SupportQueries.findTicketById(parseInt(req.params.id));
      await ensureTicketAccess(ticket, req.user);

      if (req.user.role === 'customer' && status !== 'closed') {
        throw new ApiError(403, 'Customers may only close their own tickets.');
      }

      await SupportQueries.updateTicketStatus(ticket.id, status);
      return res.status(200).json(
        responseHelper.success(`Support ticket status updated to "${status}".`)
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = SupportController;
