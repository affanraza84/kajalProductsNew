import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rateLimit";
import { verifyAndCapturePayment } from "@/services/paymentService";
import { verifyPaymentSchema } from "@/validations/payment";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    await enforceRateLimit(request, "razorpay-verify", 20, 60_000, authUser.userId);
    const body = await request.json();
    const parsed = verifyPaymentSchema.parse(body);

    const result = await verifyAndCapturePayment({
      userId: authUser.userId,
      razorpayOrderId: parsed.razorpay_order_id,
      razorpayPaymentId: parsed.razorpay_payment_id,
      razorpaySignature: parsed.razorpay_signature,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
