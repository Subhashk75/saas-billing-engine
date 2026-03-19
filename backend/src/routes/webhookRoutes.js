const express = require('express');
const webhookController = require('../controllers/webhookController');

const router = express.Router();

// Stripe requires raw body for signature verification
router.post('/stripe', express.raw({ type: 'application/json' }), webhookController.handleWebhook);

module.exports = router;