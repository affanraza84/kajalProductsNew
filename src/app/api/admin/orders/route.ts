import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import {
  forbiddenResponse,
  getAuthenticatedUser,
  isUserAdmin,
  unauthorizedResponse,
} from "@/lib/auth";
import Order from "@/models/Order";
import { resolveImageUrl } from "@/lib/productService";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();
  if (!(await isUserAdmin(authUser.userId))) return forbiddenResponse();

  try {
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
    console.error("GET /api/admin/orders error:", error);
    return NextResponse.json(
      { error: "Failed to fetch orders" },
      { status: 500 }
    );
  }
}
