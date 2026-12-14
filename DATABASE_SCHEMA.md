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

## 3. `carts` & `orders` Collections

- `carts` (`src/models/Cart.ts`): `userId` (unique), `items: [{ productId, legacyId, quantity }]`, `timestamps`.
- `orders` (`src/models/Order.ts`): `userId`, `items` (server-snapshotted `unitPrice`), `totalAmount`, `currency`, `status`, `razorpayOrderId` (unique), `razorpayPaymentId`, `razorpaySignature`, `platform`, `timestamps`.
