import dbConnect from "@/lib/dbConnect";
import CustomOrder, { ICustomOrder } from "@/models/CustomOrder";
import { PaginationMeta } from "@/types/api";

function serializeCustomOrder(doc: ICustomOrder) {
  return {
    id: String(doc._id),
    userId: doc.userId,
    customerName: doc.customerName,
    customerPhone: doc.customerPhone,
    customerEmail: doc.customerEmail ?? "",
    occasion: doc.occasion,
    flavor: doc.flavor,
    weightKg: doc.weightKg,
    messageOnCake: doc.messageOnCake ?? "",
    deliveryDate: doc.deliveryDate,
    notes: doc.notes ?? "",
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
    occasion: string;
    flavor: string;
    weightKg: number;
    messageOnCake?: string;
    deliveryDate: string;
    notes?: string;
  }
) {
  await dbConnect();
  const created = await CustomOrder.create({
    userId,
    ...input,
    status: "submitted",
  });
  return serializeCustomOrder(created);
}

export async function listUserCustomOrders(
  userId: string,
  options: { page?: number; limit?: number } = {}
): Promise<{ customOrders: ReturnType<typeof serializeCustomOrder>[]; pagination: PaginationMeta }> {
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
    customOrders: docs.map(serializeCustomOrder),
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
