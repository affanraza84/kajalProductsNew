import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Order, { IOrder, IShippingAddress, OrderStatus } from "@/models/Order";
import Product from "@/models/Product";
import { ensureProductsSeeded, resolveImageUrl } from "@/lib/productService";
import { AppError } from "@/utils/apiResponse";
import { PaginationMeta } from "@/types/api";

export interface SerializedOrderItem {
  productId: string;
  legacyId?: number;
  title: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface SerializedOrder {
  id: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  status: OrderStatus;
  totalAmount: number;
  currency: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  shippingAddress?: IShippingAddress;
  platform: "web" | "android";
  items: SerializedOrderItem[];
  createdAt: string;
  updatedAt: string;
}

export function serializeOrder(order: IOrder, origin?: string): SerializedOrder {
  return {
    id: String(order._id),
    userId: order.userId,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    status: order.status,
    totalAmount: order.totalAmount,
    currency: order.currency,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
    shippingAddress: order.shippingAddress,
    platform: order.platform,
    items: order.items.map((item) => ({
      productId: String(item.productId),
      legacyId: item.legacyId,
      title: item.title,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      image: resolveImageUrl(item.image, origin),
    })),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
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

export async function createServerCalculatedOrder(input: {
  userId: string;
  items: Array<{ productId?: string; legacyId?: number; quantity: number }>;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  shippingAddress?: IShippingAddress;
  platform: "web" | "android";
  origin?: string;
}): Promise<SerializedOrder> {
  await dbConnect();
  await ensureProductsSeeded(input.origin);

  const orderItems = [];
  let totalInPaise = 0;

  for (const item of input.items) {
    const identifier = item.productId ?? item.legacyId;
    if (!identifier) {
      throw new AppError("VALIDATION_ERROR", "Product identifier is required", 400);
    }

    let product = null;
    if (typeof identifier === "string" && mongoose.Types.ObjectId.isValid(identifier)) {
      product = await Product.findById(identifier).lean();
    } else if (!Number.isNaN(Number(identifier))) {
      product = await Product.findOne({ legacyId: Number(identifier) }).lean();
    }

    if (!product || !product.isAvailable) {
      throw new AppError("NOT_FOUND", `Product ${identifier} is unavailable`, 404);
    }

    totalInPaise += product.priceInPaise * item.quantity;
    orderItems.push({
      productId: product._id as mongoose.Types.ObjectId,
      legacyId: product.legacyId,
      title: product.name,
      unitPrice: Math.round(product.priceInPaise / 100),
      quantity: item.quantity,
      image: product.images?.[0] || "",
    });
  }

  const totalAmount = Math.round(totalInPaise / 100);
  const draftReference = `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const created = await Order.create({
    userId: input.userId,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    items: orderItems,
    totalAmount,
    currency: "INR",
    status: "pending",
    razorpayOrderId: draftReference,
    shippingAddress: input.shippingAddress,
    platform: input.platform,
  });

  return serializeOrder(created, input.origin);
}
