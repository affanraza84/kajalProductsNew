import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createUserAddress, listUserAddresses } from "@/services/addressService";
import { createAddressSchema } from "@/validations/address";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const addresses = await listUserAddresses(authUser.userId);
    return apiSuccess({ addresses }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const body = await request.json();
    const parsed = createAddressSchema.parse(body);
    const address = await createUserAddress(authUser.userId, parsed);
    return apiSuccess({ address }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
