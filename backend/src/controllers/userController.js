const User = require('../models/User');
const Tenant = require('../models/Tenant');
const UsageRecord = require('../models/UsageRecord');
const logger = require('../config/logger');

exports.listUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const users = await User.find({ tenantId: req.user.tenantId })
      .select('-passwordHash')
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });

    const total = await User.countDocuments({ tenantId: req.user.tenantId });

    res.json({
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Error listing users:', error);
    res.status(500).json({ error: 'Failed to list users' });
  }
};

exports.inviteUser = async (req, res) => {
  try {
    const { email, role, firstName, lastName } = req.body;

    // Check seat limit
    const tenant = await Tenant.findById(req.user.tenantId);
    const currentUsers = await User.countDocuments({ 
      tenantId: req.user.tenantId,
      isActive: true,
    });

    if (currentUsers >= tenant.plan.seatsAllowed) {
      return res.status(400).json({ 
        error: 'Seat limit exceeded',
        limit: tenant.plan.seatsAllowed,
        current: currentUsers,
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Generate temporary password
    const tempPassword = Math.random().toString(36).slice(-8);

    // Create user
    const user = new User({
      tenantId: req.user.tenantId,
      email,
      passwordHash: tempPassword, // Will be hashed
      role,
      firstName,
      lastName,
    });

    await user.save();

    // Record seat usage
    const usageRecord = new UsageRecord({
      tenantId: req.user.tenantId,
      metric: 'seats',
      value: 1,
      recordedAt: new Date(),
      metadata: {
        userId: user._id,
        action: 'invite',
      },
    });
    await usageRecord.save();

    // TODO: Send invitation email with temp password

    res.status(201).json({
      message: 'User invited successfully',
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        firstName: user.firstName,
        lastName: user.lastName,
      },
    });
  } catch (error) {
    logger.error('Error inviting user:', error);
    res.status(500).json({ error: 'Failed to invite user' });
  }
};

exports.updateUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role } = req.body;

    const user = await User.findOne({
      _id: userId,
      tenantId: req.user.tenantId,
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Prevent changing owner role
    if (user.role === 'owner' && role !== 'owner') {
      return res.status(400).json({ error: 'Cannot change owner role' });
    }

    user.role = role;
    await user.save();

    res.json({
      message: 'User role updated',
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    logger.error('Error updating user role:', error);
    res.status(500).json({ error: 'Failed to update user role' });
  }
};

exports.removeUser = async (req, res) => {
  try {
    const { userId } = req.params;

    const user = await User.findOne({
      _id: userId,
      tenantId: req.user.tenantId,
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Prevent removing owner
    if (user.role === 'owner') {
      return res.status(400).json({ error: 'Cannot remove tenant owner' });
    }

    // Soft delete by deactivating
    user.isActive = false;
    await user.save();

    // Record seat removal
    const usageRecord = new UsageRecord({
      tenantId: req.user.tenantId,
      metric: 'seats',
      value: -1,
      recordedAt: new Date(),
      metadata: {
        userId: user._id,
        action: 'remove',
      },
    });
    await usageRecord.save();

    res.json({
      message: 'User removed successfully',
    });
  } catch (error) {
    logger.error('Error removing user:', error);
    res.status(500).json({ error: 'Failed to remove user' });
  }
};