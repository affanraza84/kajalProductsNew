import dbConnect from "@/lib/dbConnect";
import Address, { IAddress } from "@/models/Address";

function serializeAddress(addr: IAddress) {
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
