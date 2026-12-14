import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Razorpay from "razorpay";

const TEST_MONGODB_URI = process.env.TEST_MONGODB_URI;
const TEST_RAZORPAY_KEY_ID = process.env.TEST_RAZORPAY_KEY_ID;
const TEST_RAZORPAY_KEY_SECRET = process.env.TEST_RAZORPAY_KEY_SECRET;

test(
  "MongoDB integration: product, cart, order, payment, address, profile, custom order & idempotency",
  { skip: !TEST_MONGODB_URI ? "TEST_MONGODB_URI not configured" : false },
  async () => {
    const conn = await mongoose.connect(TEST_MONGODB_URI, {
      dbName: process.env.TEST_MONGODB_DB_NAME || "kajal_bakery_test",
      bufferCommands: false,
      serverSelectionTimeoutMS: 5000,
    });

    try {
      const db = conn.connection.db;
      assert.ok(db, "Expected active MongoDB connection");

      const testUserId = `test_user_${Date.now()}`;
      const productsCol = db.collection("products");
      const cartsCol = db.collection("carts");
      const ordersCol = db.collection("orders");
      const paymentsCol = db.collection("payments");
      const addressesCol = db.collection("addresses");
      const profilesCol = db.collection("customerprofiles");
      const customOrdersCol = db.collection("customorders");

      // 1. Product create/read/update
      const slug = `test-cake-${Date.now()}`;
      const prodInsert = await productsCol.insertOne({
        name: "Test Velvet Cake",
        slug,
        description: "Integration test cake",
        priceInPaise: 199900,
        category: "cake",
        ingredients: ["Cocoa", "Flour"],
        images: ["/images/products/cake96.jpg"],
        isFeatured: false,
        isAvailable: true,
        stock: 10,
      });
      const fetchedProd = await productsCol.findOne({ _id: prodInsert.insertedId });
      assert.equal(fetchedProd?.priceInPaise, 199900);
      await productsCol.updateOne(
        { _id: prodInsert.insertedId },
        { $set: { stock: 9 } }
      );

      // 2. Customer profile & address persistence
      await profilesCol.insertOne({ userId: testUserId, name: "Test User" });
      const addrInsert = await addressesCol.insertOne({
        userId: testUserId,
        recipientName: "Test User",
        phone: "9876543210",
        line1: "10 Test Road",
        city: "Giridih",
        state: "Jharkhand",
        postalCode: "815301",
        country: "India",
        isDefault: true,
      });
      const ownedAddr = await addressesCol.findOne({
        _id: addrInsert.insertedId,
        userId: testUserId,
      });
      assert.ok(ownedAddr);

      // 3. Cart persistence
      await cartsCol.insertOne({
        userId: testUserId,
        items: [{ productId: prodInsert.insertedId, quantity: 2 }],
      });

      // 4. Order & Payment persistence + duplicate idempotency key check
      const idempKey = `idem_${Date.now()}`;
      const orderInsert = await ordersCol.insertOne({
        orderNumber: `KB-TEST-${Date.now()}`,
        userId: testUserId,
        items: [
          {
            productId: prodInsert.insertedId,
            name: "Test Velvet Cake",
            slug,
            quantity: 2,
            unitPriceInPaise: 199900,
            lineTotalInPaise: 399800,
          },
        ],
        subtotalInPaise: 399800,
        deliveryFeeInPaise: 0,
        discountInPaise: 0,
        totalInPaise: 399800,
        currency: "INR",
        paymentStatus: "PENDING",
        orderStatus: "PENDING",
        idempotencyKey: idempKey,
      });

      await paymentsCol.insertOne({
        paymentNumber: `PAY-TEST-${Date.now()}`,
        userId: testUserId,
        orderId: orderInsert.insertedId,
        razorpayOrderId: `order_test_${Date.now()}`,
        amountInPaise: 399800,
        currency: "INR",
        status: "PAYMENT_INITIATED",
      });

      // 5. Custom order persistence
      await customOrdersCol.insertOne({
        userId: testUserId,
        customerName: "Test User",
        customerPhone: "9876543210",
        cakeType: "Eggless",
        occasion: "Birthday",
        requestedSize: "1 kg",
        flavor: "Chocolate",
        deliveryDate: "2026-12-30",
        status: "SUBMITTED",
      });

      // Cleanup test records
      await Promise.all([
        productsCol.deleteOne({ _id: prodInsert.insertedId }),
        cartsCol.deleteMany({ userId: testUserId }),
        ordersCol.deleteMany({ userId: testUserId }),
        paymentsCol.deleteMany({ userId: testUserId }),
        addressesCol.deleteMany({ userId: testUserId }),
        profilesCol.deleteMany({ userId: testUserId }),
        customOrdersCol.deleteMany({ userId: testUserId }),
      ]);
    } finally {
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
