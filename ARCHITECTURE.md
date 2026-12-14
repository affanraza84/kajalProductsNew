# Kajal Bakery — Target & Current Architecture

## 1. Purpose

This document defines the current architecture of the `kajalProductsNew` Next.js application and the target shared-backend architecture required to support:

1. The **customer-facing website** (Next.js 15 App Router).
2. The **shared REST/JSON backend API** (Next.js Route Handlers under `/api/*`).
3. The **web-based administration platform** (protected `/admin` routes + admin APIs).
4. The **native Android application** (Expo / React Native / TypeScript) consuming the same MongoDB database, product catalogue, order system, and Razorpay payment logic.

---

## 2. Current Architecture (Observed)

```text
┌──────────────────────────────────────────────────────────────────────┐
│                        Next.js 15 App (Web Only)                     │
│                                                                      │
│  Pages: /, /products, /cookies, /outlets, /cart, /contact            │
│  State: CartContext (localStorage "cart"), ReviewContext (in-memory) │
│  Data:  src/data/cakes.ts (9 items), src/data/cookies.ts (6 items)   │
│  Images: /images/products/*.jpg (relative local paths in public/)    │
│  Auth:  ClerkProvider + clerkMiddleware() (no protected routes)      │
└───────────────┬──────────────────────────────────┬───────────────────┘
                │                                  │
                ▼                                  ▼
   POST /api/contact                  POST /api/razorpay/order
   - Uses src/lib/dbConnect.tsx       - Uses Razorpay SDK
   - dbName: "affan"                  - Trusts client `amount`
   - Uses src/models/Contact.ts       - No auth check, no DB order
```

### Current Gaps vs. Multi-Client Requirements

- **No shared product source of truth:** Products live in static TypeScript files (`src/data/cakes.ts`, `src/data/cookies.ts`) with relative `/images/products/...` paths that a native Android app cannot resolve without a base URL or CDN.
- **No server-side order or payment verification:** `POST /api/razorpay/order` accepts `amount` from the client, and `src/app/cart/page.tsx` only shows a toast on Razorpay success without signature verification or MongoDB persistence.
- **Client-only cart & reviews:** `CartContext` uses `localStorage`, and `ReviewContext` uses ephemeral `useState` seeded with hardcoded items.
- **No API authentication / authorization:** `src/middleware.ts` runs `clerkMiddleware()` without `auth.protect()` or bearer-token verification for mobile clients.
- **No admin platform:** Zero `/admin` pages, role checks, or management endpoints exist.

---

## 3. Target Shared-Backend Architecture

```text
┌───────────────────────────┐       ┌──────────────────────────────────┐
│  Web App (Next.js 15)     │       │  Android App (Expo / RN / TS)    │
│  - Customer Storefront    │       │  - Clerk Expo SDK (JWT Bearer)   │
│  - Admin Dashboard (/admin│       │  - Native Razorpay Checkout      │
│  - Clerk Cookie Session   │       │  - Absolute HTTPS Image URLs     │
└─────────────┬─────────────┘       └────────────────┬─────────────────┘
              │                                      │
              │         HTTPS / JSON REST API        │
              └──────────────────┬───────────────────┘
                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                Next.js 15 Route Handlers (/api/v1/*)                 │
│                                                                      │
│  Auth Layer: Clerk `auth()` (supports web cookies + Bearer JWTs)     │
│  Role Guard: `publicMetadata.role === "admin"` for /api/admin/*      │
│                                                                      │
│  Endpoints:                                                          │
│   - GET  /api/products, /api/products/[slugOrId]                     │
│   - GET/PUT/POST/DELETE /api/cart (synced user cart)                 │
│   - POST /api/orders/checkout (server-calculated Razorpay order)     │
│   - POST /api/orders/verify (HMAC-SHA256 signature + DB persist)     │
│   - GET  /api/orders (user order history)                            │
│   - POST /api/contact (existing, hardened)                           │
│   - /api/admin/* (products, orders, contacts, analytics)             │
└────────────────────────────────┬─────────────────────────────────────┘
                                 │
                                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    MongoDB (via Mongoose Singleton)                  │
│  Collections: products, carts, orders, contacts, reviews (optional)  │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 4. Core Architectural Principles

1. **Server-Side Price & Total Authority:** Clients submit `{ productId, quantity }` (or server-side cart). The backend queries `Product` documents from MongoDB, computes totals in paise/INR, creates a `pending` `Order` record, and creates the Razorpay order with the server-computed amount.
2. **Cryptographic Payment Verification:** Razorpay `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` are verified server-side via HMAC-SHA256 using `RAZORPAY_KEY_SECRET` (and optionally Razorpay Webhooks for idempotent reconciliation) before marking an order `paid`.
3. **Unified Auth for Web & Mobile:** Clerk's `auth()` in Next.js Route Handlers validates both browser session cookies and `Authorization: Bearer <clerk_jwt>` headers sent by the Expo/React Native client.
4. **Absolute Media URLs:** Product records store canonical image paths/URLs and API serializers resolve relative `/images/...` paths against `NEXT_PUBLIC_APP_URL` (or CDN/cloud storage) so both Next.js `<Image>` and React Native `<Image>` render seamlessly.
5. **Backward Compatibility for Existing Website:** Existing pages (`/`, `/products`, `/cookies`, `/outlets`, `/cart`, `/contact`) remain operational throughout migration. Legacy endpoints (`/api/contact`, `/api/razorpay/order`) are preserved or cleanly transitioned without breaking the storefront.
