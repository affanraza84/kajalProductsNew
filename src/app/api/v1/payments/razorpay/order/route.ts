import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createRazorpayPaymentOrder } from "@/services/paymentService";
import { createRazorpayOrderSchema } from "@/validations/payment";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const body = await request.json();
    const parsed = createRazorpayOrderSchema.parse(body);

    const paymentOrder = await createRazorpayPaymentOrder({
      userId: authUser.userId,
      orderId: parsed.orderId,
    });

    return apiSuccess(paymentOrder, paymentOrder.reused ? 200 : 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
