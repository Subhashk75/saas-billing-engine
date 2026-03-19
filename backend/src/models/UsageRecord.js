const mongoose = require('mongoose');

const usageRecordSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true,
  },
  metric: {
    type: String,
    enum: ['api_calls', 'storage_gb', 'seats'],
    required: true,
  },
  value: {
    type: Number,
    required: true,
    min: 0,
  },
  recordedAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
  },
});

// Compound index for efficient aggregation
usageRecordSchema.index({ tenantId: 1, metric: 1, recordedAt: 1 });

module.exports = mongoose.model('UsageRecord', usageRecordSchema);