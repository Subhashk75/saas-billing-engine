const Tenant = require('../models/Tenant');

exports.getCurrentTenant = async (req, res) => {
  try {
    const tenant = await Tenant.findById(req.user.tenantId);
    
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    res.json({
      id: tenant._id,
      name: tenant.name,
      slug: tenant.slug,
      plan: tenant.plan,
      billingEmail: tenant.billingEmail,
      createdAt: tenant.createdAt,
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch tenant' });
  }
};