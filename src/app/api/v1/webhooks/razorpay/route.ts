import { NextRequest } from "next/server";
import { reconcileRazorpayWebhook } from "@/services/paymentService";
import { apiError, apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const signature = request.headers.get("x-razorpay-signature");
    if (!signature) {
      return apiError("BAD_REQUEST", "Missing webhook signature", 400);
    }

    const eventId = request.headers.get("x-razorpay-event-id");
    const rawBody = await request.text();

    const result = await reconcileRazorpayWebhook({
      rawBody,
      signature,
      eventId,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
