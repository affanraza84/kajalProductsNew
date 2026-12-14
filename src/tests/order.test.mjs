import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateDeliveryFeeInPaise,
  canTransitionOrderStatus,
  computeServerOrderQuote,
  FREE_DELIVERY_THRESHOLD_PAISE,
  STANDARD_DELIVERY_FEE_PAISE,
} from "../lib/orderRules.ts";

function buildSampleLookup() {
  const map = new Map();
  map.set("prod_cake_1", {
    id: "prod_cake_1",
    legacyId: 1,
    name: "Strawberry Bliss",
    slug: "strawberry-bliss",
    priceInPaise: 289000, // ₹2,890
    isAvailable: true,
    stock: 10,
    image: "/images/products/cake95.jpg",
  });
  map.set("prod_cookie_1", {
    id: "prod_cookie_1",
    legacyId: 104,
    name: "Crispy Jeera Crunch",
    slug: "crispy-jeera-crunch",
    priceInPaise: 85000, // ₹850
    isAvailable: true,
    stock: 5,
    image: "/images/products/cookie11.jpg",
  });
  map.set("prod_unavailable", {
    id: "prod_unavailable",
    legacyId: 999,
    name: "Seasonal Tart",
    slug: "seasonal-tart",
    priceInPaise: 50000,
    isAvailable: false,
    stock: 10,
    image: "/images/products/cake1.jpg",
  });
  return map;
}

test("delivery fee applies below threshold and is free at or above threshold", () => {
  assert.equal(calculateDeliveryFeeInPaise(85000), STANDARD_DELIVERY_FEE_PAISE);
  assert.equal(
    calculateDeliveryFeeInPaise(FREE_DELIVERY_THRESHOLD_PAISE),
    0
  );
  assert.equal(calculateDeliveryFeeInPaise(289000), 0);
});

test("computeServerOrderQuote calculates subtotal, delivery fee, and total from server prices", () => {
  const lookup = buildSampleLookup();

  // Order below ₹1,000 threshold -> ₹850 + ₹49 delivery
  const cookieQuote = computeServerOrderQuote(
    [{ key: "prod_cookie_1", quantity: 1 }],
    lookup
  );
  assert.equal(cookieQuote.subtotalInPaise, 85000);
  assert.equal(cookieQuote.deliveryFeeInPaise, 4900);
  assert.equal(cookieQuote.totalInPaise, 89900);

  // Order above ₹1,000 threshold -> ₹2,890 * 2 + ₹0 delivery
  const cakeQuote = computeServerOrderQuote(
    [{ key: "prod_cake_1", quantity: 2 }],
    lookup
  );
  assert.equal(cakeQuote.subtotalInPaise, 578000);
  assert.equal(cakeQuote.deliveryFeeInPaise, 0);
  assert.equal(cakeQuote.totalInPaise, 578000);
});

test("computeServerOrderQuote rejects missing, unavailable, out-of-stock, and invalid-quantity items", () => {
  const lookup = buildSampleLookup();

  assert.throws(
    () => computeServerOrderQuote([{ key: "missing_id", quantity: 1 }], lookup),
    /not found/
  );
  assert.throws(
    () =>
      computeServerOrderQuote([{ key: "prod_unavailable", quantity: 1 }], lookup),
    /unavailable/
  );
  assert.throws(
    () => computeServerOrderQuote([{ key: "prod_cookie_1", quantity: 6 }], lookup),
    /Insufficient stock/
  );
  assert.throws(
    () => computeServerOrderQuote([{ key: "prod_cake_1", quantity: 0 }], lookup),
    /Invalid quantity/
  );
  // Duplicate entries exceeding MAX_ITEM_QUANTITY (20)
  assert.throws(
    () =>
      computeServerOrderQuote(
        [
          { key: "prod_cake_1", quantity: 15 },
          { key: "prod_cake_1", quantity: 10 },
        ],
        lookup
      ),
    /Maximum quantity/
  );
});

test("order status lifecycle allows valid transitions and blocks invalid transitions", () => {
  assert.equal(canTransitionOrderStatus("PENDING", "PROCESSING"), true);
  assert.equal(canTransitionOrderStatus("PROCESSING", "READY"), true);
  assert.equal(canTransitionOrderStatus("READY", "OUT_FOR_DELIVERY"), true);
  assert.equal(canTransitionOrderStatus("OUT_FOR_DELIVERY", "DELIVERED"), true);
  assert.equal(canTransitionOrderStatus("PENDING", "CANCELLED"), true);

  // Invalid jumps and terminal states
  assert.equal(canTransitionOrderStatus("PENDING", "DELIVERED"), false);
  assert.equal(canTransitionOrderStatus("DELIVERED", "CANCELLED"), false);
  assert.equal(canTransitionOrderStatus("CANCELLED", "PROCESSING"), false);
  assert.equal(canTransitionOrderStatus("PENDING", "PENDING"), false);
});
