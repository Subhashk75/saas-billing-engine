const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const Tenant = require('../src/models/Tenant');
const User = require('../src/models/User');
const { generateTestToken, hashPassword } = require('./setup');

describe('Tenant Isolation', () => {
  let tenant1, tenant2, user1, user2, token1, token2;

  beforeEach(async () => {
    // Create two tenants
    tenant1 = await Tenant.create({
      name: 'Tenant 1',
      slug: 'tenant-1',
      billingEmail: 'tenant1@test.com',
      plan: { tier: 'free', seatsAllowed: 5, storageGB: 10, apiBudget: 10000 },
    });

    tenant2 = await Tenant.create({
      name: 'Tenant 2',
      slug: 'tenant-2',
      billingEmail: 'tenant2@test.com',
      plan: { tier: 'pro', seatsAllowed: 20, storageGB: 100, apiBudget: 50000 },
    });

    // Create users for each tenant
    user1 = await User.create({
      tenantId: tenant1._id,
      email: 'user1@tenant1.com',
      passwordHash: await hashPassword('password123'),
      role: 'owner',
    });

    user2 = await User.create({
      tenantId: tenant2._id,
      email: 'user2@tenant2.com',
      passwordHash: await hashPassword('password123'),
      role: 'admin',
    });

    // Generate tokens
    token1 = generateTestToken(user1._id, tenant1._id, 'owner');
    token2 = generateTestToken(user2._id, tenant2._id, 'admin');
  });

  test('User cannot access another tenant\'s data', async () => {
    // Try to access tenant2's users with tenant1's token
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);

    // Should only see tenant1's users
    expect(res.body.users).toHaveLength(1);
    expect(res.body.users[0].email).toBe('user1@tenant1.com');
    expect(res.body.users[0].tenantId).toBe(tenant1._id.toString());

    // Try to access tenant1's users with tenant2's token
    const res2 = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${token2}`)
      .expect(200);

    expect(res2.body.users).toHaveLength(1);
    expect(res2.body.users[0].email).toBe('user2@tenant2.com');
  });

  test('Cannot access another tenant\'s data even with valid JWT', async () => {
    // Create some data in tenant2
    await User.create({
      tenantId: tenant2._id,
      email: 'another@tenant2.com',
      passwordHash: await hashPassword('password123'),
      role: 'member',
    });

    // Try to fetch tenant2's users using tenant1's token
    // The tenant isolation middleware should automatically filter by tenant1's ID
    const res = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${token1}`)
      .expect(200);

    // Verify we only see tenant1's users
    expect(res.body.users).toHaveLength(1);
    res.body.users.forEach(user => {
      expect(user.tenantId).toBe(tenant1._id.toString());
    });

    // Try to access a specific user from tenant2
    const res2 = await request(app)
      .get(`/api/users/${user2._id}`)
      .set('Authorization', `Bearer ${token1}`)
      .expect(404); // Should not find it
  });

  test('Cannot update another tenant\'s data', async () => {
    // Try to update tenant2's user with tenant1's token
    const res = await request(app)
      .patch(`/api/users/${user2._id}/role`)
      .set('Authorization', `Bearer ${token1}`)
      .send({ role: 'admin' })
      .expect(404); // Should not find the user

    // Verify user2's role hasn't changed
    const updatedUser = await User.findById(user2._id);
    expect(updatedUser.role).toBe('admin'); // Original role
  });
});