const stripe = require('../config/stripe');
const WebhookEvent = require('../models/WebhookEvent');
const Subscription = require('../models/Subscription');
const Invoice = require('../models/Invoice');
const Tenant = require('../models/Tenant');
const Plan = require('../models/Plan');
const logger = require('../config/logger');

const webhookHandlers = {
  'invoice.paid': async (event) => {
    const invoice = event.data.object;
    
    // Save invoice to database
    const dbInvoice = new Invoice({
      tenantId: invoice.metadata.tenantId,
      stripeInvoiceId: invoice.id,
      amount: invoice.amount_paid,
      currency: invoice.currency,
      status: invoice.status,
      pdfUrl: invoice.invoice_pdf,
      periodStart: new Date(invoice.period_start * 1000),
      periodEnd: new Date(invoice.period_end * 1000),
      paidAt: new Date(invoice.status_transitions.paid_at * 1000),
    });
    await dbInvoice.save();

    // Update subscription status if needed
    if (invoice.subscription) {
      await Subscription.findOneAndUpdate(
        { stripeSubscriptionId: invoice.subscription },
        { status: 'active' }
      );
    }

    logger.info(`Invoice ${invoice.id} paid successfully`);
  },

  'invoice.payment_failed': async (event) => {
    const invoice = event.data.object;
    
    // Mark subscription as past_due
    if (invoice.subscription) {
      const subscription = await Subscription.findOneAndUpdate(
        { stripeSubscriptionId: invoice.subscription },
        { status: 'past_due' }
      );

      if (subscription) {
        // Downgrade tenant to free tier temporarily
        const freePlan = await Plan.findOne({ tier: 'free' });
        await Tenant.findByIdAndUpdate(subscription.tenantId, {
          'plan.tier': 'free',
          'plan.seatsAllowed': freePlan.limits.seats,
          'plan.storageGB': freePlan.limits.storageGB,
          'plan.apiBudget': freePlan.limits.apiCallsPerMonth,
        });
      }
    }

    logger.warn(`Payment failed for invoice ${invoice.id}`);
  },

  'customer.subscription.updated': async (event) => {
    const subscription = event.data.object;
    
    const dbSubscription = await Subscription.findOneAndUpdate(
      { stripeSubscriptionId: subscription.id },
      {
        status: subscription.status,
        currentPeriodStart: new Date(subscription.current_period_start * 1000),
        currentPeriodEnd: new Date(subscription.current_period_end * 1000),
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
      },
      { new: true }
    );

    // Update tenant plan based on subscription
    if (dbSubscription && subscription.items.data[0]) {
      const priceId = subscription.items.data[0].price.id;
      const plan = await Plan.findOne({ stripePriceId: priceId });
      
      if (plan) {
        await Tenant.findByIdAndUpdate(dbSubscription.tenantId, {
          'plan.tier': plan.tier,
          'plan.seatsAllowed': plan.limits.seats,
          'plan.storageGB': plan.limits.storageGB,
          'plan.apiBudget': plan.limits.apiCallsPerMonth,
        });
      }
    }

    logger.info(`Subscription ${subscription.id} updated`);
  },

  'customer.subscription.deleted': async (event) => {
    const subscription = event.data.object;
    
    await Subscription.findOneAndUpdate(
      { stripeSubscriptionId: subscription.id },
      { status: 'canceled' }
    );

    // Downgrade tenant to free plan
    const dbSubscription = await Subscription.findOne({
      stripeSubscriptionId: subscription.id,
    });

    if (dbSubscription) {
      const freePlan = await Plan.findOne({ tier: 'free' });
      await Tenant.findByIdAndUpdate(dbSubscription.tenantId, {
        'plan.tier': 'free',
        'plan.seatsAllowed': freePlan.limits.seats,
        'plan.storageGB': freePlan.limits.storageGB,
        'plan.apiBudget': freePlan.limits.apiCallsPerMonth,
      });
    }

    logger.info(`Subscription ${subscription.id} deleted`);
  },
};

exports.handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    // Verify webhook signature
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    logger.error(`Webhook signature verification failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    // Check for duplicate webhook (idempotency)
    const existingEvent = await WebhookEvent.findOne({ 
      stripeEventId: event.id 
    });

    if (existingEvent) {
      logger.info(`Duplicate webhook event ${event.id} received, skipping`);
      return res.json({ received: true, duplicate: true });
    }

    // Save webhook event
    const webhookEvent = new WebhookEvent({
      stripeEventId: event.id,
      type: event.type,
      payload: event,
      status: 'pending',
    });
    await webhookEvent.save();

    // Process webhook
    const handler = webhookHandlers[event.type];
    if (handler) {
      await handler(event);
      webhookEvent.status = 'processed';
      webhookEvent.processedAt = new Date();
    } else {
      webhookEvent.status = 'processed';
      logger.info(`No handler for webhook type: ${event.type}`);
    }

    await webhookEvent.save();

    res.json({ received: true });
  } catch (error) {
    logger.error('Error processing webhook:', error);
    
    // Update webhook event status
    await WebhookEvent.findOneAndUpdate(
      { stripeEventId: event.id },
      { 
        status: 'failed',
        error: error.message,
      }
    );

    res.status(500).json({ error: 'Webhook processing failed' });
  }
};