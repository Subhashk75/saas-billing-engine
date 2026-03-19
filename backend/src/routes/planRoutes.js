const express = require('express');
const planController = require('../controllers/planController');
const { auth } = require('../middleware/auth');

const router = express.Router();

router.get('/', auth, planController.getAllPlans);

module.exports = router;