# Kajal Bakery — Phased Migration & Implementation Plan (`MIGRATION_PLAN.md`)

This plan sequences the backend, web, and admin work into safe, incremental phases so the existing customer website remains functional at every step while enabling the Expo/React Native Android app.

---

## Phase 1: Foundation & Database Hardening

**Goal:** Clean up technical debt and establish a reliable MongoDB + Clerk auth foundation without breaking any existing UI.

- Refactor `src/lib/dbConnect.tsx` → `src/lib/dbConnect.ts` with a `global` cached connection promise and configurable `MONGODB_DB_NAME` (defaulting to existing `"affan"` until explicitly migrated, to avoid data loss).
- Remove duplicate `src/models/contact.tsx` (keep `src/models/Contact.ts`).
- Fix `"Strawberry Bliss"` price in `src/data/cakes.ts` (from `1` to the intended price, e.g., `2890` — confirm with business owner).
- Create `.env.example` documenting all required variables (`MONGODB_URI`, `CLERK_*`, `RAZORPAY_*`, `NEXT_PUBLIC_APP_URL`).
- Add a shared API auth helper (`src/lib/auth.ts`) using Clerk `auth()` (supports both web cookies and mobile `Authorization: Bearer <jwt>`) and an `isAdmin()` check via `sessionClaims.metadata.role === "admin"`.
- Update `src/middleware.ts` to protect `/admin(.*)` and `/api/admin(.*)` while keeping public storefront and `/api/products` accessible.

---

## Phase 2: Product Catalogue Migration (Static → MongoDB)

**Goal:** Make MongoDB the single source of truth for products for both web and Android.

- Create `src/models/Product.ts` (`legacyId`, `slug`, `title`, `description`, `price`, `category`: `"cake" | "cookie"`, `ingredients`, `isFeatured`, `isAvailable`, `image`, `stock`, `timestamps`).
- Create an idempotent seed script (`src/scripts/seedProducts.ts`) importing from `src/data/cakes.ts` and `src/data/cookies.ts`.
- Create `GET /api/products` (with category/featured/search filters) and `GET /api/products/[id]` returning absolute image URLs (resolving relative `/images/...` via `NEXT_PUBLIC_APP_URL`).
- Update `src/app/products/page.tsx`, `src/app/cookies/page.tsx`, and home components (`Cakes.tsx`, `Cookies.tsx`) to fetch from MongoDB/API (with safe fallback during rollout).

---

## Phase 3: Server-Side Cart & Secure Razorpay Order Pipeline

**Goal:** Eliminate client-trusted pricing and persist verified orders in MongoDB.

- Create `src/models/Cart.ts` (keyed by Clerk `userId`, storing `{ productId, quantity }`).
- Create `GET/POST/PATCH/DELETE /api/cart` endpoints so web and Android share the user's cart.
- Update `src/context/CartContext.tsx` to sync with `/api/cart` when signed in (merging `localStorage` guest cart on sign-in).
- Create `src/models/Order.ts` (`userId`, `items` with server-snapshotted `title` & `unitPrice`, `totalAmount`, `currency`, `status`: `"pending" | "paid" | "failed" | "preparing" | "delivered" | "cancelled"`, `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature`, `shippingAddress`, `platform`: `"web" | "android"`).
- Create `POST /api/orders/checkout`:
  1. Verifies Clerk user via `auth()`.
  2. Looks up `Product` prices from MongoDB and computes `totalAmount` server-side.
  3. Creates Razorpay order + `pending` `Order` document.
- Create `POST /api/orders/verify`:
  1. Verifies `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)`.
  2. Updates `Order.status = "paid"` and clears user's `Cart`.
- Create `POST /api/webhooks/razorpay` for asynchronous `payment.captured` / `payment.failed` reconciliation.
- Create `GET /api/orders` for customer order history (web & Android).
- Update `src/app/cart/page.tsx` to use `/api/orders/checkout` + `/api/orders/verify`, prefill Clerk user details, and clear cart on success.

---

## Phase 4: Web Administration Platform (`/admin`)

**Goal:** Provide a web-based admin dashboard for managing the shared store.

- Create admin API routes under `src/app/api/admin/`:
  - `GET/POST /api/admin/products`, `PATCH/DELETE /api/admin/products/[id]`
  - `GET /api/admin/orders`, `PATCH /api/admin/orders/[id]` (update fulfillment status)
  - `GET /api/admin/contacts` (view/manage contact inquiries)
- Build `/admin` UI pages (`src/app/admin/page.tsx`, `products/`, `orders/`, `contacts/`) protected by Clerk admin role.

---

## Phase 5: Android Integration & QA

**Goal:** Connect the Expo / React Native app and verify end-to-end parity.

- Verify Clerk JWT Bearer token flow from Expo (`getToken()`) against `/api/cart`, `/api/orders/checkout`, `/api/orders/verify`, and `/api/orders`.
- Verify absolute image URLs on Android devices.
- Add automated API tests (Vitest / Playwright) covering server-side price calculation, HMAC signature verification, and auth guards.
