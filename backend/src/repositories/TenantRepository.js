import mongoose from 'mongoose';

export class TenantRepository {
  constructor(Model, tenantId) {
    if (!tenantId) {
      throw new Error(`TenantRepository(${Model?.modelName || 'Unknown'}) requires a valid tenantId`);
    }
    this.Model = Model;
    this.tenantId =
      typeof tenantId === 'string' ? new mongoose.Types.ObjectId(tenantId) : tenantId;
  }

  scopeFilter(filter = {}) {
    return { ...filter, tenantId: this.tenantId };
  }

  scopePopulate(populate) {
    if (!populate) return null;
    if (Array.isArray(populate)) {
      return populate.map((item) => this.scopePopulate(item));
    }
    const spec = typeof populate === 'string' ? { path: populate } : { ...populate };
    const schemaPath = this.Model.schema.path(spec.path);
    const refName = schemaPath?.options?.ref;
    const refModel = refName ? mongoose.models[refName] : null;
    if (refModel?.schema?.path('tenantId')) {
      spec.match = { ...(spec.match || {}), tenantId: this.tenantId };
    }
    return spec;
  }

  find(filter = {}, { projection = null, sort = { createdAt: -1 }, skip = 0, limit = 20, populate = null, session = null } = {}) {
    let query = this.Model.find(this.scopeFilter(filter), projection)
      .sort(sort)
      .skip(skip)
      .limit(limit);
    const scopedPopulate = this.scopePopulate(populate);
    if (scopedPopulate) query = query.populate(scopedPopulate);
    if (session) query = query.session(session);
    return query;
  }

  findOne(filter = {}, { projection = null, populate = null, session = null } = {}) {
    let query = this.Model.findOne(this.scopeFilter(filter), projection);
    const scopedPopulate = this.scopePopulate(populate);
    if (scopedPopulate) query = query.populate(scopedPopulate);
    if (session) query = query.session(session);
    return query;
  }

  findById(id, options = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Promise.resolve(null);
    }
    return this.findOne({ _id: id }, options);
  }

  countDocuments(filter = {}, { session = null } = {}) {
    const query = this.Model.countDocuments(this.scopeFilter(filter));
    if (session) query.session(session);
    return query;
  }

  async paginate(filter = {}, { page = 1, limit = 20, sort = { createdAt: -1 }, projection = null, populate = null } = {}) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.find(filter, { projection, sort, skip, limit, populate }),
      this.countDocuments(filter)
    ]);
    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  }

  async create(data, session = null) {
    if (Array.isArray(data)) {
      const docs = data.map((item) => ({ ...item, tenantId: this.tenantId }));
      return this.Model.create(docs, session ? { session } : undefined);
    }
    const [doc] = await this.Model.create(
      [{ ...data, tenantId: this.tenantId }],
      session ? { session } : undefined
    );
    return doc;
  }

  updateOneById(id, update, { session = null, newDoc = true } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Promise.resolve(null);
    }
    const sanitizedUpdate = { ...update };
    delete sanitizedUpdate.tenantId;
    if (sanitizedUpdate.$set) {
      delete sanitizedUpdate.$set.tenantId;
    }
    return this.Model.findOneAndUpdate(
      this.scopeFilter({ _id: id }),
      sanitizedUpdate,
      { new: newDoc, runValidators: true, ...(session ? { session } : {}) }
    );
  }

  deleteOneById(id, { session = null } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Promise.resolve(null);
    }
    return this.Model.findOneAndDelete(
      this.scopeFilter({ _id: id }),
      session ? { session } : undefined
    );
  }

  aggregate(pipeline = []) {
    return this.Model.aggregate([{ $match: { tenantId: this.tenantId } }, ...pipeline]);
  }
}
