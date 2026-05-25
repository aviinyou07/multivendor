const express = require('express');
const AdsController = require('./ads.controller');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');

const router = express.Router();




router.post('/track/:id/impression', AdsController.recordImpression);


router.post('/track/:id/click', AdsController.recordClick);




router.post('/campaigns', auth, allowRoles('vendor'), AdsController.createCampaign);


router.get('/campaigns', auth, allowRoles('vendor'), AdsController.listMyCampaigns);


router.get('/campaigns/:id', auth, allowRoles('vendor'), AdsController.getCampaignAnalytics);


router.put('/campaigns/:id', auth, allowRoles('vendor'), AdsController.updateCampaign);


router.patch('/campaigns/:id/pause', auth, allowRoles('vendor'), AdsController.pauseCampaign);


router.patch('/campaigns/:id/end', auth, allowRoles('vendor'), AdsController.endCampaign);




router.get('/admin/campaigns', auth, allowRoles('admin'), AdsController.adminListCampaigns);


router.patch('/admin/campaigns/:id/activate', auth, allowRoles('admin'), AdsController.adminActivateCampaign);


router.patch('/admin/campaigns/:id/reject', auth, allowRoles('admin'), AdsController.adminRejectCampaign);

module.exports = router;
