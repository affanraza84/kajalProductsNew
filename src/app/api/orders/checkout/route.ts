import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import dbConnect from "@/lib/dbConnect";
import { requireUser } from "@/lib/auth";
import Cart from "@/models/Cart";
import Order from "@/models/Order";
import { createOrder } from "@/services/orderService";
import { handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);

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

    const body = await request.json().catch(() => ({}));
    let requestedItems = Array.isArray(body.items) ? body.items : [];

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

    const { order } = await createOrder(
      authUser.userId,
      {
        items: requestedItems.map((i: { productId?: string; legacyId?: number; id?: number; quantity: number }) => ({
          productId: i.productId,
          legacyId: i.legacyId ?? i.id,
          quantity: Number(i.quantity),
        })),
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        customerPhone: body.customerPhone,
        shippingAddress: body.shippingAddress,
        platform: body.platform === "android" ? "android" : "web",
      },
      origin
    );

    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const rzpOrder = await razorpay.orders.create({
      amount: order.totalInPaise,
      currency: "INR",
      receipt: order.orderNumber,
      notes: {
        orderId: order.id,
        userId: authUser.userId,
        platform: order.platform,
      },
    });

    await Order.findByIdAndUpdate(order.id, { razorpayOrderId: rzpOrder.id });

    return NextResponse.json({
      orderId: order.id,
      orderNumber: order.orderNumber,
      razorpayOrderId: rzpOrder.id,
      amount: order.totalAmountInRupees,
      amountInPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
