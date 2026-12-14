# Kajal Bakery — Project Status (`PROJECT_STATUS.md`)

**Last Updated:** 2026-12-14  
**Status:** Shared Backend, Auth, Order Engine, Razorpay Payments, Customer Management & Admin Operations Complete

---

## Component & Capability Matrix

| Area | Implementation | Status |
| --- | --- | --- |
| **Product Catalogue** | `Product` model (`priceInPaise`), `productService.ts`, `/api/v1/products`, `/api/v1/categories`, storefront integration | Done |
| **Clerk Auth & RBAC** | `verifyClerkToken`, `requireUser`, `requireAdmin` (web cookies + mobile Bearer JWTs) | Done |
| **Order Engine** | `Order` model, `orderRules.ts`, `orderService.ts`, `/api/v1/orders/quote`, `/api/v1/orders`, `/api/v1/orders/[id]` | Done |
| **Razorpay Payments** | `Payment` model, `paymentService.ts`, `/api/v1/payments/razorpay/order`, `/verify`, `/api/v1/webhooks/razorpay` | Done |
| **Customer Profile & Addresses** | `CustomerProfile` (with `metadata`), `Address` (`/api/v1/addresses` + `/[id]` CRUD) | Done |
| **Custom Cake Orders** | `CustomOrder` (`/api/v1/custom-orders` + `/[id]` + `/api/admin/custom-orders`) | Done |
| **Web Admin Platform** | `/admin` (`products`, `orders`, `custom-orders`, `contacts`) + `/api/admin/*` | Done |
| **Automated Tests** | `npm test` (`auth.test.mjs`, `order.test.mjs`, `payment.test.mjs`, `customerAdmin.test.mjs`) | Done |
