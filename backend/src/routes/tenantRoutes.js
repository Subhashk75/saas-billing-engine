const express = require('express');
const tenantController = require('../controllers/tenantController');
const { auth } = require('../middleware/auth');

const router = express.Router();

router.get('/me', auth, tenantController.getCurrentTenant);

module.exports = router;