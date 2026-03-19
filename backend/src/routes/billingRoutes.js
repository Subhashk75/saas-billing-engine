const express = require('express');
const billingController = require('../controllers/billingController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.post('/subscribe', auth, authorize('owner'), billingController.createSubscription);
router.post('/change-plan', auth, authorize('owner'), billingController.changePlan);
router.post('/cancel', auth, authorize('owner'), billingController.cancelSubscription);
router.get('/invoices', auth, authorize('admin', 'owner'), billingController.getInvoices);
router.get('/usage', auth, billingController.getUsage);

module.exports = router;