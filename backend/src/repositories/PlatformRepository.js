import mongoose from 'mongoose';

export class PlatformRepository {
  constructor(Model) {
    this.Model = Model;
  }

  find(filter = {}, { projection = null, sort = { createdAt: -1 }, skip = 0, limit = 20, populate = null, session = null } = {}) {
    let query = this.Model.find(filter, projection).sort(sort).skip(skip).limit(limit);
    if (populate) query = query.populate(populate);
    if (session) query = query.session(session);
    return query;
  }

  findOne(filter = {}, { projection = null, populate = null, session = null } = {}) {
    let query = this.Model.findOne(filter, projection);
    if (populate) query = query.populate(populate);
    if (session) query = query.session(session);
    return query;
  }

  findById(id, options = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Promise.resolve(null);
    }
    return this.findOne({ _id: id }, options);
  }

  countDocuments(filter = {}) {
    return this.Model.countDocuments(filter);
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
      return this.Model.create(data, session ? { session } : undefined);
    }
    const [doc] = await this.Model.create([data], session ? { session } : undefined);
    return doc;
  }

  updateOneById(id, update, { session = null, newDoc = true } = {}) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Promise.resolve(null);
    }
    return this.Model.findOneAndUpdate(
      { _id: id },
      update,
      { new: newDoc, runValidators: true, ...(session ? { session } : {}) }
    );
  }
}
