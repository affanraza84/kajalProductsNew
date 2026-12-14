# Kajal Bakery — Android Backend Integration Guide (`ANDROID_BACKEND_INTEGRATION.md`)

This guide defines the exact backend contract for the **Expo / React Native / TypeScript Android application** consuming the shared Next.js backend.

---

## 1. Base API URL

- **Production:** `https://<your-production-domain>`
- **Local Development (Android Emulator):** `http://10.0.2.2:3000`
- **Local Development (Physical Device on LAN):** `http://<your-mac-lan-ip>:3000`

---

## 2. API Version

- All mobile endpoints are versioned under **`/api/v1`**.
- Every `/api/v1/*` response uses the standard envelope:
  - Success: `{ "success": true, "data": { ... } }`
  - Error: `{ "success": false, "error": { "code": "...", "message": "...", "fields"?: { ... } } }`

---

## 3. Clerk Authentication Flow

1. The Android app uses the official **`@clerk/expo`** SDK with the same Clerk Publishable Key (`EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`) as the web app.
2. After the customer signs in via Clerk, call `getToken()` from `useAuth()` to obtain a short-lived Clerk session JWT.
3. Attach that JWT to every authenticated API request.

---

## 4. Bearer Token Requirements

Send the token on every protected request:

```http
Authorization: Bearer <clerk_session_jwt>
Content-Type: application/json
```

- Do **not** send `userId` in query params or request bodies — the backend derives `userId` exclusively from `verifyClerkToken(token)`.
- Unauthenticated requests return `HTTP 401` JSON (never an HTML redirect).

---

## 5. Product Endpoints (Public — No Auth Required)

- `GET /api/v1/products?category=cake|cookie&featured=true&search=...&page=1&limit=24`
- `GET /api/v1/products/:id` (accepts MongoDB `ObjectId`, `legacyId`, or `slug`)
- `GET /api/v1/categories`

---

## 6. Profile Endpoints (Authenticated)

- `GET /api/v1/profile` — returns `{ profile: { id, userId, name, email, phone, defaultAddressId, metadata } }`.
- `PATCH /api/v1/profile` — updates `{ name?, email?, phone?, defaultAddressId?, metadata? }`.

---

## 7. Address Endpoints (Authenticated)

- `GET /api/v1/addresses` — lists customer addresses (sorted with `isDefault` first).
- `POST /api/v1/addresses` — creates `{ label?, recipientName, phone, line1, line2?, city, state, postalCode, country?, deliveryInstructions?, isDefault? }`.
- `PATCH /api/v1/addresses/:id` — updates an address owned by the customer.
- `DELETE /api/v1/addresses/:id` — deletes an address owned by the customer (auto-reassigns default if needed).

---

## 8. Cart & Order Flow (Authenticated)

1. **Cart Sync (`/api/v1/cart` — shared with the website's `CartContext.tsx`):**
   - `GET /api/v1/cart`
   - `POST /api/v1/cart` (`{ productId | legacyId, quantity }`)
   - `PATCH /api/v1/cart` (`{ productId | legacyId, quantity }`)
   - `PUT /api/v1/cart` (`{ items: [{ productId | legacyId, quantity }] }`)
   - `DELETE /api/v1/cart` (or `?productId=...`)
2. **Server Quote (Optional Preview):**
   - `POST /api/v1/orders/quote` (`{ items: [{ productId | legacyId, quantity }], addressId? }`)
   - Returns authoritative `subtotalInPaise`, `deliveryFeeInPaise`, `discountInPaise`, `totalInPaise`.
3. **Create Internal Order:**
   - `POST /api/v1/orders` with `Idempotency-Key: <uuid>` header and `{ items, addressId?, customerName?, customerEmail?, customerPhone?, platform: "android" }`.
   - Returns `201` with `{ order, reused: false }` (or `200` with `reused: true` on retry).

---

## 9. Razorpay Payment Flow (Authenticated)

> **Expo Build Requirement:** `react-native-razorpay` requires an **Expo Development Build** (`expo-dev-client` / `npx expo prebuild` / EAS Build). It does **not** run in standard Expo Go.

1. Call `POST /api/v1/payments/razorpay/order` with `{ orderId }`.
   - Receives `{ razorpayOrderId, amountInPaise, currency, keyId, orderNumber }`.
2. Open native Razorpay Checkout with `RazorpayCheckout.open({ key: keyId, amount: amountInPaise, currency, order_id: razorpayOrderId, name: "Kajal Bakery", ... })`.
3. On native success callback, call `POST /api/v1/payments/razorpay/verify` with:
   ```json
   {
     "razorpay_order_id": "...",
     "razorpay_payment_id": "...",
     "razorpay_signature": "..."
   }
   ```
4. Backend verifies HMAC-SHA256, marks `Payment` & `Order` as `PAID` (`orderStatus: "PROCESSING"`), and clears the user's server cart.

---

## 10. Custom Order Flow (Authenticated)

- `POST /api/v1/custom-orders` — submits `{ customerName, customerPhone, customerEmail?, cakeType, occasion, requestedSize, flavor, designDescription?, referenceImageUrls?, messageOnCake?, deliveryDate }`.
- `GET /api/v1/custom-orders` — paginated list of the customer's custom cake requests.
- `GET /api/v1/custom-orders/:id` — single custom cake request owned by the customer.

---

## 11. Order History (Authenticated)

- `GET /api/v1/orders?page=1&limit=20` — paginated customer orders.
- `GET /api/v1/orders/:id` — single order detail scoped to the authenticated customer.

---

## 12. Error Handling

| HTTP Status | `error.code` | Meaning |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` / `BAD_REQUEST` | Invalid payload, query params, or signature |
| `401` | `UNAUTHORIZED` | Missing, malformed, invalid, or expired Clerk JWT |
| `403` | `FORBIDDEN` | Authenticated user lacks admin permissions |
| `404` | `NOT_FOUND` | Resource missing or not owned by caller |
| `409` | `CONFLICT` | Invalid state transition or duplicate/paid conflict |
| `429` | `RATE_LIMITED` | Too many requests; retry after indicated seconds |
| `500` | `INTERNAL_ERROR` / `SERVICE_UNAVAILABLE` | Server error or missing configuration |

---

## 13. Image URL Conventions

- All `/api/v1/products`, `/api/v1/cart`, and `/api/v1/orders` responses resolve relative `/images/...` paths into **absolute HTTPS URLs** using `NEXT_PUBLIC_APP_URL` (or the incoming request origin).
- Ensure `NEXT_PUBLIC_APP_URL` is set to your public HTTPS domain in production so Android `<Image source={{ uri }} />` loads cleanly.

---

## 14. Example TypeScript API Client

```ts
export async function apiRequest<T>(
  baseUrl: string,
  path: string,
  getToken: () => Promise<string | null>,
  init: RequestInit = {}
): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const json = await res.json();

  if (!res.ok || !json.success) {
    throw new Error(json?.error?.message || `HTTP ${res.status}`);
  }

  return json.data as T;
}
```

---

## 15. Example Successful & Failed Responses

### Success (`200 OK`)
```json
{
  "success": true,
  "data": {
    "categories": [
      { "slug": "cake", "name": "Cakes", "count": 9 },
      { "slug": "cookie", "name": "Cookies", "count": 6 }
    ]
  }
}
```

### Error (`401 Unauthorized`)
```json
{
  "success": false,
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Invalid or expired authentication token"
  }
}
```

### Error (`400 Validation Error`)
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "fields": {
      "postalCode": ["String must contain at least 4 character(s)"]
    }
  }
}
```
