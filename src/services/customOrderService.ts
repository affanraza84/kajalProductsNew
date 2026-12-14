import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import CustomOrder, {
  CustomOrderStatus,
  ICustomOrder,
} from "@/models/CustomOrder";
import { PaginationMeta } from "@/types/api";
import { AppError } from "@/utils/apiResponse";

function serializeCustomOrder(doc: ICustomOrder, includeAdminNotes = false) {
  return {
    id: String(doc._id),
    userId: doc.userId,
    customerName: doc.customerName,
    customerPhone: doc.customerPhone,
    customerEmail: doc.customerEmail ?? "",
    cakeType: doc.cakeType,
    occasion: doc.occasion,
    requestedSize: doc.requestedSize,
    flavor: doc.flavor,
    designDescription: doc.designDescription ?? "",
    referenceImageUrls: doc.referenceImageUrls ?? [],
    messageOnCake: doc.messageOnCake ?? "",
    deliveryDate: doc.deliveryDate,
    ...(includeAdminNotes ? { adminNotes: doc.adminNotes ?? "" } : {}),
    status: doc.status,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function createCustomOrder(
  userId: string,
  input: {
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    cakeType: string;
    occasion: string;
    requestedSize: string;
    flavor: string;
    designDescription?: string;
    referenceImageUrls: string[];
    messageOnCake?: string;
    deliveryDate: string;
    notes?: string;
  }
) {
  await dbConnect();
  const created = await CustomOrder.create({
    userId,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    customerEmail: input.customerEmail,
    cakeType: input.cakeType,
    occasion: input.occasion,
    requestedSize: input.requestedSize,
    flavor: input.flavor,
    designDescription: input.designDescription ?? input.notes,
    referenceImageUrls: input.referenceImageUrls,
    messageOnCake: input.messageOnCake,
    deliveryDate: input.deliveryDate,
    status: "SUBMITTED",
  });
  return serializeCustomOrder(created, false);
}

export async function listUserCustomOrders(
  userId: string,
  options: { page?: number; limit?: number } = {}
): Promise<{
  customOrders: ReturnType<typeof serializeCustomOrder>[];
  pagination: PaginationMeta;
}> {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(50, Math.max(1, options.limit ?? 20));

  await dbConnect();

  const [total, docs] = await Promise.all([
    CustomOrder.countDocuments({ userId }),
    CustomOrder.find({ userId })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    customOrders: docs.map((d) => serializeCustomOrder(d, false)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

export async function getUserCustomOrderById(userId: string, id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("BAD_REQUEST", "Invalid custom order ID", 400);
  }

  await dbConnect();
  const doc = await CustomOrder.findOne({ _id: id, userId });
  if (!doc) {
    throw new AppError("NOT_FOUND", "Custom order not found", 404);
  }

  return serializeCustomOrder(doc, false);
}

export async function listAllCustomOrdersAdmin(options: {
  status?: CustomOrderStatus;
  page?: number;
  limit?: number;
} = {}) {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 50));

  await dbConnect();
  const filter: Record<string, unknown> = {};
  if (options.status) {
    filter.status = options.status;
  }

  const [total, docs] = await Promise.all([
    CustomOrder.countDocuments(filter),
    CustomOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    customOrders: docs.map((d) => serializeCustomOrder(d, true)),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

export async function updateCustomOrderAdmin(
  id: string,
  updates: { status?: CustomOrderStatus; adminNotes?: string }
) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError("BAD_REQUEST", "Invalid custom order ID", 400);
  }

  await dbConnect();
  const updated = await CustomOrder.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true }
  );
  if (!updated) {
    throw new AppError("NOT_FOUND", "Custom order not found", 404);
  }

  return serializeCustomOrder(updated, true);
}
