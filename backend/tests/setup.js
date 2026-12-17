import fs from 'node:fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test_tenant_access_secret_key_that_is_at_least_32_chars_01';
process.env.JWT_REFRESH_SECRET = 'test_tenant_refresh_secret_key_that_is_at_least_32_chars_02';
process.env.PLATFORM_JWT_ACCESS_SECRET = 'test_platform_access_secret_key_that_is_at_least_32_chars_03';
process.env.PLATFORM_JWT_REFRESH_SECRET = 'test_platform_refresh_secret_key_that_is_at_least_32_chars_04';
process.env.BCRYPT_SALT_ROUNDS = '4';

const systemMongodPath = 'C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe';
if (fs.existsSync(systemMongodPath)) {
  process.env.MONGOMS_SYSTEM_BINARY = systemMongodPath;
}

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({}, { bypassTenantScope: true });
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
