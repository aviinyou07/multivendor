const express = require('express');
const NotificationsController = require('./notifications.controller');
const auth = require('../../middlewares/auth.middleware');

const router = express.Router();


router.use(auth);


router.get(
  '/',
  NotificationsController.listNotifications
);


router.patch(
  '/:id/read',
  NotificationsController.markNotificationRead
);

module.exports = router;
