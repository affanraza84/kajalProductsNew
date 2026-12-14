import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import { requireAdmin } from "@/lib/auth";
import Order from "@/models/Order";
import { serializeOrder } from "@/services/orderService";
import { handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    await requireAdmin(request);
    await dbConnect();
    const { origin, searchParams } = new URL(request.url);
    const orderStatus = searchParams.get("status");

    const query: Record<string, unknown> = {};
    if (orderStatus) {
      query.orderStatus = orderStatus;
    }

    const orders = await Order.find(query).sort({ createdAt: -1 });

    return NextResponse.json({
      orders: orders.map((order) => serializeOrder(order, origin)),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
