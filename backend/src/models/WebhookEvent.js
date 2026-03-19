const mongoose = require('mongoose');

const webhookEventSchema = new mongoose.Schema({
  stripeEventId: {
    type: String,
    required: true,
    unique: true,
  },
  type: {
    type: String,
    required: true,
  },
  payload: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  processedAt: Date,
  status: {
    type: String,
    enum: ['pending', 'processed', 'failed'],
    default: 'pending',
  },
  error: String,
  retryCount: {
    type: Number,
    default: 0,
  },
}, {
  timestamps: true,
});

webhookEventSchema.index({ stripeEventId: 1 });
webhookEventSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model('WebhookEvent', webhookEventSchema);