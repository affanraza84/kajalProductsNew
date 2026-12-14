# Kajal Bakery — Shared Backend API Contract (`API_CONTRACT.md`)

**Base Path:** `/api/v1`  
**Clients:** Next.js Web Storefront, Web Admin Dashboard, Expo / React Native Android App

---

## Authentication & Authorization Contract

### Supported Clients
- **Web (`@clerk/nextjs`):** Authenticates via Clerk session cookies managed by `clerkMiddleware()`.
- **Android (`@clerk/expo`):** Authenticates via HTTP `Authorization: Bearer <clerk_session_jwt>` header.

### Server-Side Token Verification (`src/lib/auth/index.ts`)
- `verifyClerkToken(token)` verifies the JWT signature, expiry (`exp`), not-before (`nbf`), issuer, and optional `CLERK_JWT_AUDIENCE` / `CLERK_AUTHORIZED_PARTIES` using `@clerk/nextjs/server`'s `verifyToken()`.
- `requireUser(request)` resolves the user from an explicit `Bearer` token first (never falling back to cookies if an `Authorization` header is present) or from the web session.
- `requireAdmin(request)` enforces administrator privileges strictly server-side via:
  1. Clerk Organization role `org_role === "org:admin"`, or
  2. Clerk `publicMetadata.role === "admin"`, or
  3. `ADMIN_USER_IDS` environment variable.
- Client-supplied `userId` or `role` fields in headers, query params, or request bodies are never trusted.

### Auth Error Responses (No HTML Redirects on `/api/*`)
- **Unauthenticated (`401`):** `{ "success": false, "error": { "code": "UNAUTHORIZED", "message": "Authentication required" } }` (or `"Invalid or expired authentication token"`).
- **Authenticated but Forbidden (`403`):** `{ "success": false, "error": { "code": "FORBIDDEN", "message": "Admin access required" } }`.

---

## Response Convention

### Success (`2xx`)
```json
{
  "success": true,
  "data": {}
}
```

### Error (`4xx` / `5xx`)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "fields": {
      "category": ["Invalid enum value"]
    }
  }
}
```

Error codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `BAD_REQUEST`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`.

---

## Public Endpoints (No Auth Required)

### 1. `GET /api/v1/products`
Query params: `category` (`cake` | `cookie`), `featured` (`true` | `false`), `search`, `page` (default `1`), `limit` (1–100, default `24`).  
Returns `{ products, pagination, source }`.

### 2. `GET /api/v1/products/[id]`
Lookup by MongoDB `ObjectId`, `legacyId`, or `slug`.  
Returns `{ product }` or `400` / `404`.

### 3. `GET /api/v1/categories`
Returns `{ categories: [{ slug, name, count }] }`.

---

## Authenticated Endpoints (Clerk Session Cookie or `Authorization: Bearer <jwt>`)

### 4. `GET /api/v1/cart`, `POST /api/v1/cart`, `PATCH /api/v1/cart`, `PUT /api/v1/cart`, `DELETE /api/v1/cart`
Server-synced shopping cart shared by both the Next.js website (`CartContext.tsx`) and Android clients (all totals computed from MongoDB `Product.priceInPaise`). Legacy `/api/cart` remains available for backward compatibility.

### 5. `GET /api/v1/profile` & `PATCH /api/v1/profile`
Retrieves or updates the authenticated customer's profile (`name`, `email`, `phone`, `defaultAddressId`).

### 5. `GET /api/v1/addresses`, `POST /api/v1/addresses`, `PATCH /api/v1/addresses/[id]`, `DELETE /api/v1/addresses/[id]`
Lists, creates, updates, or deletes saved delivery addresses scoped to the authenticated customer (`userId`), automatically managing `isDefault` (including fallback reassignment on delete).

### 6. `POST /api/v1/orders/quote`
Calculates an authoritative server-side order quote (`items`, `subtotalInPaise`, `deliveryFeeInPaise`, `discountInPaise`, `totalInPaise`, `currency`, `deliveryAddress`) from `{ items: [{ productId | legacyId, quantity }], addressId? }`. Never trusts client prices.

### 7. `GET /api/v1/orders` & `POST /api/v1/orders`
- `GET`: Paginated order history (`page`, `limit`) scoped to the authenticated user.
- `POST`: Creates a `PENDING` order with **server-calculated totals**, product & address snapshots, and idempotency support via the `Idempotency-Key` header or `idempotencyKey` body field (`201` on creation, `200` with `reused: true` on duplicate submission).

### 8. `GET /api/v1/orders/[id]`
Retrieves a single order by `ObjectId` scoped to the authenticated user (`404` if not owned by caller).

### 9. `GET /api/v1/custom-orders`, `POST /api/v1/custom-orders`, `GET /api/v1/custom-orders/[id]`
Lists, submits, or retrieves a single custom cake order request (`cakeType`, `occasion`, `requestedSize`, `flavor`, `designDescription`, `referenceImageUrls`, `messageOnCake`, `deliveryDate`) scoped to the authenticated customer.

---

## Admin Endpoints (Server-Side `requireAdmin()` Guarded — `401` / `403`)
- **Products:** `GET/POST /api/admin/products`, `PATCH/DELETE /api/admin/products/[id]`
- **Orders:** `GET /api/admin/orders` (`?status=...`), `GET/PATCH /api/admin/orders/[id]`
- **Custom Orders:** `GET /api/admin/custom-orders` (`?status=...`), `PATCH /api/admin/custom-orders/[id]` (`status`, `adminNotes`)
- **Contacts:** `GET/DELETE /api/admin/contacts`

---

## Razorpay Payment Endpoints

### 10. `POST /api/v1/payments/razorpay/order` (Authenticated)
Accepts `{ "orderId": "ORDER_OBJECT_ID" }`. Validates order ownership and creates (or reuses on interrupted checkout) a Razorpay order using the server-calculated `totalInPaise`.  
Returns `{ paymentId, paymentNumber, orderId, orderNumber, razorpayOrderId, amountInPaise, amountInRupees, currency, keyId, reused }`.

### 11. `POST /api/v1/payments/razorpay/verify` (Authenticated)
Accepts `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`. Verifies HMAC-SHA256 signature, amount, currency, and ownership; marks `Payment` & `Order` as `PAID` (and `Order.orderStatus` as `PROCESSING`); clears user's `Cart`. Idempotent on repeated calls.

### 12. `POST /api/v1/webhooks/razorpay` (Razorpay Signed Webhook)
Verifies `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET` using the raw request body and deduplicates via `x-razorpay-event-id`. Handles `payment.captured`, `payment.failed`, `refund.created`, and `refund.processed`.

> **Android / Expo Note:** `react-native-razorpay` requires an Expo Development Build (`expo-dev-client` / EAS Build) and is not supported in standard Expo Go.
