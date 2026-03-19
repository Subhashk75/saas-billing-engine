const stripe = require('../config/stripe');
const Tenant = require('../models/Tenant');
const Plan = require('../models/Plan');
const Subscription = require('../models/Subscription');
const Invoice = require('../models/Invoice');
const UsageRecord = require('../models/UsageRecord');
const logger = require('../config/logger');

exports.createSubscription = async (req, res) => {
  try {
    const { priceId, paymentMethodId } = req.body;
    
    const tenant = await Tenant.findById(req.user.tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    const plan = await Plan.findOne({ stripePriceId: priceId });
    if (!plan) {
      return res.status(400).json({ error: 'Invalid plan selected' });
    }

    // Create or get Stripe customer
    let customerId = tenant.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: tenant.billingEmail,
        metadata: {
          tenantId: tenant._id.toString(),
          tenantName: tenant.name,
        },
      });
      customerId = customer.id;
      tenant.stripeCustomerId = customerId;
      await tenant.save();
    }

    // Attach payment method if provided
    if (paymentMethodId) {
      await stripe.paymentMethods.attach(paymentMethodId, {
        customer: customerId,
      });
      await stripe.customers.update(customerId, {
        invoice_settings: {
          default_payment_method: paymentMethodId,
        },
      });
    }

    // Create subscription
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
      payment_behavior: 'default_incomplete',
      payment_settings: {
        save_default_payment_method: 'on_subscription',
      },
      expand: ['latest_invoice.payment_intent'],
      metadata: {
        tenantId: tenant._id.toString(),
      },
    });

    // Save subscription to database
    const dbSubscription = new Subscription({
      tenantId: tenant._id,
      stripeSubscriptionId: subscription.id,
      stripePriceId: priceId,
      status: subscription.status,
      currentPeriodStart: new Date(subscription.current_period_start * 1000),
      currentPeriodEnd: new Date(subscription.current_period_end * 1000),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
    });
    await dbSubscription.save();

    // Update tenant plan
    tenant.plan = {
      tier: plan.tier,
      seatsAllowed: plan.limits.seats,
      storageGB: plan.limits.storageGB,
      apiBudget: plan.limits.apiCallsPerMonth,
    };
    await tenant.save();

    res.json({
      message: 'Subscription created successfully',
      subscription: {
        id: subscription.id,
        status: subscription.status,
        currentPeriodStart: subscription.current_period_start,
        currentPeriodEnd: subscription.current_period_end,
        clientSecret: subscription.latest_invoice?.payment_intent?.client_secret,
      },
    });
  } catch (error) {
    logger.error('Error creating subscription:', error);
    res.status(500).json({ error: 'Failed to create subscription' });
  }
};

exports.changePlan = async (req, res) => {
  try {
    const { newPriceId } = req.body;
    
    const tenant = await Tenant.findById(req.user.tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    const currentSubscription = await Subscription.findOne({
      tenantId: tenant._id,
      status: 'active',
    });

    if (!currentSubscription) {
      return res.status(404).json({ error: 'No active subscription found' });
    }

    const newPlan = await Plan.findOne({ stripePriceId: newPriceId });
    if (!newPlan) {
      return res.status(400).json({ error: 'Invalid plan selected' });
    }

    // Update subscription in Stripe
    const subscription = await stripe.subscriptions.retrieve(
      currentSubscription.stripeSubscriptionId
    );

    const updatedSubscription = await stripe.subscriptions.update(
      currentSubscription.stripeSubscriptionId,
      {
        items: [{
          id: subscription.items.data[0].id,
          price: newPriceId,
        }],
        proration_behavior: 'create_prorations',
      }
    );

    // Update database
    currentSubscription.stripePriceId = newPriceId;
    currentSubscription.status = updatedSubscription.status;
    currentSubscription.currentPeriodEnd = new Date(updatedSubscription.current_period_end * 1000);
    await currentSubscription.save();

    // Update tenant plan
    tenant.plan = {
      tier: newPlan.tier,
      seatsAllowed: newPlan.limits.seats,
      storageGB: newPlan.limits.storageGB,
      apiBudget: newPlan.limits.apiCallsPerMonth,
    };
    await tenant.save();

    res.json({
      message: 'Plan changed successfully',
      subscription: currentSubscription,
    });
  } catch (error) {
    logger.error('Error changing plan:', error);
    res.status(500).json({ error: 'Failed to change plan' });
  }
};

exports.cancelSubscription = async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.user.tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    const subscription = await Subscription.findOne({
      tenantId: tenant._id,
      status: 'active',
    });

    if (!subscription) {
      return res.status(404).json({ error: 'No active subscription found' });
    }

    // Cancel at period end in Stripe
    const updatedSubscription = await stripe.subscriptions.update(
      subscription.stripeSubscriptionId,
      {
        cancel_at_period_end: true,
      }
    );

    // Update database
    subscription.cancelAtPeriodEnd = true;
    await subscription.save();

    res.json({
      message: 'Subscription will be canceled at period end',
      cancelAt: subscription.currentPeriodEnd,
    });
  } catch (error) {
    logger.error('Error canceling subscription:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
};

exports.getInvoices = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const invoices = await Invoice.find({ tenantId: req.user.tenantId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    const total = await Invoice.countDocuments({ tenantId: req.user.tenantId });

    res.json({
      invoices,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    logger.error('Error fetching invoices:', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
};

exports.getUsage = async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.user.tenantId);
    const now = new Date();
    const startOfPeriod = new Date(now.getFullYear(), now.getMonth(), 1);

    // Get current usage using aggregation pipeline
    const usage = await UsageRecord.aggregate([
      {
        $match: {
          tenantId: req.user.tenantId,
          recordedAt: { $gte: startOfPeriod },
        },
      },
      {
        $group: {
          _id: '$metric',
          total: { $sum: '$value' },
          lastUpdated: { $max: '$recordedAt' },
        },
      },
    ]);

    // Format usage data
    const usageMap = {
      api_calls: 0,
      seats: await User.countDocuments({ 
        tenantId: req.user.tenantId,
        isActive: true,
      }),
      storage_gb: 0, // Would need actual storage calculation
    };

    usage.forEach(item => {
      if (item._id === 'api_calls') usageMap.api_calls = item.total;
      if (item._id === 'storage_gb') usageMap.storage_gb = item.total;
    });

    res.json({
      currentPeriod: {
        start: startOfPeriod,
        end: new Date(now.getFullYear(), now.getMonth() + 1, 0),
      },
      usage: {
        api_calls: {
          used: usageMap.api_calls,
          limit: tenant.plan.apiBudget,
          percentage: (usageMap.api_calls / tenant.plan.apiBudget) * 100,
        },
        seats: {
          used: usageMap.seats,
          limit: tenant.plan.seatsAllowed,
          percentage: (usageMap.seats / tenant.plan.seatsAllowed) * 100,
        },
        storage_gb: {
          used: usageMap.storage_gb,
          limit: tenant.plan.storageGB,
          percentage: (usageMap.storage_gb / tenant.plan.storageGB) * 100,
        },
      },
    });
  } catch (error) {
    logger.error('Error fetching usage:', error);
    res.status(500).json({ error: 'Failed to fetch usage data' });
  }
};