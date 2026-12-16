import crypto from "crypto";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Order, {
  type IDeliveryAddressSnapshot,
  type IOrder,
  type OrderStatus,
  type PaymentStatus,
} from "@/models/Order";
import Product, { type IProduct } from "@/models/Product";
import Address from "@/models/Address";
import { ensureProductsSeeded, resolveImageUrl } from "@/services/productService";
import { AppError } from "@/utils/apiResponse";
import { type PaginationMeta } from "@/types/api";
import {
  canTransitionOrderStatus,
  computeServerOrderQuote,
  MAX_ITEM_QUANTITY,
  type PricedProductInput,
} from "@/lib/orderRules";

export interface SerializedOrderItem {
  productId: string;
  legacyId?: number;
  name: string;
  slug: string;
  quantity: number;
  unitPriceInPaise: number;
  lineTotalInPaise: number;
  image: string;
}

export interface SerializedOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  items: SerializedOrderItem[];
  subtotalInPaise: number;
  deliveryFeeInPaise: number;
  discountInPaise: number;
  totalInPaise: number;
  totalAmountInRupees: number;
  currency: string;
  deliveryAddress?: IDeliveryAddressSnapshot;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  platform: "web" | "android";
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemInput {
  productId?: string;
  legacyId?: number;
  quantity: number;
}

export function serializeOrder(order: IOrder, origin?: string): SerializedOrder {
  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    userId: order.userId,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    items: order.items.map((item) => ({
      productId: String(item.productId),
      legacyId: item.legacyId,
      name: item.name,
      slug: item.slug,
      quantity: item.quantity,
      unitPriceInPaise: item.unitPriceInPaise,
      lineTotalInPaise: item.lineTotalInPaise,
      image: resolveImageUrl(item.image, origin),
    })),
    subtotalInPaise: order.subtotalInPaise,
    deliveryFeeInPaise: order.deliveryFeeInPaise,
    discountInPaise: order.discountInPaise,
    totalInPaise: order.totalInPaise,
    totalAmountInRupees: Math.round(order.totalInPaise / 100),
    currency: order.currency,
    deliveryAddress: order.deliveryAddress,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
    platform: order.platform,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

function generateOrderNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `KB-${datePart}-${randomPart}`;
}

async function resolveProductsForItems(
  items: OrderItemInput[],
  origin?: string
): Promise<{
  requested: Array<{ key: string; quantity: number }>;
  lookup: Map<string, PricedProductInput>;
}> {
  const objectIds: mongoose.Types.ObjectId[] = [];
  const legacyIds: number[] = [];
  const requested: Array<{ key: string; quantity: number }> = [];

  for (const item of items) {
    if (item.quantity < 1 || item.quantity > MAX_ITEM_QUANTITY) {
      throw new AppError(
        "VALIDATION_ERROR",
        `Quantity must be between 1 and ${MAX_ITEM_QUANTITY}`,
        400
      );
    }

    if (item.productId) {
      if (!mongoose.Types.ObjectId.isValid(item.productId)) {
        throw new AppError(
          "BAD_REQUEST",
          `Invalid productId: ${item.productId}`,
          400
        );
      }
      objectIds.push(new mongoose.Types.ObjectId(item.productId));
      requested.push({ key: item.productId, quantity: item.quantity });
    } else if (item.legacyId !== undefined) {
      legacyIds.push(item.legacyId);
      requested.push({ key: `legacy:${item.legacyId}`, quantity: item.quantity });
    } else {
      throw new AppError(
        "VALIDATION_ERROR",
        "Each item must include productId or legacyId",
        400
      );
    }
  }

  const orConditions: Record<string, unknown>[] = [];
  if (objectIds.length > 0) orConditions.push({ _id: { $in: objectIds } });
  if (legacyIds.length > 0) orConditions.push({ legacyId: { $in: legacyIds } });

  const docs = (await Product.find({ $or: orConditions }).lean()) as IProduct[];

  const lookup = new Map<string, PricedProductInput>();
  for (const doc of docs) {
    const firstImage = doc.images?.[0] || "";
    const entry: PricedProductInput = {
      id: String(doc._id),
      legacyId: doc.legacyId,
      name: doc.name,
      slug: doc.slug,
      priceInPaise: doc.priceInPaise,
      isAvailable: doc.isAvailable,
      stock: doc.stock,
      image: origin ? resolveImageUrl(firstImage, origin) : firstImage,
    };
    lookup.set(String(doc._id), entry);
    if (doc.legacyId !== undefined) {
      lookup.set(`legacy:${doc.legacyId}`, entry);
    }
  }

  return { requested, lookup };
}

async function resolveDeliveryAddress(
  userId: string,
  addressId?: string,
  inlineAddress?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
  }
): Promise<IDeliveryAddressSnapshot | undefined> {
  if (addressId) {
    if (!mongoose.Types.ObjectId.isValid(addressId)) {
      throw new AppError("BAD_REQUEST", "Invalid addressId", 400);
    }
    const addr = await Address.findOne({ _id: addressId, userId }).lean();
    if (!addr) {
      throw new AppError("NOT_FOUND", "Delivery address not found", 404);
    }
    return {
      addressId: addr._id as mongoose.Types.ObjectId,
      label: addr.label,
      recipientName: addr.recipientName,
      phone: addr.phone,
      line1: addr.line1,
      line2: addr.line2,
      city: addr.city,
      state: addr.state,
      postalCode: addr.postalCode,
      country: addr.country,
      deliveryInstructions: addr.deliveryInstructions,
    };
  }

  if (inlineAddress) {
    return inlineAddress;
  }

  return undefined;
}

