import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import { requireAdmin } from "@/lib/auth";
import { handleRouteError } from "@/utils/apiResponse";
import Order, { OrderStatus } from "@/models/Order";

const VALID_STATUSES: OrderStatus[] = [
  "pending",
  "paid",
  "failed",
  "preparing",
  "delivered",
  "cancelled",
];

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }
    const body = await request.json();
    const status = body.status as OrderStatus;

    if (!VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Invalid order status" },
        { status: 400 }
      );
    }

    await dbConnect();
    const updated = await Order.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({
      order: {
        id: String(updated._id),
        status: updated.status,
      },
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
