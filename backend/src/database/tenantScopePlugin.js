import mongoose from 'mongoose';

const TENANT_GUARDED_HOOKS = [
  'find',
  'findOne',
  'countDocuments',
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete'
];

export function tenantScopePlugin(schema) {
  if (!schema.path('tenantId')) {
    schema.add({
      tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Tenant',
        required: true,
        index: true
      }
    });
  }

  schema.pre('validate', function ensureTenantIdOnSave(next) {
    if (!this.tenantId) {
      return next(new Error(`Tenant isolation violation: missing tenantId on ${this.constructor.modelName}`));
    }
    return next();
  });

  for (const hook of TENANT_GUARDED_HOOKS) {
    schema.pre(hook, function enforceTenantQueryFilter(next) {
      const options = this.getOptions ? this.getOptions() : {};
      if (options.bypassTenantScope === true) {
        return next();
      }
      const filter = this.getFilter ? this.getFilter() : {};
      if (!filter || !Object.prototype.hasOwnProperty.call(filter, 'tenantId') || !filter.tenantId) {
        return next(
          new Error(`Tenant isolation violation: query "${hook}" executed without tenantId filter`)
        );
      }
      return next();
    });
  }

  schema.pre('aggregate', function enforceTenantAggregateFilter(next) {
    const options = this.options || {};
    if (options.bypassTenantScope === true) {
      return next();
    }
    const pipeline = this.pipeline();
    const firstStage = pipeline?.[0];
    if (!firstStage || !firstStage.$match || !firstStage.$match.tenantId) {
      return next(
        new Error('Tenant isolation violation: aggregate pipeline must begin with $match containing tenantId')
      );
    }
    return next();
  });
}
