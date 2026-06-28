const newsletterController = require('./newsletter.controller');
const express = require('express');
const router = express.Router();

router.get('/', newsletterController.getAllNewsletters);
router.get('/:id', newsletterController.getNewsletterById);
router.post('/', newsletterController.applyNewsletter);
router.delete('/:id', newsletterController.unsubscribeNewsletter);

module.exports = router;

