# Kajal Bakery — Public Product API Contract (`API_CONTRACT.md`)

**Base Path:** `/api/v1`  
**Authentication:** Not required for public product & category endpoints.

---

## 1. `GET /api/v1/products`

Returns active (`isAvailable: true`) products with pagination, filtering, and search.

### Query Parameters

| Parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `category` | `"cake" \| "cookie"` | — | Filter by product category |
| `featured` | `"true" \| "false"` | — | When `"true"`, returns only featured products |
| `search` | `string` | — | Case-insensitive match on `name` or `description` |
| `page` | `number` | `1` | 1-based page number |
| `limit` | `number` | `24` | Page size (1–100) |

### `200 OK` Response

```json
{
  "products": [
    {
      "id": "67...",
      "legacyId": 1,
      "name": "Strawberry Bliss",
      "slug": "strawberry-bliss",
      "description": "A light and airy strawberry cake topped with fresh strawberries and whipped cream.",
      "priceInPaise": 289000,
      "priceInRupees": 2890,
      "category": "cake",
      "ingredients": ["Flour", "Sugar", "Strawberries", "Cream", "Eggs"],
      "images": ["https://example.com/images/products/cake95.jpg"],
      "imagePaths": ["/images/products/cake95.jpg"],
      "isFeatured": true,
      "isAvailable": true,
      "stock": 50
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 24,
    "total": 15,
    "totalPages": 1,
    "hasNextPage": false,
    "hasPrevPage": false
  },
  "source": "mongodb"
}
```

### Error Responses
- `400 Bad Request`: Invalid `category` or invalid `page`/`limit`.

---

## 2. `GET /api/v1/products/[id]`

Retrieves a single product by MongoDB `ObjectId`, numeric `legacyId`, or `slug`.

### Responses
- `200 OK`: `{ "product": { ... } }`
- `400 Bad Request`: Malformed identifier.
- `404 Not Found`: `{ "error": "Product not found" }`

---

## 3. `GET /api/v1/categories`

Returns active product categories and counts.

### `200 OK` Response

```json
{
  "categories": [
    { "slug": "cake", "name": "Cakes", "count": 9 },
    { "slug": "cookie", "name": "Cookies", "count": 6 }
  ]
}
```
