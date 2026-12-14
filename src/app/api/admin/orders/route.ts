import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/utils/apiResponse";
import Order from "@/models/Order";
import { resolveImageUrl } from "@/lib/productService";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await dbConnect();
    const { origin, searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const query: Record<string, unknown> = {};
    if (status) {
      query.status = status;
    }

    const orders = await Order.find(query).sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      orders: orders.map((order) => ({
        id: String(order._id),
        userId: order.userId,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        totalAmount: order.totalAmount,
        currency: order.currency,
        status: order.status,
        razorpayOrderId: order.razorpayOrderId,
        razorpayPaymentId: order.razorpayPaymentId,
        platform: order.platform,
        createdAt: order.createdAt,
        items: order.items.map((item) => ({
          ...item,
          productId: String(item.productId),
          image: resolveImageUrl(item.image, origin),
        })),
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
