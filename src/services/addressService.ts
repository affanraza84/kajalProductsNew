import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import Address, { IAddress } from "@/models/Address";
import { AppError } from "@/utils/apiResponse";

export function serializeAddress(addr: IAddress) {
  return {
    id: String(addr._id),
    userId: addr.userId,
    label: addr.label,
    recipientName: addr.recipientName,
    phone: addr.phone,
    line1: addr.line1,
    line2: addr.line2 ?? "",
    city: addr.city,
    state: addr.state,
    postalCode: addr.postalCode,
    country: addr.country,
    deliveryInstructions: addr.deliveryInstructions ?? "",
    isDefault: addr.isDefault,
    createdAt: addr.createdAt.toISOString(),
    updatedAt: addr.updatedAt.toISOString(),
  };
}

export async function listUserAddresses(userId: string) {
  await dbConnect();
  const addresses = await Address.find({ userId }).sort({
    isDefault: -1,
    createdAt: -1,
  });
  return addresses.map(serializeAddress);
}

export async function createUserAddress(
  userId: string,
  input: {
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    deliveryInstructions?: string;
    isDefault: boolean;
  }
) {
  await dbConnect();

  const existingCount = await Address.countDocuments({ userId });
  const shouldBeDefault = input.isDefault || existingCount === 0;

  if (shouldBeDefault) {
    await Address.updateMany({ userId, isDefault: true }, { isDefault: false });
  }

  const created = await Address.create({
    userId,
    ...input,
    isDefault: shouldBeDefault,
  });

  return serializeAddress(created);
}

export async function updateUserAddress(
  userId: string,
  addressId: string,
  updates: Partial<{
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    deliveryInstructions?: string;
    isDefault: boolean;
  }>
) {
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    throw new AppError("BAD_REQUEST", "Invalid address ID", 400);
  }

  await dbConnect();

  const existing = await Address.findOne({ _id: addressId, userId });
  if (!existing) {
    throw new AppError("NOT_FOUND", "Address not found", 404);
  }

  if (updates.isDefault === true) {
    await Address.updateMany(
      { userId, _id: { $ne: existing._id }, isDefault: true },
      { isDefault: false }
    );
  }

  Object.assign(existing, updates);
  await existing.save();

  return serializeAddress(existing);
}

export async function deleteUserAddress(userId: string, addressId: string) {
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    throw new AppError("BAD_REQUEST", "Invalid address ID", 400);
  }

  await dbConnect();

  const deleted = await Address.findOneAndDelete({ _id: addressId, userId });
  if (!deleted) {
    throw new AppError("NOT_FOUND", "Address not found", 404);
  }

  if (deleted.isDefault) {
    const fallback = await Address.findOne({ userId }).sort({ createdAt: -1 });
    if (fallback) {
      fallback.isDefault = true;
      await fallback.save();
    }
  }

  return { deleted: true, id: String(deleted._id) };
}
