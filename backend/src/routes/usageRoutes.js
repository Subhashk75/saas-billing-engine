const express = require('express');
const usageController = require('../controllers/usageController');
const { auth, authorize } = require('../middleware/auth');

const router = express.Router();

router.get('/report', auth, authorize('admin', 'owner'), usageController.getAggregatedReport);

module.exports = router;