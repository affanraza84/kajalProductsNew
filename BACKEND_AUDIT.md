# Kajal Bakery — Backend & Codebase Audit (`BACKEND_AUDIT.md`)

**Audit Date:** 2026-12-14  
**Scope:** Read-only technical audit of `kajalProductsNew` (`src/`, `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`).

---

## 1. Project Structure & Dependencies

- **Framework:** Next.js `^15.1.6` (installed `15.5.9`), React `^19.0.0`, TypeScript `^5`.
- **Auth:** `@clerk/nextjs` `^6.36.5`.
- **Database:** `mongoose` `^8.9.6`.
- **Payments:** `razorpay` `^2.9.6`.
- **UI/Motion/Utils:** `tailwindcss` `^3.4.1`, `framer-motion` `^12.23.26`, `motion` `^12.0.6`, `lucide-react` `^0.562.0`, `react-icons` `^5.4.0`, `sonner` `^2.0.7`, `clsx`, `tailwind-merge`.
- **Unused / Redundant Dependencies in `package.json`:**
  - `express` (`^4.21.2`) — unused; Next.js App Router handles HTTP routing.
  - `axios` (`^1.7.9`) — unused in inspected routes/pages (standard `fetch` is used).
  - `dotenv` (`^16.4.7`) — Next.js loads `.env*` natively.
  - Both `framer-motion` and `motion` are listed.

---

## 2. Existing API Routes

Only two API routes exist under `src/app/api/`:

1. **`POST /api/contact`** (`src/app/api/contact/route.ts`)
   - Checks `process.env.MONGODB_URI` (returns `500` if missing).
   - Calls `dbConnect()`, parses JSON body, validates `name`, `email`, `message` (returns `400` if missing).
   - Creates a `Contact` document via `Contact.create({ name, email, subject: subject || "General Inquiry", message })` and returns `201`.
   - **Gaps:** No rate limiting, no email format validation, no `GET` endpoint for admin viewing, no authentication.

2. **`POST /api/razorpay/order`** (`src/app/api/razorpay/order/route.ts`)
   - Instantiates `new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID || "", key_secret: process.env.RAZORPAY_KEY_SECRET || "" })` inside the handler.
   - Reads `{ amount, currency = 'INR' }` directly from `await request.json()`.
   - Calls `razorpay.orders.create({ amount: amount * 100, currency, receipt: ... })`.
   - **Critical Risks:**
     - **Client-trusted amount:** No server-side price lookup or validation; a malicious client can send `amount: 1`.
     - **Unauthenticated:** No Clerk `auth()` check.
     - **No persistence:** No `Order` document is created in MongoDB.
     - **Missing env guard:** Empty strings passed to `Razorpay` if keys are missing, resulting in generic `500`.

---

## 3. MongoDB Connection Configuration

File: `src/lib/dbConnect.tsx`
- Uses `.tsx` extension despite containing zero JSX (should be `.ts` during refactor).
- Hardcodes `dbName: "affan"` in `mongoose.connect(MONGODB_URI, { dbName: "affan" })`.
- Does **not** use a `global` cached connection/promise pattern (`global.mongoose`). In Next.js serverless/HMR environments, `mongoose.connection.readyState >= 1` does not prevent concurrent connection attempts while `readyState === 2` (connecting).
- Logs `console.warn` instead of throwing if `MONGODB_URI` is empty.

---

## 4. Mongoose Models

- **`src/models/Contact.ts`**: Defines `IContact` (`name`, `email`, `subject` defaulting to `"General Inquiry"`, `message`, `createdAt`). Imported by `src/app/api/contact/route.ts`.
- **`src/models/contact.tsx`**: **Confirmed duplicate.** Defines `IContact` (`name`, `email`, `message`, `{ timestamps: true }`, missing `subject`) and exports `mongoose.models.Contact || mongoose.model<IContact>("Contact", ContactSchema)`. Currently unused, has `.tsx` extension, and creates filename case-collision risk on Linux/Docker deployments.
- **Missing Models:** `Product`, `Order`, `Cart`, `Review` (currently reviews are in-memory `ReviewContext`).

---

## 5. Product Catalogue & Static Data

- **`src/data/cakes.ts`**: 9 static cake objects (`id: 1..9`), all `isFeatured: true`.
  - **Confirmed Bug:** `id: 1` (**"Strawberry Bliss"**) has `"price": 1`, whereas all other cakes (`id: 2..9`) are priced at `2890`.
- **`src/data/cookies.ts`**: 6 static cookie objects (`id: 101..106`), priced `850`–`1530`.
- **Image Paths:** All items use relative paths like `"/images/products/cake95.jpg"`. This works on the Next.js web origin, but **breaks on native Android (Expo/React Native)** unless prefixed with the server's public HTTPS origin or migrated to cloud storage (e.g. Cloudinary/S3).

---

## 6. Cart Implementation

File: `src/context/CartContext.tsx`
- Purely client-side React Context backed by `localStorage.getItem("cart")` / `localStorage.setItem("cart", ...)`.
- Stores `CartItem` (`id`, `title`, `price`, `image`, `quantity`, `description`).
- **Gaps:**
  - Prices are stored in client `localStorage` and used directly for checkout (`getCartTotal()`).
  - Not synced across devices (web ↔ Android) or tied to Clerk `userId`.
  - `clearCart()` is never called after payment.