export async function quoteOrder(
  userId: string,
  input: { items: OrderItemInput[]; addressId?: string },
  origin?: string
) {
  await dbConnect();
  await ensureProductsSeeded(origin);

  const [{ requested, lookup }, deliveryAddress] = await Promise.all([
    resolveProductsForItems(input.items, origin),
    input.addressId ? resolveDeliveryAddress(userId, input.addressId) : Promise.resolve(undefined),
  ]);

  try {
    const quote = computeServerOrderQuote(requested, lookup);
    return {
      ...quote,
      deliveryAddress,
    };
  } catch (err) {
    throw new AppError(
      "BAD_REQUEST",
      err instanceof Error ? err.message : "Invalid order items",
      400
    );
  }
}

export async function createOrder(
  userId: string,
  input: {
    items: OrderItemInput[];
    addressId?: string;
    shippingAddress?: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postalCode: string;
    };
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    idempotencyKey?: string;
    platform: "web" | "android";
  },
  origin?: string
): Promise<{ order: SerializedOrder; reused: boolean }> {
  await dbConnect();
  await ensureProductsSeeded(origin);

  if (input.idempotencyKey) {
    const existing = await Order.findOne({
      userId,
      idempotencyKey: input.idempotencyKey,
    });
    if (existing) {
      return { order: serializeOrder(existing, origin), reused: true };
    }
  }

  const [{ requested, lookup }, deliveryAddress] = await Promise.all([
    resolveProductsForItems(input.items, origin),
    resolveDeliveryAddress(userId, input.addressId, input.shippingAddress),
  ]);

  let quote;
  try {
    quote = computeServerOrderQuote(requested, lookup);
  } catch (err) {
    throw new AppError(
      "BAD_REQUEST",
      err instanceof Error ? err.message : "Invalid order items",
      400
    );
  }

  const reservedItems: Array<{ productId: string; quantity: number }> = [];

  try {
    for (const item of quote.items) {
      const res = await Product.updateOne(
        {
          _id: new mongoose.Types.ObjectId(item.productId),
          isAvailable: true,
          stock: { $gte: item.quantity },
        },
        { $inc: { stock: -item.quantity } }
      );
      if (res.modifiedCount !== 1) {
        throw new AppError(
          "CONFLICT",
          `Insufficient stock for ${item.name}`,
          409
        );
      }
      reservedItems.push({ productId: item.productId, quantity: item.quantity });
    }

    const created = await Order.create({
      orderNumber: generateOrderNumber(),
      userId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      items: quote.items.map((item) => ({
        ...item,
        productId: new mongoose.Types.ObjectId(item.productId),
      })),
      subtotalInPaise: quote.subtotalInPaise,
      deliveryFeeInPaise: quote.deliveryFeeInPaise,
      discountInPaise: quote.discountInPaise,
      totalInPaise: quote.totalInPaise,
      currency: quote.currency,
      deliveryAddress,
      paymentStatus: "PENDING",
      orderStatus: "PENDING",
      idempotencyKey: input.idempotencyKey,
      platform: input.platform,
    });

    return { order: serializeOrder(created, origin), reused: false };
  } catch (error: unknown) {
    // Release any reserved stock if order creation fails or races
    await Promise.all(
      reservedItems.map((item) =>
        Product.updateOne(
          { _id: new mongoose.Types.ObjectId(item.productId) },
          { $inc: { stock: item.quantity } }
        ).catch(() => {})
      )
    );

    // Handle concurrent duplicate submission racing on the unique (userId, idempotencyKey) index
    if (
      input.idempotencyKey &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code: number }).code === 11000
    ) {
      const existing = await Order.findOne({
        userId,
        idempotencyKey: input.idempotencyKey,
      });
      if (existing) {
        return { order: serializeOrder(existing, origin), reused: true };
      }
    }
    throw error;
  }
}

export async function listUserOrders(
  userId: string,
  options: { page?: number; limit?: number; origin?: string } = {}
): Promise<{ orders: SerializedOrder[]; pagination: PaginationMeta }> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(50, Math.max(1, options.limit ?? 20));

  await dbConnect();

  const [total, docs] = await Promise.all([
    Order.countDocuments({ userId }),
    Order.find({ userId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    orders: docs.map((doc) => serializeOrder(doc, options.origin)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

export async function getUserOrderById(
  userId: string,
  orderId: string,
  origin?: string
): Promise<SerializedOrder> {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError("BAD_REQUEST", "Invalid order ID", 400);
  }

  await dbConnect();
  const order = await Order.findOne({ _id: orderId, userId });
  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found", 404);
  }

  return serializeOrder(order, origin);
}

export async function transitionOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  origin?: string
): Promise<SerializedOrder> {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new AppError("BAD_REQUEST", "Invalid order ID", 400);
  }

  await dbConnect();
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found", 404);
  }

  if (!canTransitionOrderStatus(order.orderStatus, nextStatus)) {
    throw new AppError(
      "CONFLICT",
      `Cannot transition order from ${order.orderStatus} to ${nextStatus}`,
      409
    );
  }

  order.orderStatus = nextStatus;
  await order.save();
  return serializeOrder(order, origin);
}
