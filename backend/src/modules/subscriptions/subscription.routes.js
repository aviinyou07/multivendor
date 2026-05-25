const express = require('express');
const SubscriptionController = require('./subscription.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');

const router = express.Router();




router.get('/plans', SubscriptionController.listPlans);




router.get('/my', auth, allowRoles('vendor'), SubscriptionController.getMySubscription);


router.post('/subscribe', auth, allowRoles('vendor'), SubscriptionController.subscribeToPlan);


router.delete('/cancel', auth, allowRoles('vendor'), SubscriptionController.cancelMySubscription);




router.get('/admin', auth, allowRoles('admin'), SubscriptionController.adminListSubscriptions);


router.get('/admin/plans', auth, allowRoles('admin'), SubscriptionController.adminListPlans);


router.post('/admin/plans', auth, allowRoles('admin'), SubscriptionController.adminCreatePlan);


router.post('/admin/assign', auth, allowRoles('admin'), SubscriptionController.adminAssignPlan);


router.put('/admin/plans/:name', auth, allowRoles('admin'), SubscriptionController.adminUpdatePlan);

module.exports = router;
