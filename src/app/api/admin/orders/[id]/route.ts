import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Order from "@/models/Order";
import { requireAdmin } from "@/lib/auth";
import { serializeOrder, transitionOrderStatus } from "@/services/orderService";
import { updateOrderStatusSchema } from "@/validations/order";
import { handleRouteError } from "@/utils/apiResponse";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }
    await dbConnect();
    const order = await Order.findById(id);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const { origin } = new URL(request.url);
    return NextResponse.json({ order: serializeOrder(order, origin) });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = updateOrderStatusSchema.parse({
      orderStatus: body.orderStatus ?? body.status,
    });

    const order = await transitionOrderStatus(id, parsed.orderStatus, origin);
    return NextResponse.json({ order });
  } catch (error) {
    return handleRouteError(error);
  }
}
