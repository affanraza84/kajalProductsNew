# Kajal Bakery — Shared Backend API Contract (`API_CONTRACT.md`)

**Base Path:** `/api/v1`  
**Clients:** Next.js Web Storefront, Web Admin Dashboard, Expo / React Native Android App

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

### 4. `GET /api/v1/profile` & `PATCH /api/v1/profile`
Retrieves or updates the authenticated customer's profile (`name`, `email`, `phone`, `defaultAddressId`).

### 5. `GET /api/v1/addresses` & `POST /api/v1/addresses`
Lists saved delivery addresses or creates a new address (automatically manages `isDefault`).

### 6. `GET /api/v1/orders` & `POST /api/v1/orders`
- `GET`: Paginated order history (`page`, `limit`) scoped to the authenticated user.
- `POST`: Creates a `pending` order with **server-calculated totals** from MongoDB `Product` prices.

### 7. `GET /api/v1/orders/[id]`
Retrieves a single order by `ObjectId` scoped to the authenticated user.

### 8. `GET /api/v1/custom-orders` & `POST /api/v1/custom-orders`
Lists or submits custom cake order requests (`occasion`, `flavor`, `weightKg`, `messageOnCake`, `deliveryDate`, `notes`).
