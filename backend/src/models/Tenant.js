const mongoose = require('mongoose');

const tenantSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  slug: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  stripeCustomerId: {
    type: String,
    sparse: true,
  },
  plan: {
    tier: {
      type: String,
      enum: ['free', 'pro', 'enterprise'],
      default: 'free',
    },
    seatsAllowed: {
      type: Number,
      default: 5,
    },
    storageGB: {
      type: Number,
      default: 10,
    },
    apiBudget: {
      type: Number,
      default: 10000,
    },
  },
  billingEmail: {
    type: String,
    required: true,
    lowercase: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

// Index for faster queries
tenantSchema.index({ slug: 1 });
tenantSchema.index({ 'plan.tier': 1 });

module.exports = mongoose.model('Tenant', tenantSchema);