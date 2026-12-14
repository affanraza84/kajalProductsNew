# Production Bug Report — Product Visibility & API 500 (`PRODUCT_VISIBILITY_BUG_REPORT.md`)

**Date:** 2026-12-14  
**Affected Production URL:** `https://kajal-products-new.vercel.app/`

---

## 1. Exact Root Cause

1. **Primary Cause of Production HTTP 500 (`/api/v1/products` and `/api/v1/categories`):**
   - Both endpoints connect to MongoDB via `dbConnect()` (`src/lib/dbConnect.ts`).
   - Because `getActiveProducts()` and `getCategories()` both have an explicit `if (!process.env.MONGODB_URI)` static-fallback branch that returns `HTTP 200`, the fact that **both** endpoints return `HTTP 500` (`INTERNAL_ERROR`) on `https://kajal-products-new.vercel.app` proves `MONGODB_URI` **is** defined in Vercel Production, and `mongoose.connect(MONGODB_URI, ...)` is failing from Vercel's serverless runtime.
   - Testing the exact same `MONGODB_URI` + `MONGODB_DB_NAME="affan"` from local `.env.local` succeeded immediately (`readyState: 1`, `15` products returned), indicating the production failure is **MongoDB Atlas Network Access (IP Allowlist)** blocking Vercel's dynamic serverless IPs (or an outdated/different `MONGODB_URI` / `MONGODB_DB_NAME` in Vercel Production Environment Variables).

2. **Secondary Cause Affecting Product Image Rendering (once API 500 is resolved):**
   - Inspection of the `products` collection in MongoDB Atlas showed that all 15 seeded documents had their `images` field saved with a transient Vercel preview URL (`https://kajal-products-rjnorcoox-mohammad-affan-razas-projects.vercel.app/images/products/*.jpg`), which returns `HTTP 302` (Vercel SSO redirect) to unauthenticated browsers/mobile clients.
   - Fixed in code via `normalizeImagePath()` in `src/lib/productService.ts` so transient `*.vercel.app/images/...` / `localhost` URLs normalize back to `/images/...` in `imagePaths` and resolve cleanly against `NEXT_PUBLIC_APP_URL` / request origin in `images`.

3. **Frontend Error-Handling Gap (`src/hooks/useProducts.ts` & `src/app/products/page.tsx`):**
   - `useProducts.ts` previously did not check `res.ok` or expose `error`, so an HTTP 500 from `/api/v1/products` was indistinguishable from an empty catalogue.

---

## 2. Evidence from Vercel & Live Probes

- **Vercel CLI:** Not installed or authenticated on this machine (`which vercel` → `vercel not found`), so Vercel dashboard function logs could not be pulled directly.
- **Live Production Probes (`curl`):**
  - `GET https://kajal-products-new.vercel.app/api/v1/products?limit=5` → `HTTP 500` (`2.34s`, `{"success":false,"error":{"code":"INTERNAL_ERROR","message":"An unexpected error occurred"}}`)
  - `GET https://kajal-products-new.vercel.app/api/v1/categories` → `HTTP 500` (`{"success":false,"error":{"code":"INTERNAL_ERROR","message":"An unexpected error occurred"}}`)
  - `GET https://kajal-products-rjnorcoox-mohammad-affan-razas-projects.vercel.app/images/products/cake95.jpg` → `HTTP 302` (SSO redirect)

---

## 3. Files Inspected

- `src/app/api/v1/products/route.ts`
- `src/app/api/v1/categories/route.ts`
- `src/lib/productService.ts`
- `src/lib/dbConnect.ts`
- `src/models/Product.ts`
- `src/hooks/useProducts.ts`
- `src/app/products/page.tsx`

---

## 4. Changes Made (Local Repository — Not Yet Pushed/Deployed)

