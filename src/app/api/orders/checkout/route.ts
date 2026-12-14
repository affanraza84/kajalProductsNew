import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { requireUser } from "@/lib/auth";
import Cart from "@/models/Cart";
import { createOrder } from "@/services/orderService";
import { createRazorpayPaymentOrder } from "@/services/paymentService";
import { handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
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
        items: requestedItems.map(
          (i: { productId?: string; legacyId?: number; id?: number; quantity: number }) => ({
            productId: i.productId,
            legacyId: i.legacyId ?? i.id,
            quantity: Number(i.quantity),
          })
        ),
        customerName: body.customerName,
        customerEmail: body.customerEmail,
        customerPhone: body.customerPhone,
        shippingAddress: body.shippingAddress,
        platform: body.platform === "android" ? "android" : "web",
      },
      origin
    );

    const paymentOrder = await createRazorpayPaymentOrder({
      userId: authUser.userId,
      orderId: order.id,
    });

    return NextResponse.json({
      orderId: paymentOrder.orderId,
      orderNumber: paymentOrder.orderNumber,
      razorpayOrderId: paymentOrder.razorpayOrderId,
      amount: paymentOrder.amountInRupees,
      amountInPaise: paymentOrder.amountInPaise,
      currency: paymentOrder.currency,
      keyId: paymentOrder.keyId,
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
