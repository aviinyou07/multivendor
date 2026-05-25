const express = require('express');
const auth = require('../../middlewares/auth.middleware');
const { allowRoles } = require('../../middlewares/role.middleware');
const RankingController = require('./ranking.controller');

const router = express.Router();

router.use(auth, allowRoles('admin'));

router.post('/recompute', RankingController.recomputeAll);
router.post('/products/:id/recompute', RankingController.recomputeProduct);
router.get('/products/:id', RankingController.getProductScore);
router.get('/leaderboard', RankingController.getLeaderboard);
router.get('/config', RankingController.getConfig);

module.exports = router;
