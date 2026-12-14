import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getUserCustomOrderById } from "@/services/customOrderService";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireUser(request);
    const { id } = await context.params;
    const customOrder = await getUserCustomOrderById(authUser.userId, id);
    return apiSuccess({ customOrder }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
