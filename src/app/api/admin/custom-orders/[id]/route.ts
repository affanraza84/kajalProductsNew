import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { updateCustomOrderAdmin } from "@/services/customOrderService";
import { updateCustomOrderAdminSchema } from "@/validations/customOrder";
import { handleRouteError } from "@/utils/apiResponse";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateCustomOrderAdminSchema.parse(body);

    const customOrder = await updateCustomOrderAdmin(id, parsed);
    return NextResponse.json({ customOrder });
  } catch (error) {
    return handleRouteError(error);
  }
}
