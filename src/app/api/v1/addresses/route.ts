import { NextRequest } from "next/server";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import { createUserAddress, listUserAddresses } from "@/services/addressService";
import { createAddressSchema } from "@/validations/address";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET() {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const addresses = await listUserAddresses(authUser.userId);
    return apiSuccess({ addresses }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = createAddressSchema.parse(body);
    const address = await createUserAddress(authUser.userId, parsed);
    return apiSuccess({ address }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
