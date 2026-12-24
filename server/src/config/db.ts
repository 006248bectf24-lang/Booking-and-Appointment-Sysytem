import mongoose from 'mongoose';
import { env } from './env';

// Cache connection across serverless invocations (e.g., Vercel Functions)
let cachedConnection: typeof mongoose | null = null;
let connectionPromise: Promise<typeof mongoose> | null = null;

/**
 * Connects to MongoDB Atlas or local MongoDB.
 * Reuses an existing active connection in serverless environments.
 */
export async function connectDatabase(uri: string = env.mongodbUri): Promise<typeof mongoose> {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(uri, {
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 10000,
      })
      .then((conn) => {
        cachedConnection = conn;
        return conn;
      })
      .catch((err) => {
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    cachedConnection = null;
    connectionPromise = null;
  }
}

/**
 * Detects whether the connected MongoDB deployment supports multi-document ACID transactions
 * (Atlas replica sets, Docker replica sets, and MongoMemoryReplSet all support transactions).
 */
export async function supportsTransactions(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const admin = db.admin();
    const hello = await admin.command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}
