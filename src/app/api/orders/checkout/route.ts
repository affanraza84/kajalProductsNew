import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import dbConnect from "@/lib/dbConnect";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import Product from "@/models/Product";
import Cart from "@/models/Cart";
import Order from "@/models/Order";
import { ensureProductsSeeded } from "@/lib/productService";

interface CheckoutItemInput {
  productId?: string;
  legacyId?: number;
  id?: number | string;
  quantity: number;
}

export async function POST(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json(
        { error: "Razorpay configuration missing on server" },
        { status: 500 }
      );
    }

    const { origin } = new URL(request.url);
    await dbConnect();
    await ensureProductsSeeded(origin);

    const body = await request.json().catch(() => ({}));
    let requestedItems: CheckoutItemInput[] = Array.isArray(body.items)
      ? body.items
      : [];

    // If no items supplied in body, fall back to the user's server-side Cart
    if (requestedItems.length === 0) {
      const cart = await Cart.findOne({ userId: authUser.userId }).lean();
      if (cart && cart.items.length > 0) {
        requestedItems = cart.items.map((item) => ({
          productId: String(item.productId),
          legacyId: item.legacyId,
          quantity: item.quantity,
        }));
      }
    }

    if (requestedItems.length === 0) {
      return NextResponse.json(
        { error: "Cart is empty. Add items before checkout." },
        { status: 400 }
      );
    }

    // Resolve every product from MongoDB and compute total server-side
    const orderItems = [];
    let totalInPaise = 0;

    for (const item of requestedItems) {
      const qty = Math.floor(Number(item.quantity));
      if (!qty || qty < 1) {
        return NextResponse.json(
          { error: "Invalid item quantity" },
          { status: 400 }
        );
      }

      const identifier = item.productId ?? item.legacyId ?? item.id;
      if (!identifier) {
        return NextResponse.json(
          { error: "Each item must include productId or legacyId" },
          { status: 400 }
        );
      }

      let product = null;
      if (typeof identifier === "string" && mongoose.Types.ObjectId.isValid(identifier)) {
        product = await Product.findById(identifier).lean();
      }
      if (!product && !Number.isNaN(Number(identifier))) {
        product = await Product.findOne({ legacyId: Number(identifier) }).lean();
      }

      if (!product || !product.isAvailable) {
        return NextResponse.json(
          { error: `Product ${identifier} is unavailable` },
          { status: 404 }
        );
      }

      totalInPaise += product.priceInPaise * qty;
      orderItems.push({
        productId: product._id as mongoose.Types.ObjectId,
        legacyId: product.legacyId,
        title: product.name,
        unitPrice: Math.round(product.priceInPaise / 100),
        quantity: qty,
        image: product.images?.[0] || "",
      });
    }

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const amountInPaise = totalInPaise;
    const totalAmount = Math.round(totalInPaise / 100);

    const rzpOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `kb_${Date.now()}`,
      notes: {
        userId: authUser.userId,
        platform: body.platform === "android" ? "android" : "web",
      },
    });

    const order = await Order.create({
      userId: authUser.userId,
      customerName: body.customerName,
      customerEmail: body.customerEmail,
      customerPhone: body.customerPhone,
      items: orderItems,
      totalAmount,
      currency: "INR",
      status: "pending",
      razorpayOrderId: rzpOrder.id,
      shippingAddress: body.shippingAddress,
      platform: body.platform === "android" ? "android" : "web",
    });

    return NextResponse.json({
      orderId: String(order._id),
      razorpayOrderId: rzpOrder.id,
      amount: totalAmount,
      amountInPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
    });
  } catch (error) {
    console.error("POST /api/orders/checkout error:", error);
    return NextResponse.json(
      { error: "Failed to initiate checkout" },
      { status: 500 }
    );
  }
}
