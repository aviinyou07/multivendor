const NotificationsQueries = require('./queries/notifications.queries');
const responseHelper = require('../../utils/response');
const { ApiError } = require('../../middlewares/error.middleware');

const NotificationsController = {
  
  listNotifications: async (req, res, next) => {
    try {
      const list = await NotificationsQueries.getNotificationsByUserId(req.user.id);
      return res.status(200).json(
        responseHelper.success('Notifications history resolved successfully.', list)
      );
    } catch (error) {
      return next(error);
    }
  },

  
  markNotificationRead: async (req, res, next) => {
    const notificationId = parseInt(req.params.id);

    try {
      const notification = await NotificationsQueries.findNotificationById(notificationId);
      if (!notification) {
        throw new ApiError(404, 'Notification record not found.');
      }

      
      if (notification.user_id !== req.user.id) {
        throw new ApiError(403, 'Forbidden. You do not own this notification record.');
      }

      await NotificationsQueries.markAsRead(null, notificationId);

      return res.status(200).json(
        responseHelper.success('Notification successfully marked as read.')
      );
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = NotificationsController;
