import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

export async function connectDB(overrideUri = null) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let uri = overrideUri || env.mongodbUri;

  if (!overrideUri && env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log(`[DB] Connected to in-memory MongoDB (${uri})`);
  }

  await mongoose.connect(uri);
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
