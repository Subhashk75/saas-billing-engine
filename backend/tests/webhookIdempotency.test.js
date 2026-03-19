const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const WebhookEvent = require('../src/models/WebhookEvent');
const Invoice = require('../src/models/Invoice');
const stripe = require('../src/config/stripe');

// Mock Stripe
jest.mock('../src/config/stripe', () => ({
  webhooks: {
    constructEvent: jest.fn(),
  },
}));

describe('Webhook Idempotency', () => {
  const mockEvent = {
    id: 'evt_test_123',
    type: 'invoice.paid',
    data: {
      object: {
        id: 'in_test_123',
        amount_paid: 1000,
        currency: 'usd',
        status: 'paid',
        invoice_pdf: 'https://stripe.com/invoice.pdf',
        period_start: 1630454400,
        period_end: 1633046400,
        status_transitions: {
          paid_at: 1630454400,
        },
        subscription: 'sub_test_123',
        metadata: {
          tenantId: new mongoose.Types.ObjectId().toString(),
        },
      },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    stripe.webhooks.constructEvent.mockReturnValue(mockEvent);
  });

  test('Duplicate webhook events are processed only once', async () => {
    // First webhook delivery
    const res1 = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', 'test_sig')
      .send(JSON.stringify(mockEvent))
      .expect(200);

    expect(res1.body.received).toBe(true);

    // Verify webhook event was saved
    const savedEvent = await WebhookEvent.findOne({ stripeEventId: mockEvent.id });
    expect(savedEvent).toBeTruthy();
    expect(savedEvent.status).toBe('processed');

    // Verify invoice was created
    const savedInvoice = await Invoice.findOne({ stripeInvoiceId: mockEvent.data.object.id });
    expect(savedInvoice).toBeTruthy();

    // Second webhook delivery (duplicate)
    const res2 = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', 'test_sig')
      .send(JSON.stringify(mockEvent))
      .expect(200);

    expect(res2.body.duplicate).toBe(true);

    // Verify no duplicate invoice was created
    const invoices = await Invoice.find({ stripeInvoiceId: mockEvent.data.object.id });
    expect(invoices).toHaveLength(1);
  });

  test('Webhook events with same ID but different payload are rejected', async () => {
    // Save first event
    await WebhookEvent.create({
      stripeEventId: mockEvent.id,
      type: mockEvent.type,
      payload: mockEvent,
      status: 'processed',
    });

    // Try to send same event ID with different data
    const differentEvent = { ...mockEvent };
    differentEvent.data.object.amount_paid = 2000;

    stripe.webhooks.constructEvent.mockReturnValue(differentEvent);

    const res = await request(app)
      .post('/api/webhooks/stripe')
      .set('stripe-signature', 'test_sig')
      .send(JSON.stringify(differentEvent))
      .expect(200);

    expect(res.body.duplicate).toBe(true);

    // Verify no update was made
    const invoice = await Invoice.findOne({ stripeInvoiceId: mockEvent.data.object.id });
    expect(invoice.amount).toBe(1000); // Original amount, not 2000
  });
});