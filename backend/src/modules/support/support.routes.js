const express = require('express');
const auth = require('../../middlewares/auth.middleware');
const SupportController = require('./support.controller');

const router = express.Router();

router.use(auth);

router.post('/tickets', SupportController.createTicket);
router.get('/tickets', SupportController.listTickets);
router.get('/tickets/:id', SupportController.getTicketDetail);
router.post('/tickets/:id/messages', SupportController.addMessage);
router.patch('/tickets/:id/status', SupportController.updateStatus);

module.exports = router;
