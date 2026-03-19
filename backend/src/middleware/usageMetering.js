const UsageRecord = require('../models/UsageRecord');
const Tenant = require('../models/Tenant');
const logger = require('../config/logger');

/**
 * Middleware to track API calls usage
 * Increments api_calls metric for each authenticated request
 */
const trackApiUsage = async (req, res, next) => {
  if (!req.user || !req.user.tenantId) {
    return next();
  }

  try {
    // Record API call usage
    const usageRecord = new UsageRecord({
      tenantId: req.user.tenantId,
      metric: 'api_calls',
      value: 1,
      recordedAt: new Date(),
      metadata: {
        path: req.path,
        method: req.method,
        userId: req.user._id,
      },
    });

    await usageRecord.save();

    // Check if tenant has exceeded API budget
    const tenant = await Tenant.findById(req.user.tenantId);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const usage = await UsageRecord.aggregate([
      {
        $match: {
          tenantId: req.user.tenantId,
          metric: 'api_calls',
          recordedAt: { $gte: startOfMonth },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$value' },
        },
      },
    ]);

    const totalApiCalls = usage.length > 0 ? usage[0].total : 0;

    if (totalApiCalls > tenant.plan.apiBudget) {
      res.set('Retry-After', Math.ceil((now.getTime() - startOfMonth.getTime()) / 1000));
      return res.status(429).json({ 
        error: 'API budget exceeded for this month',
        limit: tenant.plan.apiBudget,
        current: totalApiCalls,
        resetAt: new Date(now.getFullYear(), now.getMonth() + 1, 1),
      });
    }

    next();
  } catch (error) {
    logger.error('Error tracking API usage:', error);
    // Don't block the request if usage tracking fails
    next();
  }
};

module.exports = trackApiUsage;