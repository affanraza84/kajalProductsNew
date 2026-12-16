import test from "node:test";
import assert from "node:assert/strict";

import { resolveMongoDbName } from "../lib/dbConnect.ts";

test("resolveMongoDbName requires explicit non-production dbName in staging/preview", () => {
  assert.throws(
    () => resolveMongoDbName({ VERCEL_ENV: "preview" }),
    /must be explicitly configured/
  );

  assert.throws(
    () =>
      resolveMongoDbName({
        VERCEL_ENV: "preview",
        MONGODB_DB_NAME: "affan",
      }),
    /cannot connect to the production database/
  );

  assert.throws(
    () =>
      resolveMongoDbName({
        VERCEL_GIT_COMMIT_REF: "staging",
        MONGODB_DB_NAME: "affan",
      }),
    /cannot connect to the production database/
  );

  assert.equal(
    resolveMongoDbName({
      VERCEL_ENV: "preview",
      MONGODB_DB_NAME: "kajal_bakery_staging",
    }),
    "kajal_bakery_staging"
  );
});

test("resolveMongoDbName preserves production fallback behavior", () => {
  assert.equal(
    resolveMongoDbName({ VERCEL_ENV: "production" }),
    "affan"
  );
  assert.equal(
    resolveMongoDbName({ VERCEL_ENV: "production", MONGODB_DB_NAME: "affan" }),
    "affan"
  );
});
