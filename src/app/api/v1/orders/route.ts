import { NextRequest } from "next/server";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import {
  createServerCalculatedOrder,
  listUserOrders,
} from "@/services/orderService";
import { createOrderSchema, orderQuerySchema } from "@/validations/order";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { searchParams, origin } = new URL(request.url);
    const parsed = orderQuerySchema.parse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listUserOrders(authUser.userId, {
      page: parsed.page,
      limit: parsed.limit,
      origin,
    });

    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = createOrderSchema.parse(body);

    const order = await createServerCalculatedOrder({
      userId: authUser.userId,
      items: parsed.items,
      customerName: parsed.customerName,
      customerEmail: parsed.customerEmail,
      customerPhone: parsed.customerPhone,
      shippingAddress: parsed.shippingAddress,
      platform: parsed.platform,
      origin,
    });

    return apiSuccess({ order }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
