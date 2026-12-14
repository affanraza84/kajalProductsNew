import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import CustomerProfile, { ICustomerProfile } from "@/models/CustomerProfile";
import { AppError } from "@/utils/apiResponse";

function serializeProfile(profile: ICustomerProfile) {
  return {
    id: String(profile._id),
    userId: profile.userId,
    name: profile.name ?? "",
    email: profile.email ?? "",
    phone: profile.phone ?? "",
    defaultAddressId: profile.defaultAddressId
      ? String(profile.defaultAddressId)
      : null,
    metadata: profile.metadata ?? {},
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

export async function getCustomerProfile(userId: string) {
  await dbConnect();

  const profile = await CustomerProfile.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId } },
    { upsert: true, new: true }
  );

  return serializeProfile(profile);
}

export async function updateCustomerProfile(
  userId: string,
  updates: {
    name?: string;
    email?: string;
    phone?: string;
    defaultAddressId?: string;
    metadata?: Record<string, unknown>;
  }
) {
  if (
    updates.defaultAddressId &&
    !mongoose.Types.ObjectId.isValid(updates.defaultAddressId)
  ) {
    throw new AppError("BAD_REQUEST", "Invalid defaultAddressId", 400);
  }

  await dbConnect();

  const profile = await CustomerProfile.findOneAndUpdate(
    { userId },
    { $set: updates },
    { upsert: true, new: true }
  );

  return serializeProfile(profile);
}
