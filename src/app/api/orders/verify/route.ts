import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { markOrderPaid } from "@/services/paymentService";
import { verifyPaymentSchema } from "@/validations/payment";
import { handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const body = await request.json();
    const parsed = verifyPaymentSchema.parse(body);

    const order = await markOrderPaid({
      userId: authUser.userId,
      razorpayOrderId: parsed.razorpay_order_id,
      razorpayPaymentId: parsed.razorpay_payment_id,
      razorpaySignature: parsed.razorpay_signature,
    });

    return NextResponse.json({ success: true, order });
  } catch (error) {
    return handleRouteError(error);
  }
}
