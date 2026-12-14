import mongoose, { Schema, Document, Model } from "mongoose";

export const CUSTOM_ORDER_STATUSES = [
  "SUBMITTED",
  "REVIEWED",
  "QUOTED",
  "CONFIRMED",
  "CANCELLED",
] as const;

export type CustomOrderStatus = (typeof CUSTOM_ORDER_STATUSES)[number];

export interface ICustomOrder extends Document {
  userId: string;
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
  adminNotes?: string;
  status: CustomOrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

const CustomOrderSchema = new Schema<ICustomOrder>(
  {
    userId: { type: String, required: true, index: true },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    customerPhone: { type: String, required: true, trim: true, maxlength: 20 },
    customerEmail: { type: String, trim: true, lowercase: true, maxlength: 200 },
    cakeType: { type: String, default: "Eggless Custom Cake", trim: true, maxlength: 80 },
    occasion: { type: String, required: true, trim: true, maxlength: 80 },
    requestedSize: { type: String, default: "1 kg", trim: true, maxlength: 40 },
    flavor: { type: String, required: true, trim: true, maxlength: 80 },
    designDescription: { type: String, trim: true, maxlength: 1500 },
    referenceImageUrls: { type: [String], default: [] },
    messageOnCake: { type: String, trim: true, maxlength: 120 },
    deliveryDate: { type: String, required: true, trim: true },
    adminNotes: { type: String, trim: true, maxlength: 1500 },
    status: {
      type: String,
      enum: CUSTOM_ORDER_STATUSES,
      default: "SUBMITTED",
      index: true,
    },
  },
  { timestamps: true }
);

CustomOrderSchema.index({ userId: 1, createdAt: -1 });

const CustomOrder: Model<ICustomOrder> =
  mongoose.models.CustomOrder ||
  mongoose.model<ICustomOrder>("CustomOrder", CustomOrderSchema);

export default CustomOrder;
