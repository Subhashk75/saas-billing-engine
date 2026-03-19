const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { auth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', [
  body('tenantName').notEmpty().withMessage('Tenant name is required'),
  body('slug').notEmpty().withMessage('Slug is required')
    .matches(/^[a-z0-9-]+$/).withMessage('Slug can only contain lowercase letters, numbers, and hyphens'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
], authController.register);

router.post('/login', [
  body('email').isEmail().withMessage('Valid email is required'),
  body('password').notEmpty().withMessage('Password is required'),
], authController.login);

// Protected route to verify token
router.get('/verify', auth, (req, res) => {
  res.json({ 
    valid: true,
    user: {
      id: req.user._id,
      email: req.user.email,
      role: req.user.role,
      tenantId: req.user.tenantId,
    }
  });
});

module.exports = router;