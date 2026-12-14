import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { quoteOrder } from "@/services/orderService";
import { quoteOrderSchema } from "@/validations/order";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = quoteOrderSchema.parse(body);

    const quote = await quoteOrder(
      authUser.userId,
      { items: parsed.items, addressId: parsed.addressId },
      origin
    );

    return apiSuccess({ quote }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
