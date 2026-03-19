const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    required: true,
    index: true,
  },
  stripeInvoiceId: {
    type: String,
    required: true,
    unique: true,
  },
  amount: {
    type: Number,
    required: true,
  },
  currency: {
    type: String,
    default: 'usd',
  },
  status: {
    type: String,
    enum: ['draft', 'open', 'paid', 'uncollectible', 'void'],
    required: true,
  },
  pdfUrl: String,
  periodStart: Date,
  periodEnd: Date,
  paidAt: Date,
  metadata: mongoose.Schema.Types.Mixed,
}, {
  timestamps: true,
});

invoiceSchema.index({ tenantId: 1, createdAt: -1 });

module.exports = mongoose.model('Invoice', invoiceSchema);