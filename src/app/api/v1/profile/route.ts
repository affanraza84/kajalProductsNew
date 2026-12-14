import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { getCustomerProfile, updateCustomerProfile } from "@/services/profileService";
import { updateProfileSchema } from "@/validations/profile";
import { apiSuccess, handleRouteError } from "@/utils/apiResponse";

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const profile = await getCustomerProfile(authUser.userId);
    return apiSuccess({ profile }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const body = await request.json();
    const parsed = updateProfileSchema.parse(body);
    const profile = await updateCustomerProfile(authUser.userId, parsed);
    return apiSuccess({ profile }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
