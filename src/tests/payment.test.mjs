import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  computeRazorpayPaymentSignature,
  validatePaymentAmountAndCurrency,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../lib/paymentRules.ts";

const TEST_KEY_SECRET = "test_rzp_secret_123456";
const TEST_WEBHOOK_SECRET = "test_webhook_secret_abcdef";

test("verifyRazorpayPaymentSignature accepts valid HMAC-SHA256 signature", () => {
  const orderId = "order_Rzp123456";
  const paymentId = "pay_Rzp987654";
  const signature = computeRazorpayPaymentSignature(
    orderId,
    paymentId,
    TEST_KEY_SECRET
  );

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature,
      keySecret: TEST_KEY_SECRET,
    }),
    true
  );
});

test("verifyRazorpayPaymentSignature rejects invalid signature and wrong order ID", () => {
  const orderId = "order_Rzp123456";
  const paymentId = "pay_Rzp987654";
  const validSig = computeRazorpayPaymentSignature(
    orderId,
    paymentId,
    TEST_KEY_SECRET
  );

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: "tampered_signature_0000",
      keySecret: TEST_KEY_SECRET,
    }),
    false
  );

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: "order_WrongOrder",
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: TEST_KEY_SECRET,
    }),
    false
  );
});

test("validatePaymentAmountAndCurrency detects wrong amount or currency", () => {
  assert.deepEqual(
    validatePaymentAmountAndCurrency({
      expectedAmountInPaise: 289000,
      expectedCurrency: "INR",
      actualAmountInPaise: 289000,
      actualCurrency: "INR",
    }),
    { valid: true }
  );

  const wrongAmount = validatePaymentAmountAndCurrency({
    expectedAmountInPaise: 289000,
    expectedCurrency: "INR",
    actualAmountInPaise: 100,
    actualCurrency: "INR",
  });
  assert.equal(wrongAmount.valid, false);

  const wrongCurrency = validatePaymentAmountAndCurrency({
    expectedAmountInPaise: 289000,
    expectedCurrency: "INR",
    actualAmountInPaise: 289000,
    actualCurrency: "USD",
  });
  assert.equal(wrongCurrency.valid, false);
});

test("verifyRazorpayWebhookSignature validates raw body HMAC and rejects tampered payloads", () => {
  const rawBody = JSON.stringify({
    event: "payment.captured",
    payload: { payment: { entity: { id: "pay_1", order_id: "order_1", amount: 289000 } } },
  });
  const sig = crypto
    .createHmac("sha256", TEST_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody,
      signature: sig,
      webhookSecret: TEST_WEBHOOK_SECRET,
    }),
    true
  );

  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: rawBody.replace("289000", "100"),
      signature: sig,
      webhookSecret: TEST_WEBHOOK_SECRET,
    }),
    false
  );
});
