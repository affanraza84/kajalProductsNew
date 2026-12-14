import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  deleteUserAddress,
  updateUserAddress,
} from "@/services/addressService";
import { updateAddressSchema } from "@/validations/address";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireUser(request);
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateAddressSchema.parse(body);

    const address = await updateUserAddress(authUser.userId, id, parsed);
    return apiSuccess({ address }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await requireUser(request);
    const { id } = await context.params;

    const result = await deleteUserAddress(authUser.userId, id);
    return apiSuccess(result, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
