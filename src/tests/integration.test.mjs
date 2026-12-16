import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import mongoose from "mongoose";
import Razorpay from "razorpay";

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

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI;
const TEST_MONGODB_DB_NAME =
  process.env.TEST_MONGODB_DB_NAME || "kajal_bakery_test";
const TEST_RAZORPAY_KEY_ID = process.env.TEST_RAZORPAY_KEY_ID;
const TEST_RAZORPAY_KEY_SECRET = process.env.TEST_RAZORPAY_KEY_SECRET;

function assertSafeTestDatabase(uri, dbName) {
  if (!uri) return;
  if (dbName === "affan") {
    throw new Error("Refusing to run destructive integration tests against 'affan' database.");
  }
  if (process.env.MONGODB_URI && uri === process.env.MONGODB_URI) {
    throw new Error("TEST_MONGODB_URI must not match production MONGODB_URI.");
  }
}

function assertSafeTestRazorpayKey(keyId) {
  if (!keyId) return;
  if (!keyId.startsWith("rzp_test_")) {
    throw new Error("Refusing to run integration tests with non-test Razorpay key.");
  }
}

test(
  "MongoDB integration: profile, address ownership, atomic stock, concurrency, rollback, idempotency, payment & webhooks",
  { skip: !TEST_MONGODB_URI ? "TEST_MONGODB_URI not configured" : false },
  async () => {
    assertSafeTestDatabase(TEST_MONGODB_URI, TEST_MONGODB_DB_NAME);

    // Point backend dbConnect() to the isolated test DB
    process.env.MONGODB_URI = TEST_MONGODB_URI;
    process.env.MONGODB_DB_NAME = TEST_MONGODB_DB_NAME;

    if (TEST_RAZORPAY_KEY_ID && TEST_RAZORPAY_KEY_SECRET) {
      assertSafeTestRazorpayKey(TEST_RAZORPAY_KEY_ID);
      process.env.RAZORPAY_KEY_ID = TEST_RAZORPAY_KEY_ID;
      process.env.RAZORPAY_KEY_SECRET = TEST_RAZORPAY_KEY_SECRET;
    } else {
      process.env.RAZORPAY_KEY_ID = "rzp_test_integration_local";
      process.env.RAZORPAY_KEY_SECRET = "integration_local_secret";
    }
    process.env.RAZORPAY_WEBHOOK_SECRET = "integration_webhook_secret";

    const { default: dbConnect } = await import("../lib/dbConnect.ts");
    const { getCustomerProfile, updateCustomerProfile } = await import(
      "../services/profileService.ts"
    );
    const { createOrder } = await import("../services/orderService.ts");
    const { verifyAndCapturePayment, reconcileRazorpayWebhook } = await import(
      "../services/paymentService.ts"
    );
    const { computeRazorpayPaymentSignature } = await import("../lib/paymentRules.ts");
    const { default: Product } = await import("../models/Product.ts");
    const { default: Address } = await import("../models/Address.ts");
    const { default: Cart } = await import("../models/Cart.ts");
    const { default: Order } = await import("../models/Order.ts");
    const { default: Payment } = await import("../models/Payment.ts");
    const { default: CustomerProfile } = await import("../models/CustomerProfile.ts");
    const crypto = await import("node:crypto");

    const conn = await dbConnect();
    assert.equal(conn.connection.readyState, 1);

    // Ensure indexes exist on isolated test DB
    await Promise.all([
      Product.syncIndexes(),
      Order.syncIndexes(),
      Payment.syncIndexes(),
      CustomerProfile.syncIndexes(),
    ]);

    const userA = `test_user_a_${Date.now()}`;
    const userB = `test_user_b_${Date.now()}`;

    try {
      // 1. Profile retrieval/auto-create & address ownership
      const profileA = await getCustomerProfile(userA);
      assert.equal(profileA.userId, userA);

      const addrA = await Address.create({
        userId: userA,
        recipientName: "User A",
        phone: "9876543210",
        line1: "10 Test Road",
        city: "Giridih",
        state: "Jharkhand",
        postalCode: "815301",
      });

      const updatedProfileA = await updateCustomerProfile(userA, {
        defaultAddressId: String(addrA._id),
      });
      assert.equal(updatedProfileA.defaultAddressId, String(addrA._id));

      await assert.rejects(
        () =>
          updateCustomerProfile(userB, {
            defaultAddressId: String(addrA._id),
          }),
        (err) => err?.status === 404
      );

      // 2. Concurrent order creation against stock = 1 (no overselling)
      const limitedProd = await Product.create({
        name: "Limited Truffle Cake",
        slug: `limited-truffle-${Date.now()}`,
        description: "Single item left",
        priceInPaise: 150000,
        category: "cake",
        ingredients: ["Cocoa"],
        images: ["/images/products/cake56.jpg"],
        isAvailable: true,
        stock: 1,
      });

      const concurrentOrders = await Promise.allSettled([
        createOrder(userA, {
          items: [{ productId: String(limitedProd._id), quantity: 1 }],
          addressId: String(addrA._id),
          platform: "android",
        }),
        createOrder(userB, {
          items: [{ productId: String(limitedProd._id), quantity: 1 }],
          platform: "android",
        }),
      ]);

      const fulfilled = concurrentOrders.filter((r) => r.status === "fulfilled");
      const rejected = concurrentOrders.filter((r) => r.status === "rejected");
      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);

      const refreshedLimited = await Product.findById(limitedProd._id).lean();
      assert.equal(refreshedLimited?.stock, 0);

      // 3. Partial failure rollback under concurrency:
      // Both orders pass computeServerOrderQuote (prod1 stock=5, prod2 stock=1) and decrement prod1 (-2 each),
      // only one wins prod2 (1 -> 0); the loser must fail with 409 and roll back its prod1 decrement (+2), leaving prod1.stock === 3.
      const prod1 = await Product.create({
        name: "Rollback Cake 1",
        slug: `rollback-1-${Date.now()}`,
        description: "Rollback test 1",
        priceInPaise: 100000,
        category: "cake",
        ingredients: ["Flour"],
        images: ["/images/products/cake57.jpg"],
        isAvailable: true,
        stock: 5,
      });
      const prod2 = await Product.create({
        name: "Rollback Cake 2",
        slug: `rollback-2-${Date.now()}`,
        description: "Rollback test 2",
        priceInPaise: 100000,
        category: "cake",
        ingredients: ["Sugar"],
        images: ["/images/products/cake58.jpg"],
        isAvailable: true,
        stock: 1,
      });

      const rollbackRace = await Promise.allSettled([
        createOrder(userA, {
          items: [
            { productId: String(prod1._id), quantity: 2 },
            { productId: String(prod2._id), quantity: 1 },
          ],
          addressId: String(addrA._id),
          platform: "android",
        }),
        createOrder(userB, {
          items: [
            { productId: String(prod1._id), quantity: 2 },
            { productId: String(prod2._id), quantity: 1 },
          ],
          shippingAddress: {
            fullName: "Customer B",
            phone: "9876543211",
            addressLine1: "456 Test Lane",
            city: "Mumbai",
            state: "Maharashtra",
            postalCode: "400002",
          },
          platform: "android",
        }),
      ]);

      const rbFulfilled = rollbackRace.filter((r) => r.status === "fulfilled");
      const rbRejected = rollbackRace.filter((r) => r.status === "rejected");
      assert.equal(rbFulfilled.length, 1);
      assert.equal(rbRejected.length, 1);
      assert.equal(rbRejected[0].reason?.status, 409);

      const [prod1After, prod2After] = await Promise.all([
        Product.findById(prod1._id).lean(),
        Product.findById(prod2._id).lean(),
      ]);
      assert.equal(prod1After?.stock, 3);
      assert.equal(prod2After?.stock, 0);

      // 4. Duplicate idempotencyKey race
      const idemKey = `idem_race_${Date.now()}`;
      const [idem1, idem2] = await Promise.all([
        createOrder(userA, {
          items: [{ productId: String(prod1._id), quantity: 1 }],
          addressId: String(addrA._id),
          idempotencyKey: idemKey,
          platform: "android",
        }),
        createOrder(userA, {
          items: [{ productId: String(prod1._id), quantity: 1 }],
          addressId: String(addrA._id),
          idempotencyKey: idemKey,
          platform: "android",
        }),
      ]);

      assert.equal(idem1.order.id, idem2.order.id);
      const prod1AfterIdem = await Product.findById(prod1._id).lean();
      assert.equal(prod1AfterIdem?.stock, 2);

      // 5. Payment verification concurrency + invalid signature + webhook + refund
      const orderId = idem1.order.id;
      const rzpOrderId = `order_int_${Date.now()}`;
      const rzpPaymentId = `pay_int_${Date.now()}`;

      await Cart.create({
        userId: userA,
        items: [{ productId: prod1._id, quantity: 1 }],
      });

      await Payment.create({
        paymentNumber: `PAY-INT-${Date.now()}`,
        userId: userA,
        orderId: new mongoose.Types.ObjectId(orderId),
        razorpayOrderId: rzpOrderId,
        amountInPaise: idem1.order.totalInPaise,
        currency: "INR",
        status: "PAYMENT_INITIATED",
      });

      // Invalid signature rejected
      await assert.rejects(
        () =>
          verifyAndCapturePayment({
            userId: userA,
            razorpayOrderId: rzpOrderId,
            razorpayPaymentId: rzpPaymentId,
            razorpaySignature: "invalid_sig",
          }),
        (err) => err?.status === 400
      );

      const validSig = computeRazorpayPaymentSignature(
        rzpOrderId,
        rzpPaymentId,
        process.env.RAZORPAY_KEY_SECRET
      );

      // Concurrent verification race
      const [cap1, cap2] = await Promise.all([
        verifyAndCapturePayment({
          userId: userA,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: validSig,
        }),
        verifyAndCapturePayment({
          userId: userA,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: validSig,
        }),
      ]);

      const flags = [cap1.alreadyVerified, cap2.alreadyVerified].sort();
      assert.deepEqual(flags, [false, true]);
      assert.equal(cap1.payment.status, "PAID");
      assert.equal(cap2.payment.status, "PAID");
      assert.equal(cap1.order.paymentStatus, "PAID");
      assert.equal(cap2.order.paymentStatus, "PAID");

      const clearedCart = await Cart.findOne({ userId: userA }).lean();
      assert.equal(clearedCart?.items.length, 0);

      // Duplicate webhook & refund webhook reconciliation
      const capturedRaw = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: rzpPaymentId,
              order_id: rzpOrderId,
              amount: idem1.order.totalInPaise,
              currency: "INR",
            },
          },
        },
      });
      const capturedSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(capturedRaw)
        .digest("hex");

      const wh1 = await reconcileRazorpayWebhook({
        rawBody: capturedRaw,
        signature: capturedSig,
        eventId: "evt_cap_1",
      });
      assert.equal(wh1.processed, true);

      const whDup = await reconcileRazorpayWebhook({
        rawBody: capturedRaw,
        signature: capturedSig,
        eventId: "evt_cap_1",
      });
      assert.equal(whDup.duplicate, true);

      const refundRaw = JSON.stringify({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_int_1",
              payment_id: rzpPaymentId,
            },
          },
        },
      });
      const refundSig = crypto
        .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
        .update(refundRaw)
        .digest("hex");

      await reconcileRazorpayWebhook({
        rawBody: refundRaw,
        signature: refundSig,
        eventId: "evt_rfnd_1",
      });

      const refundedOrder = await Order.findById(orderId).lean();
      assert.equal(refundedOrder?.paymentStatus, "REFUNDED");
    } finally {
      await Promise.all([
        Product.deleteMany({ slug: /^(limited-truffle|rollback-1|rollback-2)-/ }),
        Address.deleteMany({ userId: { $in: [userA, userB] } }),
        CustomerProfile.deleteMany({ userId: { $in: [userA, userB] } }),
        Cart.deleteMany({ userId: { $in: [userA, userB] } }),
        Order.deleteMany({ userId: { $in: [userA, userB] } }),
        Payment.deleteMany({ userId: { $in: [userA, userB] } }),
      ]);
      await conn.disconnect();
    }
  }
);

test(
  "Razorpay sandbox integration: creates test order using TEST_RAZORPAY_* credentials",
  {
    skip:
      !TEST_RAZORPAY_KEY_ID || !TEST_RAZORPAY_KEY_SECRET
        ? "TEST_RAZORPAY_KEY_ID / TEST_RAZORPAY_KEY_SECRET not configured"
        : false,
  },
  async () => {
    assertSafeTestRazorpayKey(TEST_RAZORPAY_KEY_ID);
    const razorpay = new Razorpay({
      key_id: TEST_RAZORPAY_KEY_ID,
      key_secret: TEST_RAZORPAY_KEY_SECRET,
    });
    const order = await razorpay.orders.create({
      amount: 10000,
      currency: "INR",
      receipt: `test_${Date.now()}`,
    });
    assert.ok(order.id.startsWith("order_"));
    assert.equal(order.amount, 10000);
  }
);
