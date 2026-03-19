const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const Tenant = require('../models/Tenant');
const User = require('../models/User');
const Plan = require('../models/Plan');
const logger = require('../config/logger');

const generateToken = (user) => {
  return jwt.sign(
    { 
      userId: user._id,
      tenantId: user.tenantId,
      role: user.role,
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE }
  );
};

exports.register = async (req, res) => {
  const session = await Tenant.startSession();
  session.startTransaction();

  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { tenantName, slug, email, password, firstName, lastName } = req.body;

    // Check if tenant slug is unique
    const existingTenant = await Tenant.findOne({ slug });
    if (existingTenant) {
      return res.status(400).json({ error: 'Tenant slug already exists' });
    }

    // Check if user email is unique
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Get free plan
    const freePlan = await Plan.findOne({ tier: 'free' });
    if (!freePlan) {
      throw new Error('Free plan not configured');
    }

    // Create tenant
    const tenant = new Tenant({
      name: tenantName,
      slug,
      billingEmail: email,
      plan: {
        tier: 'free',
        seatsAllowed: freePlan.limits.seats,
        storageGB: freePlan.limits.storageGB,
        apiBudget: freePlan.limits.apiCallsPerMonth,
      },
    });

    await tenant.save({ session });

    // Create owner user
    const user = new User({
      tenantId: tenant._id,
      email,
      passwordHash: password, // Will be hashed by pre-save hook
      role: 'owner',
      firstName,
      lastName,
    });

    await user.save({ session });

    await session.commitTransaction();

    // Generate token
    const token = generateToken(user);

    res.status(201).json({
      message: 'Registration successful',
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        tenant: {
          id: tenant._id,
          name: tenant.name,
          slug: tenant.slug,
          plan: tenant.plan,
        },
      },
    });
  } catch (error) {
    await session.abortTransaction();
    logger.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  } finally {
    session.endSession();
  }
};

exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Find user with tenant
    const user = await User.findOne({ email }).populate('tenantId');
    
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login
    user.lastLoginAt = new Date();
    await user.save();

    // Generate token
    const token = generateToken(user);

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
        tenant: {
          id: user.tenantId._id,
          name: user.tenantId.name,
          slug: user.tenantId.slug,
          plan: user.tenantId.plan,
        },
      },
    });
  } catch (error) {
    logger.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
};