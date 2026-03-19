const mongoose = require('mongoose');

/**
 * Middleware to enforce tenant isolation on all database queries
 * This is applied globally to ensure no cross-tenant data leakage
 */
const tenantIsolationMiddleware = (req, res, next) => {
  // Skip for non-tenant routes
  if (!req.user || !req.user.tenantId) {
    return next();
  }

  // Store original query methods
  const originalFind = mongoose.Query.prototype.find;
  const originalFindOne = mongoose.Query.prototype.findOne;
  const originalFindById = mongoose.Query.prototype.findById;
  const originalFindOneAndUpdate = mongoose.Query.prototype.findOneAndUpdate;
  const originalFindByIdAndUpdate = mongoose.Query.prototype.findByIdAndUpdate;
  const originalFindOneAndDelete = mongoose.Query.prototype.findOneAndDelete;
  const originalFindByIdAndDelete = mongoose.Query.prototype.findByIdAndDelete;
  const originalCount = mongoose.Query.prototype.count;
  const originalCountDocuments = mongoose.Query.prototype.countDocuments;

  // Override find methods to automatically add tenantId filter
  mongoose.Query.prototype.find = function() {
    if (this.model.modelName !== 'Tenant' && this.model.modelName !== 'WebhookEvent') {
      if (!this._conditions.tenantId) {
        this._conditions.tenantId = req.user.tenantId;
      }
    }
    return originalFind.apply(this, arguments);
  };

  mongoose.Query.prototype.findOne = function() {
    if (this.model.modelName !== 'Tenant' && this.model.modelName !== 'WebhookEvent') {
      if (!this._conditions.tenantId) {
        this._conditions.tenantId = req.user.tenantId;
      }
    }
    return originalFindOne.apply(this, arguments);
  };

  mongoose.Query.prototype.findById = function(id) {
    if (this.model.modelName !== 'Tenant' && this.model.modelName !== 'WebhookEvent') {
      this._conditions = {
        _id: id,
        tenantId: req.user.tenantId,
      };
      return this;
    }
    return originalFindById.apply(this, [id]);
  };

  // Override update methods
  mongoose.Query.prototype.findOneAndUpdate = function() {
    if (this.model.modelName !== 'Tenant' && this.model.modelName !== 'WebhookEvent') {
      if (!this._conditions.tenantId) {
        this._conditions.tenantId = req.user.tenantId;
      }
    }
    return originalFindOneAndUpdate.apply(this, arguments);
  };

  // Continue to next middleware
  res.on('finish', () => {
    // Restore original methods after response is sent
    mongoose.Query.prototype.find = originalFind;
    mongoose.Query.prototype.findOne = originalFindOne;
    mongoose.Query.prototype.findById = originalFindById;
    mongoose.Query.prototype.findOneAndUpdate = originalFindOneAndUpdate;
    mongoose.Query.prototype.findByIdAndUpdate = originalFindByIdAndUpdate;
    mongoose.Query.prototype.findOneAndDelete = originalFindOneAndDelete;
    mongoose.Query.prototype.findByIdAndDelete = originalFindByIdAndDelete;
    mongoose.Query.prototype.count = originalCount;
    mongoose.Query.prototype.countDocuments = originalCountDocuments;
  });

  next();
};

module.exports = tenantIsolationMiddleware;