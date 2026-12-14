export const FREE_DELIVERY_THRESHOLD_PAISE = 100_000; // ₹1,000
export const STANDARD_DELIVERY_FEE_PAISE = 4_900; // ₹49
export const MAX_ITEM_QUANTITY = 20;

export const ORDER_STATUS_TRANSITIONS = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["READY", "CANCELLED"],
  READY: ["OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
} as const;

export type OrderLifecycleStatus = keyof typeof ORDER_STATUS_TRANSITIONS;

export function canTransitionOrderStatus(
  from: OrderLifecycleStatus,
  to: OrderLifecycleStatus
): boolean {
  if (from === to) return false;
  const allowed: readonly string[] = ORDER_STATUS_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

export function calculateDeliveryFeeInPaise(subtotalInPaise: number): number {
  if (subtotalInPaise <= 0) return 0;
  return subtotalInPaise >= FREE_DELIVERY_THRESHOLD_PAISE
    ? 0
    : STANDARD_DELIVERY_FEE_PAISE;
}

export interface PricedProductInput {
  id: string;
  legacyId?: number;
  name: string;
  slug: string;
  priceInPaise: number;
  isAvailable: boolean;
  stock: number;
  image: string;
}

export interface QuoteCalculationResult {
  items: Array<{
    productId: string;
    legacyId?: number;
    name: string;
    slug: string;
    quantity: number;
    unitPriceInPaise: number;
    lineTotalInPaise: number;
    image: string;
  }>;
  subtotalInPaise: number;
  deliveryFeeInPaise: number;
  discountInPaise: number;
  totalInPaise: number;
  currency: "INR";
}

export function computeServerOrderQuote(
  requestedItems: Array<{ key: string; quantity: number }>,
  productLookup: Map<string, PricedProductInput>
): QuoteCalculationResult {
  if (!requestedItems.length) {
    throw new Error("Order must contain at least one item");
  }

  // Merge duplicate product entries before validating quantity limits & stock
  const merged = new Map<string, number>();
  for (const item of requestedItems) {
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      throw new Error(`Invalid quantity for product ${item.key}`);
    }
    const nextQty = (merged.get(item.key) ?? 0) + item.quantity;
    if (nextQty > MAX_ITEM_QUANTITY) {
      throw new Error(
        `Maximum quantity per item is ${MAX_ITEM_QUANTITY}`
      );
    }
    merged.set(item.key, nextQty);
  }

  const lineItems: QuoteCalculationResult["items"] = [];
  let subtotalInPaise = 0;

  for (const [key, quantity] of merged.entries()) {
    const product = productLookup.get(key);
    if (!product) {
      throw new Error(`Product ${key} not found`);
    }
    if (!product.isAvailable) {
      throw new Error(`Product ${product.name} is currently unavailable`);
    }
    if (product.stock < quantity) {
      throw new Error(
        `Insufficient stock for ${product.name} (available: ${product.stock})`
      );
    }

    const lineTotalInPaise = product.priceInPaise * quantity;
    subtotalInPaise += lineTotalInPaise;

    lineItems.push({
      productId: product.id,
      legacyId: product.legacyId,
      name: product.name,
      slug: product.slug,
      quantity,
      unitPriceInPaise: product.priceInPaise,
      lineTotalInPaise,
      image: product.image,
    });
  }

  const deliveryFeeInPaise = calculateDeliveryFeeInPaise(subtotalInPaise);
  const discountInPaise = 0;
  const totalInPaise = Math.max(
    0,
    subtotalInPaise + deliveryFeeInPaise - discountInPaise
  );

  return {
    items: lineItems,
    subtotalInPaise,
    deliveryFeeInPaise,
    discountInPaise,
    totalInPaise,
    currency: "INR",
  };
}
