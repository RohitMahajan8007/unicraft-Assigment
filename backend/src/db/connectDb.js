import mongoose from 'mongoose';

let mongoConnected = false;

export function isMongoConnected() {
  return mongoConnected && mongoose.connection.readyState === 1;
}

/**
 * Connects to MongoDB if MONGO_URI is provided and reachable.
 * Gracefully falls back to local JSON persistence when MongoDB is offline.
 */
export async function connectDb(uri = process.env.MONGO_URI) {
  if (!uri) {
    mongoConnected = false;
    return { connected: false, mode: 'local-json' };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
      connectTimeoutMS: 3000,
    });
    mongoConnected = true;
    console.log('[DB] Connected to MongoDB successfully.');
    return { connected: true, mode: 'mongodb' };
  } catch (err) {
    mongoConnected = false;
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      `[DB] MongoDB unavailable (${message}). Using local JSON store fallback (scraper-store.json).`,
    );
    return { connected: false, mode: 'local-json', reason: message };
  }
}

export async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  mongoConnected = false;
}
