import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import Order from "@/models/Order";
import { resolveImageUrl } from "@/lib/productService";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    await dbConnect();
    const { origin } = new URL(request.url);
    const orders = await Order.find({ userId: authUser.userId })
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      orders: orders.map((order) => ({
        id: String(order._id),
        status: order.status,
        totalAmount: order.totalAmount,
        currency: order.currency,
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
    console.error("GET /api/orders error:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}
