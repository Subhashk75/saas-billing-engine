const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const UsageRecord = require('../src/models/UsageRecord');
const { generateTestToken, hashPassword } = require('./setup');

describe('Usage Enforcement', () => {
  let tenant, user, token;

  beforeEach(async () => {
    // Create tenant with low API budget
    tenant = await Tenant.create({
      name: 'Test Tenant',
      slug: 'test-tenant',
      billingEmail: 'test@test.com',
      plan: {
        tier: 'free',
        seatsAllowed: 5,
        storageGB: 10,
        apiBudget: 5, // Very low for testing
      },
    });

    user = await User.create({
      tenantId: tenant._id,
      email: 'user@test.com',
      passwordHash: await hashPassword('password123'),
      role: 'owner',
    });

    token = generateTestToken(user._id, tenant._id, 'owner');
  });

  test('API returns 429 when monthly budget exceeded', async () => {
    // Create usage records to exceed budget
    const usageRecords = [];
    for (let i = 0; i < 6; i++) {
      usageRecords.push({
        tenantId: tenant._id,
        metric: 'api_calls',
        value: 1,
        recordedAt: new Date(),
      });
    }
    await UsageRecord.insertMany(usageRecords);

    // Make authenticated request
    const res = await request(app)
      .get('/api/plans')
      .set('Authorization', `Bearer ${token}`)
      .expect(429);

    expect(res.body.error).toContain('API budget exceeded');
    expect(res.body.limit).toBe(5);
    expect(res.body.current).toBe(6);
    expect(res.headers['retry-after']).toBeDefined();
  });

  test('Requests succeed when under budget', async () => {
    // Create usage records under budget
    const usageRecords = [];
    for (let i = 0; i < 3; i++) {
      usageRecords.push({
        tenantId: tenant._id,
        metric: 'api_calls',
        value: 1,
        recordedAt: new Date(),
      });
    }
    await UsageRecord.insertMany(usageRecords);

    // Make authenticated request
    const res = await request(app)
      .get('/api/plans')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toBeInstanceOf(Array);
  });

  test('Usage aggregation works correctly', async () => {
    // Create usage records across different days
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastMonth = new Date(today);
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    await UsageRecord.create([
      {
        tenantId: tenant._id,
        metric: 'api_calls',
        value: 5,
        recordedAt: today,
      },
      {
        tenantId: tenant._id,
        metric: 'api_calls',
        value: 3,
        recordedAt: yesterday,
      },
      {
        tenantId: tenant._id,
        metric: 'api_calls',
        value: 10,
        recordedAt: lastMonth,
      },
      {
        tenantId: tenant._id,
        metric: 'storage_gb',
        value: 2,
        recordedAt: today,
      },
    ]);

    // Get usage report
    const res = await request(app)
      .get('/api/usage/report')
      .set('Authorization', `Bearer ${token}`)
      .query({ interval: 'day' })
      .expect(200);

    expect(res.body.metrics).toBeDefined();
    expect(res.body.metrics.api_calls).toBeDefined();
    expect(res.body.metrics.storage_gb).toBeDefined();

    // Should only include current month data
    const apiCalls = res.body.metrics.api_calls;
    const totalApiCalls = apiCalls.reduce((sum, day) => sum + day.total, 0);
    expect(totalApiCalls).toBe(8); // 5 + 3, excluding last month
  });
});