const mongoose = require('mongoose');

const planSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
  },
  tier: {
    type: String,
    enum: ['free', 'pro', 'enterprise'],
    required: true,
    unique: true,
  },
  price: {
    type: Number,
    required: true,
  },
  interval: {
    type: String,
    enum: ['month', 'year'],
    default: 'month',
  },
  stripePriceId: {
    type: String,
    required: true,
    unique: true,
  },
  limits: {
    seats: {
      type: Number,
      required: true,
    },
    storageGB: {
      type: Number,
      required: true,
    },
    apiCallsPerMonth: {
      type: Number,
      required: true,
    },
  },
  features: [String],
  isActive: {
    type: Boolean,
    default: true,
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Plan', planSchema);