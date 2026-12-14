import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getUserOrderById } from "@/services/orderService";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireUser(request);
    const { id } = await context.params;
    const { origin } = new URL(request.url);
    const order = await getUserOrderById(authUser.userId, id, origin);
    return apiSuccess({ order }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
