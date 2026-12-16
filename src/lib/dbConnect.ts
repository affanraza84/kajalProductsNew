import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

const PRODUCTION_DB_NAME = "affan";

export function resolveMongoDbName(
  env: Record<string, string | undefined> = process.env
): string {
  const isStagingOrPreview =
    env.VERCEL_ENV === "preview" ||
    env.APP_ENV === "staging" ||
    env.VERCEL_GIT_COMMIT_REF === "staging";

  const configuredDbName = env.MONGODB_DB_NAME?.trim();

  if (isStagingOrPreview) {
    if (!configuredDbName) {
      throw new Error(
        "MONGODB_DB_NAME must be explicitly configured for staging/preview deployments."
      );
    }
    if (configuredDbName === PRODUCTION_DB_NAME) {
      throw new Error(
        `Safety guard: staging/preview deployments cannot connect to the production database "${PRODUCTION_DB_NAME}".`
      );
    }
    return configuredDbName;
  }

  return configuredDbName || PRODUCTION_DB_NAME;
}

async function dbConnect(): Promise<typeof mongoose> {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI environment variable is not defined.");
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const dbName = resolveMongoDbName();
    cached.promise = mongoose.connect(mongoUri, {
      dbName,
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 10000,
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    throw error;
  }

  return cached.conn;
}

export default dbConnect;