1. **`src/lib/productService.ts`:**
   - Added `normalizeImagePath()` to strip transient `*.vercel.app` / `localhost` origins back to `/images/...`, ensuring `imagePaths` always contains clean same-origin paths and `images` resolves using `NEXT_PUBLIC_APP_URL` or `requestOrigin`.
   - Updated `getStaticSeedProducts()` to store relative `/images/...` paths instead of baking a transient request `origin` into MongoDB.
2. **`src/hooks/useProducts.ts`:**
   - Added `res.ok` / `payload?.success === false` checks, safe error logging, and exposed `{ products, loading, error }`.
3. **`src/app/products/page.tsx`:**
   - Added distinct loading, API error, and empty-catalogue UI states (without falling back to fake products).
   - Added `onError` image fallback (`/hero-cake.png`) on product cards.

---

## 5. MongoDB Connectivity Status

- **Local (`MONGODB_URI` from `.env.local`, `dbName: "affan"`):** **Connected (`readyState: 1`)**; collections present: `products`, `orders`, `payments`, `carts`, `addresses`, `customerprofiles`, `customorders`, `contacts`.
- **Vercel Production (`kajal-products-new.vercel.app`):** **Failing (`HTTP 500`)** — requires verifying MongoDB Atlas Network Access (`0.0.0.0/0` allowlisted) and confirming `MONGODB_URI` / `MONGODB_DB_NAME` in Vercel Production Environment Variables.

---

## 6. Product Data Verification (Observed in MongoDB `affan.products`)

- **Total products:** `15`
- **Available (`isAvailable: true`):** `15`
- **Cakes (`category: "cake"`):** `9` (all `289000` paise / ₹2,890)
- **Cookies (`category: "cookie"`):** `6` (`85000`–`153000` paise / ₹850–₹1,530)
- **Image field values:** All 15 documents currently store `https://kajal-products-rjnorcoox-mohammad-affan-razas-projects.vercel.app/images/products/<file>.jpg`; `normalizeImagePath()` now corrects this at serialization time without mutating production DB records.

---

## 7. Image URL Verification (Production Domain)

- `https://kajal-products-new.vercel.app/images/products/cake95.jpg` → **HTTP 200**
- `https://kajal-products-new.vercel.app/images/products/cake56.jpg` → **HTTP 200**
- `https://kajal-products-new.vercel.app/images/products/cookie15.jpg` → **HTTP 200**

---

## 8. Test Results

- **`npx tsc --noEmit`:** Passed (`exit code 0`)
- **`npm run lint`:** Passed (`No ESLint warnings or errors`)
- **`npm test`:** `22 passed, 0 failed, 2 skipped` (`integration.test.mjs` skipped — no `TEST_MONGODB_URI` / `TEST_RAZORPAY_*`)
- **`npm run build`:** Passed (`✓ Generating static pages (26/26)`, `exit code 0`)
- **Local Production Server (`next start -p 3005` with `.env.local`):**
  - `GET /api/v1/categories` → `200` (`cake: 9`, `cookie: 6`)
  - `GET /api/v1/products?limit=2` → `200` (`source: "mongodb"`, `imagePaths: ["/images/products/cake95.jpg"]`)
- **Live Production (`https://kajal-products-new.vercel.app`):** **Still returning HTTP 500** until the deployment steps below are completed.

---

## 9. Remaining Deployment Steps (Requires Your Action / Approval)

1. **MongoDB Atlas Network Access:** Ensure `0.0.0.0/0` (or Vercel IP ranges) is allowlisted under **Security → Network Access** in MongoDB Atlas.
2. **Vercel Production Environment Variables:** Verify `MONGODB_URI`, `MONGODB_DB_NAME=affan`, and `NEXT_PUBLIC_APP_URL=https://kajal-products-new.vercel.app` are set for the **Production** environment in Vercel Project Settings.
3. **Deploy Code Fix:** Approve pushing the `productService.ts`, `useProducts.ts`, and `products/page.tsx` fixes to GitHub and redeploying on Vercel, then re-test `https://kajal-products-new.vercel.app/api/v1/products?limit=5` and `/api/v1/categories`.
