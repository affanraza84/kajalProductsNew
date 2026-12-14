# Kajal Bakery — Payment & Authentication Security Audit (`SECURITY_AUDIT.md`)

**Last Updated:** 2026-12-14

---

## 1. Payment Security Controls

1. **Zero Client-Trusted Amounts:**
   - `POST /api/v1/payments/razorpay/order` accepts only `{ orderId }` — never `amount` or `currency`.
   - `amountInPaise` and `currency` are read strictly from the server-created `Order` document in MongoDB.
2. **Secret Protection:**
   - `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` are used exclusively in server-side modules (`src/services/paymentService.ts`, `src/lib/paymentRules.ts`) and are never exposed to client bundles.
   - No card, UPI, or bank details are stored in MongoDB (`Payment` stores only Razorpay order/payment IDs, amounts, and verification metadata).
3. **Cryptographic Verification:**
   - `POST /api/v1/payments/razorpay/verify` verifies `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` using `crypto.timingSafeEqual`.
   - `POST /api/v1/webhooks/razorpay` verifies `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET` using the exact raw request body (`await request.text()`).
4. **Ownership, Amount & Currency Reconciliation:**
   - Both payment creation and verification enforce `{ userId: authUser.userId }` ownership.
   - Verification and webhooks validate `actualAmountInPaise === expectedAmountInPaise` and `currency` before marking `PAID`.
5. **Idempotency & Safe Retries:**
   - Interrupted checkouts reuse an existing `PAYMENT_INITIATED` `Payment` record for the same order and amount.
   - Repeated `verify` calls for an already-`PAID` payment return `{ alreadyVerified: true }` without double-processing.
   - Webhooks deduplicate via `x-razorpay-event-id` stored in `Payment.webhookEventIds`.
   - A `payment.failed` webhook cannot downgrade an already-`PAID` order/payment.
6. **Rate Limiting & Error Masking:**
   - Sliding-window rate limiting (`src/lib/rateLimit.ts`) protects `POST /api/contact`, `POST /api/v1/orders`, `POST /api/v1/payments/razorpay/order`, `POST /api/v1/payments/razorpay/verify`, and `POST /api/v1/custom-orders` (`429 RATE_LIMITED`).
   - Supports optional distributed Upstash Redis REST (`UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`), falling back to in-memory per-instance rate limiting when unconfigured.
   - `handleRouteError()` (`src/utils/apiResponse.ts`) masks all unexpected errors behind `INTERNAL_ERROR` without leaking stack traces or DB error messages.

---

## 2. Native Android (`react-native-razorpay`) + Expo Compatibility

- **SDK Requirement:** The official `react-native-razorpay` package bundles native Android (`com.razorpay:checkout`) and iOS SDKs.
- **Expo Go Compatibility:** **Not compatible with standard Expo Go.** Standard Expo Go does not include the native Razorpay module.
- **Required Expo Setup:** The Android application must use an **Expo Development Build** (`expo-dev-client` with `npx expo prebuild` / EAS Build or local Gradle build).
- **Shared Backend Contract:** Both Web (Razorpay Checkout.js) and Android (`RazorpayCheckout.open(options)`) call the exact same endpoints:
  1. `POST /api/v1/orders`
  2. `POST /api/v1/payments/razorpay/order`
  3. `POST /api/v1/payments/razorpay/verify`
