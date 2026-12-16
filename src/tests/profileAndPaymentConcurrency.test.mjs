import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import mongoose from "mongoose";

const srcRoot = path.resolve(import.meta.dirname, "..");

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier.startsWith("@/")) {
      const rel = specifier.slice(2);
      const candidates = [
        path.join(srcRoot, `${rel}.ts`),
        path.join(srcRoot, `${rel}.tsx`),
        path.join(srcRoot, rel, "index.ts"),
      ];
      for (const candidate of candidates) {
        try {
          return nextResolve(pathToFileURL(candidate).href, context);
        } catch {
          // try next extension
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

process.env.MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/test";
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_unit";
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "unit_secret_key";

global.mongooseCache = { conn: mongoose, promise: Promise.resolve(mongoose) };

const { getCustomerProfile, updateCustomerProfile } = await import(
  "../services/profileService.ts"
);
const { verifyAndCapturePayment } = await import("../services/paymentService.ts");
const { computeRazorpayPaymentSignature } = await import("../lib/paymentRules.ts");
const { default: CustomerProfile } = await import("../models/CustomerProfile.ts");
const { default: Address } = await import("../models/Address.ts");
const { default: Payment } = await import("../models/Payment.ts");
const { default: Order } = await import("../models/Order.ts");
const { default: Cart } = await import("../models/Cart.ts");

test("Profile: retrieves existing profile and auto-creates missing profile", async () => {
  const originalFindOneAndUpdate = CustomerProfile.findOneAndUpdate;
  const now = new Date();

  try {
    CustomerProfile.findOneAndUpdate = async (filter) => ({
      _id: new mongoose.Types.ObjectId("675c00000000000000000001"),
      userId: filter.userId,
      name: "Affan Raza",
      email: "affan@example.com",
      phone: "9876543210",
      defaultAddressId: null,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    });

    const profile = await getCustomerProfile("user_1");
    assert.equal(profile.userId, "user_1");
    assert.equal(profile.name, "Affan Raza");

    CustomerProfile.findOneAndUpdate = async (filter) => ({
      _id: new mongoose.Types.ObjectId("675c00000000000000000002"),
      userId: filter.userId,
      name: undefined,
      email: undefined,
      phone: undefined,
      defaultAddressId: undefined,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    });

    const missingCreated = await getCustomerProfile("user_new");
    assert.equal(missingCreated.userId, "user_new");
    assert.equal(missingCreated.name, "");
    assert.equal(missingCreated.defaultAddressId, null);
  } finally {
    CustomerProfile.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

test("Profile: accepts owned defaultAddressId and rejects another user's address", async () => {
  const origAddressFindOne = Address.findOne;
  const origProfileFindOneAndUpdate = CustomerProfile.findOneAndUpdate;
  const addrId = "675c000000000000000000aa";
  const now = new Date();

  try {
    Address.findOne = (query) => ({
      lean: async () =>
        query.userId === "user_owner" && query._id === addrId
          ? { _id: new mongoose.Types.ObjectId(addrId), userId: "user_owner" }
          : null,
    });

    CustomerProfile.findOneAndUpdate = async (filter, update) => ({
      _id: new mongoose.Types.ObjectId("675c00000000000000000003"),
      userId: filter.userId,
      defaultAddressId: update.$set.defaultAddressId,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    });

    const updated = await updateCustomerProfile("user_owner", {
      defaultAddressId: addrId,
    });
    assert.equal(updated.defaultAddressId, addrId);

    await assert.rejects(
      () => updateCustomerProfile("user_attacker", { defaultAddressId: addrId }),
      (err) => err?.status === 404 && err?.code === "NOT_FOUND"
    );
  } finally {
    Address.findOne = origAddressFindOne;
    CustomerProfile.findOneAndUpdate = origProfileFindOneAndUpdate;
  }
});

test("Payments: handles first capture, repeated verification, missing records, and concurrent requests", async () => {
  const origPaymentFindOne = Payment.findOne;
  const origPaymentFindOneAndUpdate = Payment.findOneAndUpdate;
  const origOrderFindOne = Order.findOne;
  const origCartFindOneAndUpdate = Cart.findOneAndUpdate;

  const rzpOrderId = "order_rzp_123";
  const rzpPaymentId = "pay_rzp_456";
  const sig = computeRazorpayPaymentSignature(
    rzpOrderId,
    rzpPaymentId,
    process.env.RAZORPAY_KEY_SECRET
  );

  try {
    // 1. Payment record missing -> 404
    Payment.findOne = async () => null;
    await assert.rejects(
      () =>
        verifyAndCapturePayment({
          userId: "user_1",
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: sig,
        }),
      (err) => err?.status === 404 && err?.message === "Payment record not found"
    );

    // 2. Associated order missing -> 404
    Payment.findOne = async () => ({
      _id: "pay_db_1",
      paymentNumber: "PAY-1",
      userId: "user_1",
      orderId: "ord_db_1",
      razorpayOrderId: rzpOrderId,
      amountInPaise: 100,
      currency: "INR",
      status: "PAYMENT_INITIATED",
    });
    Order.findOne = async () => null;

    await assert.rejects(
      () =>
        verifyAndCapturePayment({
          userId: "user_1",
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: sig,
        }),
      (err) => err?.status === 404 && err?.message === "Order not found"
    );

    // 3. First capture + concurrent verification race
    const paymentState = {
      _id: "pay_db_1",
      paymentNumber: "PAY-1",
      userId: "user_1",
      orderId: "ord_db_1",
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: undefined,
      amountInPaise: 100,
      currency: "INR",
      status: "PAYMENT_INITIATED",
    };

    const orderState = {
      _id: "ord_db_1",
      orderNumber: "KB-1",
      userId: "user_1",
      paymentStatus: "PENDING",
      orderStatus: "PENDING",
      totalInPaise: 100,
      currency: "INR",
      razorpayPaymentId: undefined,
      razorpaySignature: undefined,
      async save() {
        return this;
      },
    };

    Payment.findOne = async () => ({ ...paymentState });
    Order.findOne = async () => orderState;
    Cart.findOneAndUpdate = async () => null;

    Payment.findOneAndUpdate = async (filter, update) => {
      if (paymentState.status === "PAID") {
        return null;
      }
      paymentState.status = update.$set.status;
      paymentState.razorpayPaymentId = update.$set.razorpayPaymentId;
      return { ...paymentState };
    };

    const [first, second] = await Promise.all([
      verifyAndCapturePayment({
        userId: "user_1",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      }),
      verifyAndCapturePayment({
        userId: "user_1",
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      }),
    ]);

    const flags = [first.alreadyVerified, second.alreadyVerified].sort();
    assert.deepEqual(flags, [false, true]);
    assert.equal(first.payment.status, "PAID");
    assert.equal(second.payment.status, "PAID");
    assert.equal(first.order.paymentStatus, "PAID");
    assert.equal(second.order.paymentStatus, "PAID");

    // 4. Repeated verification of already-paid payment
    const repeated = await verifyAndCapturePayment({
      userId: "user_1",
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: sig,
    });
    assert.equal(repeated.alreadyVerified, true);
    assert.equal(repeated.payment.status, "PAID");
  } finally {
    Payment.findOne = origPaymentFindOne;
    Payment.findOneAndUpdate = origPaymentFindOneAndUpdate;
    Order.findOne = origOrderFindOne;
    Cart.findOneAndUpdate = origCartFindOneAndUpdate;
  }
});