---

## 7. Clerk Authentication & Protected Routes

- `src/app/layout.tsx`: Wraps the app in `<ClerkProvider>` with custom `signIn.start.title`.
- `src/middleware.ts`: Exports `clerkMiddleware()` with standard Next.js matcher, **but does not call `auth.protect()` on any route**.
- `src/app/products/page.tsx`: Checks `useUser().isSignedIn` on the client before adding to cart, opening `AuthModal` if signed out.
- **Mobile Auth Gap:** No API route calls `auth()` from `@clerk/nextjs/server`. For Expo/React Native, the mobile app will send `Authorization: Bearer <token>`, which Clerk's `auth()` in Next.js Route Handlers can verify server-side once `clerkMiddleware()` and route-level `auth()` checks are wired up.

---

## 8. Razorpay Integration & 9. Checkout Workflow

File: `src/app/cart/page.tsx`
- Loads `https://checkout.razorpay.com/v1/checkout.js` via `<Script>` (from `cart/page.tsx` — note: lines 34–96 handle checkout).
- Sends `amount: getCartTotal()` to `POST /api/razorpay/order`.
- **Confirmed Gaps:**
  1. `handler` only calls `toast.success(...)` with a comment `// Here you would typically save the order to your database`.
  2. **No payment signature verification** (`razorpay_signature` is received in `handler` but never sent to any backend verification endpoint).
  3. **Hardcoded `prefill`** (`name: "Kajal Customer"`, `email: "customer@example.com"`, `contact: "9999999999"`) instead of Clerk user data / shipping form.
  4. **Cart is not cleared** after payment.
  5. **Android Impact:** Native Android (Expo) cannot use `window.Razorpay`; it will use `react-native-razorpay` (or Razorpay WebView checkout) against the exact same `/api/orders/checkout` and `/api/orders/verify` endpoints.

---

## 10. Existing Admin Functionality

- **None.** A search across `src/` for `admin` returned zero matches. There are no `/admin` pages, no role-based access control (`publicMetadata.role`), and no endpoints to manage products, view orders, or read contact submissions.

---

## 11. Environment Variables & Deployment Configuration

- **Observed `process.env` usage in `src/`:**
  - `MONGODB_URI` (`src/lib/dbConnect.tsx`, `src/app/api/contact/route.ts`)
  - `RAZORPAY_KEY_ID` (`src/app/api/razorpay/order/route.ts`)
  - `RAZORPAY_KEY_SECRET` (`src/app/api/razorpay/order/route.ts`)
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`src/app/cart/page.tsx`)
  - Clerk standard vars (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`) used implicitly by `@clerk/nextjs`.
- **Local state:** No `.env.local` or `.env.example` exists in the repo (`.clerk/.tmp/keyless.json` is present for Clerk keyless dev mode).
- **`next.config.ts`:** Configured with `images.remotePatterns` for `images.unsplash.com` only. Uses `module.exports = nextConfig` inside a `.ts` file. CORS headers for `/api/:path*` are commented out (note: native mobile apps don't enforce browser CORS, but web previews/Expo Web might).

---

## 12. Existing Tests & Code Quality Issues

- **Tests:** No unit, integration, or E2E tests exist (`package.json` has no `test` script).
- **TypeScript & Lint:** `tsc --noEmit` and `npm run lint` currently pass, though `eslint.config.mjs` disables `@typescript-eslint/no-unused-vars` and `react/no-unescaped-entities`.
- **Code Quality Findings:**
  - Duplicate `Contact` model (`Contact.ts` vs `contact.tsx`).
  - `.tsx` extensions on non-JSX modules (`dbConnect.tsx`, `contact.tsx`).
  - Typo in `src/context/ReviewContext.tsx` (`"Mouse Cake"`).
  - Hardcoded `dbName: "affan"` in `dbConnect.tsx`.
  - `Strawberry Bliss` price is `1` in `src/data/cakes.ts`.

---

## Reuse / Refactor / Implement / Preserve Summary

| Category | Items |
| --- | --- |
| **Reuse** | Next.js 15 App Router, Clerk `@clerk/nextjs`, Mongoose, Razorpay SDK, existing UI components, `cakes.ts` & `cookies.ts` as seed data, `Contact.ts` schema. |
| **Refactor** | `dbConnect.tsx` → `dbConnect.ts` (cached singleton + configurable DB name); remove duplicate `contact.tsx`; fix `Strawberry Bliss` price (`1`); convert `CartContext` to support authenticated server sync; update `cart/page.tsx` checkout flow. |
| **Implement** | `Product`, `Order`, `Cart` (and optional `Review`) Mongoose models; seed script; `/api/products`, `/api/cart`, `/api/orders/checkout`, `/api/orders/verify`, `/api/webhooks/razorpay`, `/api/admin/*`; Clerk bearer-token auth helper + admin role guard; `/admin` dashboard UI. |
| **Do Not Change** | Public storefront visual design (`/`, `/outlets`, `/cookies`, `/contact` UI), existing Tailwind theme, static product images in `public/images/`. |
