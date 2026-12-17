import mongoose from 'mongoose';

export async function withTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } catch (err) {
    // Standalone local mongod (non-replica-set) throws IllegalOperation on transactions
    const isStandaloneError =
      err?.code === 20 ||
      err?.codeName === 'IllegalOperation' ||
      /Transaction numbers are only allowed on a replica set/i.test(err?.message || '');
    if (isStandaloneError && process.env.NODE_ENV !== 'production') {
      return fn(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
}
