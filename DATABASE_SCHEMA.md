# Kajal Bakery — Database Schema (`DATABASE_SCHEMA.md`)

**Database Engine:** MongoDB (via Mongoose)  
**Default Database Name:** `affan` (configurable via `MONGODB_DB_NAME`)

---

## 1. `products` Collection (`src/models/Product.ts`)

| Field | Type | Constraints / Indexes | Notes |
| --- | --- | --- | --- |
| `_id` | `ObjectId` | Primary Key | Canonical product identifier |
| `name` | `String` | Required, trimmed, 2–120 chars | Display name |
| `slug` | `String` | Required, unique, lowercase, trimmed | URL-safe identifier |
| `description` | `String` | Required, trimmed | Product description |
| `priceInPaise` | `Number` | Required, integer ≥ 100 | Monetary value in paise (e.g., `289000` = ₹2,890) |
| `category` | `String` | Required, enum `["cake", "cookie"]`, indexed | Product category |
| `ingredients` | `String[]` | Default `[]` | Parsed ingredient list |
| `images` | `String[]` | Required, min length 1 | Image paths or absolute URLs |
| `isFeatured` | `Boolean` | Default `false`, indexed | Featured flag |
| `isAvailable` | `Boolean` | Default `true`, indexed | Availability flag |
| `stock` | `Number` | Default `50`, integer ≥ 0 | Inventory count |
| `legacyId` | `Number` | Unique, sparse, indexed | Preserved static array ID (`1..9`, `101..106`) |
| `createdAt` | `Date` | Auto (`timestamps: true`) | Creation timestamp |
| `updatedAt` | `Date` | Auto (`timestamps: true`) | Last update timestamp |

### Indexes
- `{ slug: 1 }` (unique)
- `{ legacyId: 1 }` (unique, sparse)
- `{ category: 1, isAvailable: 1, isFeatured: 1 }`
- Text index on `{ name: "text", description: "text" }`

### Strawberry Bliss Price Investigation
- In the original `src/data/cakes.ts`, `Strawberry Bliss` (`legacyId: 1`) had `"price": 1` while all other cakes (`legacyId: 2..9`) were `2890`.
- Per owner confirmation (`2890`), `Strawberry Bliss` is migrated as `289000` paise (₹2,890).

---

## 2. `contacts` Collection (`src/models/Contact.ts`)

| Field | Type | Constraints |
| --- | --- | --- |
| `_id` | `ObjectId` | Primary Key |
| `name` | `String` | Required |
| `email` | `String` | Required |
| `subject` | `String` | Default `"General Inquiry"` |
| `message` | `String` | Required |
| `createdAt` | `Date` | Default `Date.now` |

---

## 3. `orders` Collection (`src/models/Order.ts`)

| Field | Type | Constraints / Indexes | Notes |
| --- | --- | --- | --- |
| `_id` | `ObjectId` | Primary Key | Canonical order ID |
| `orderNumber` | `String` | Required, unique, indexed | Human-readable internal ID (`KB-YYYYMMDD-XXXXXX`) |
| `userId` | `String` | Required, indexed | Authenticated Clerk customer ID |
| `items` | `OrderItem[]` | Required, min length 1 | Historical snapshots (`productId`, `legacyId`, `name`, `slug`, `quantity`, `unitPriceInPaise`, `lineTotalInPaise`, `image`) |
| `subtotalInPaise` | `Number` | Required, integer ≥ 0 | Server-computed item subtotal |
| `deliveryFeeInPaise` | `Number` | Required, integer ≥ 0 | `4900` below ₹1,000; `0` at/above ₹1,000 |
| `discountInPaise` | `Number` | Required, integer ≥ 0 | Validated discount amount |
| `totalInPaise` | `Number` | Required, integer ≥ 0 | `subtotalInPaise + deliveryFeeInPaise - discountInPaise` |
| `currency` | `String` | Default `"INR"` | Currency code |
| `deliveryAddress` | `Object` | Snapshot | `addressId`, `label`, `recipientName`, `phone`, `line1`, `line2`, `city`, `state`, `postalCode` |
| `orderStatus` | `String` | Enum, default `"PENDING"`, indexed | `PENDING`, `PROCESSING`, `READY`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED` |
| `paymentStatus` | `String` | Enum, default `"PENDING"`, indexed | `PENDING`, `PAID`, `FAILED`, `REFUNDED` |
| `razorpayOrderId` | `String` | Unique, sparse | Populated when payment order is created |
| `razorpayPaymentId` | `String` | Optional | Populated on payment verification |
| `idempotencyKey` | `String` | Unique per `{ userId, idempotencyKey }` (sparse) | Prevents duplicate order creation |
| `platform` | `String` | Enum `["web", "android"]` | Originating client |
| `createdAt` / `updatedAt` | `Date` | Auto (`timestamps: true`) | Audit timestamps |

### Validated Order Transitions
- `PENDING` → `PROCESSING` | `CANCELLED`
- `PROCESSING` → `READY` | `CANCELLED`
- `READY` → `OUT_FOR_DELIVERY` | `DELIVERED` | `CANCELLED`
- `OUT_FOR_DELIVERY` → `DELIVERED` | `CANCELLED`
- `DELIVERED`, `CANCELLED` → terminal (no further transitions)

---

## 4. `carts`, `customerprofiles`, `addresses`, `customorders` Collections

- `carts` (`src/models/Cart.ts`): `userId` (unique), `items: [{ productId, legacyId, quantity }]`, `timestamps`.
- `customerprofiles` (`src/models/CustomerProfile.ts`): `userId` (unique), `name`, `email`, `phone`, `defaultAddressId`, `metadata` (JSON preferences), `timestamps`.
- `addresses` (`src/models/Address.ts`): `userId` (indexed), `label`, `recipientName`, `phone`, `line1`, `line2`, `city`, `state`, `postalCode`, `country` (default `"India"`), `deliveryInstructions`, `isDefault`, `timestamps`.
- `customorders` (`src/models/CustomOrder.ts`): `userId` (indexed), `customerName`, `customerPhone`, `customerEmail`, `cakeType`, `occasion`, `requestedSize`, `flavor`, `designDescription`, `referenceImageUrls`, `messageOnCake`, `deliveryDate`, `adminNotes`, `status` (`SUBMITTED` | `REVIEWED` | `QUOTED` | `CONFIRMED` | `CANCELLED`), `timestamps`.
- `payments` (`src/models/Payment.ts`): `paymentNumber` (unique), `userId`, `orderId` (ref `Order`), `razorpayOrderId` (unique), `razorpayPaymentId`, `amountInPaise`, `currency`, `status` (`PENDING` | `PAYMENT_INITIATED` | `PAID` | `FAILED` | `REFUND_PENDING` | `REFUNDED`), `verification`, `webhookEventIds`, `failureReason`, `timestamps`.
