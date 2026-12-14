import test from "node:test";
import assert from "node:assert/strict";
import { createAddressSchema, updateAddressSchema } from "../validations/address.ts";
import {
  createCustomOrderSchema,
  updateCustomOrderAdminSchema,
} from "../validations/customOrder.ts";
import { createProductSchema, updateProductSchema } from "../validations/product.ts";

test("createAddressSchema validates complete address with defaults and rejects invalid fields", () => {
  const valid = createAddressSchema.parse({
    recipientName: "Kajal Customer",
    phone: "9876543210",
    line1: "123 Bakery Street",
    city: "Giridih",
    state: "Jharkhand",
    postalCode: "815301",
    deliveryInstructions: "Ring bell twice",
  });

  assert.equal(valid.country, "India");
  assert.equal(valid.label, "Home");
  assert.equal(valid.isDefault, false);

  assert.throws(() =>
    createAddressSchema.parse({
      recipientName: "A",
      phone: "123",
      line1: "No",
      city: "G",
      state: "J",
      postalCode: "1",
    })
  );

  const partial = updateAddressSchema.parse({ isDefault: true });
  assert.equal(partial.isDefault, true);
});

test("createCustomOrderSchema validates custom cake requests and rejects invalid reference URLs", () => {
  const valid = createCustomOrderSchema.parse({
    customerName: "Aarav Sharma",
    customerPhone: "9876543210",
    cakeType: "Fondant",
    occasion: "Birthday",
    requestedSize: "2 kg",
    flavor: "Belgian Chocolate",
    designDescription: "Two-tier pastel theme",
    referenceImageUrls: ["https://example.com/cake.jpg"],
    deliveryDate: "2026-12-25",
  });

  assert.equal(valid.cakeType, "Fondant");
  assert.equal(valid.referenceImageUrls.length, 1);

  assert.throws(() =>
    createCustomOrderSchema.parse({
      customerName: "Aarav Sharma",
      customerPhone: "9876543210",
      occasion: "Birthday",
      flavor: "Chocolate",
      referenceImageUrls: ["not-a-url"],
      deliveryDate: "2026-12-25",
    })
  );
});

test("updateCustomOrderAdminSchema validates allowed statuses and rejects invalid statuses", () => {
  const valid = updateCustomOrderAdminSchema.parse({
    status: "QUOTED",
    adminNotes: "Quoted ₹3,500 for 2kg fondant cake",
  });
  assert.equal(valid.status, "QUOTED");

  assert.throws(() =>
    updateCustomOrderAdminSchema.parse({ status: "ARBITRARY_STATUS" })
  );
});

test("product validation enforces integer paise and non-negative stock", () => {
  const valid = createProductSchema.parse({
    name: "Mango Delight",
    description: "Fresh Alphonso mango sponge cake",
    priceInPaise: 249900,
    category: "cake",
    images: ["/images/products/cake1.jpg"],
  });
  assert.equal(valid.priceInPaise, 249900);

  assert.throws(() =>
    updateProductSchema.parse({ priceInPaise: -100 })
  );
  assert.throws(() =>
    updateProductSchema.parse({ stock: -5 })
  );
});
