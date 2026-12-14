import { NextRequest } from "next/server";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import {
  createCustomOrder,
  listUserCustomOrders,
} from "@/services/customOrderService";
import { createCustomOrderSchema } from "@/validations/customOrder";
import { orderQuerySchema } from "@/validations/order";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(request.url);
    const parsed = orderQuerySchema.parse({
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    const result = await listUserCustomOrders(authUser.userId, {
      page: parsed.page,
      limit: parsed.limit,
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
    const body = await request.json();
    const parsed = createCustomOrderSchema.parse(body);
    const customOrder = await createCustomOrder(authUser.userId, parsed);
    return apiSuccess({ customOrder }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
