import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import dbConnect from "@/lib/dbConnect";
import Cart from "@/models/Cart";
import { createOrder } from "@/services/orderService";
import { createRazorpayPaymentOrder } from "@/services/paymentService";
import { apiError, apiSuccess, handleRouteError } from "@/utils/apiResponse";

/**
 * Legacy payment order endpoint refactored to enforce server-calculated
 * Order creation + Payment record persistence.
 */
export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const body = await request.json().catch(() => ({}));

    if (typeof body.orderId === "string" && body.orderId.trim().length > 0) {
      const paymentOrder = await createRazorpayPaymentOrder({
        userId: authUser.userId,
        orderId: body.orderId.trim(),
      });
      return apiSuccess(paymentOrder, paymentOrder.reused ? 200 : 201);
    }

    await dbConnect();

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
      return apiError(
        "BAD_REQUEST",
        "Cart is empty. Add items before checkout.",
        400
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

    return apiSuccess(paymentOrder, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
