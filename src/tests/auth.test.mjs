import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { verifyToken } from "@clerk/backend";

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signRs256Jwt(payload, privateKeyPem) {
  const header = { alg: "RS256", typ: "JWT", cat: "cl_B7d4PD111AAA" };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(signingInput)
    .sign(privateKeyPem);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const { privateKey: wrongPrivateKey } = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

test("verifyToken succeeds for valid customer Clerk-shaped JWT", async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signRs256Jwt(
    {
      sub: "user_customer_123",
      iat: now - 10,
      nbf: now - 10,
      exp: now + 300,
      iss: "https://clerk.example.com",
      azp: "expo-android-app",
    },
    privateKey
  );

  const payload = await verifyToken(token, {
    jwtKey: publicKey,
    authorizedParties: ["expo-android-app"],
  });

  assert.equal(payload.sub, "user_customer_123");
  assert.equal(payload.azp, "expo-android-app");
});

test("verifyToken rejects JWT signed with wrong key (invalid signature)", async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signRs256Jwt(
    {
      sub: "user_attacker",
      iat: now - 10,
      exp: now + 300,
    },
    wrongPrivateKey
  );

  await assert.rejects(() => verifyToken(token, { jwtKey: publicKey }));
});

test("verifyToken rejects expired JWT", async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signRs256Jwt(
    {
      sub: "user_customer_123",
      iat: now - 600,
      exp: now - 120,
    },
    privateKey
  );

  await assert.rejects(() => verifyToken(token, { jwtKey: publicKey }));
});

test("verifyToken rejects JWT from unauthorized party (azp mismatch)", async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signRs256Jwt(
    {
      sub: "user_customer_123",
      iat: now - 10,
      exp: now + 300,
      azp: "untrusted-client",
    },
    privateKey
  );

  await assert.rejects(() =>
    verifyToken(token, {
      jwtKey: publicKey,
      authorizedParties: ["expo-android-app"],
    })
  );
});

test("admin claim checks reject non-admin customer and accept org:admin or metadata.role", async () => {
  const now = Math.floor(Date.now() / 1000);
  const customerToken = signRs256Jwt(
    {
      sub: "user_customer_123",
      iat: now - 10,
      exp: now + 300,
      role: "admin", // untrusted top-level claim must not grant admin
    },
    privateKey
  );
  const adminToken = signRs256Jwt(
    {
      sub: "user_admin_999",
      iat: now - 10,
      exp: now + 300,
      org_role: "org:admin",
    },
    privateKey
  );

  const customerPayload = await verifyToken(customerToken, { jwtKey: publicKey });
  const adminPayload = await verifyToken(adminToken, { jwtKey: publicKey });

  const isCustomerAdmin =
    customerPayload.org_role === "org:admin" ||
    customerPayload.metadata?.role === "admin";
  const isAdminUser =
    adminPayload.org_role === "org:admin" ||
    adminPayload.metadata?.role === "admin";

  assert.equal(isCustomerAdmin, false);
  assert.equal(isAdminUser, true);
});
