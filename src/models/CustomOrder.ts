import mongoose, { Schema, Document, Model } from "mongoose";

export type CustomOrderStatus =
  | "submitted"
  | "reviewed"
  | "quoted"
  | "confirmed"
  | "cancelled";

export interface ICustomOrder extends Document {
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  occasion: string;
  flavor: string;
  weightKg: number;
  messageOnCake?: string;
  deliveryDate: string;
  notes?: string;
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
    occasion: { type: String, required: true, trim: true, maxlength: 80 },
    flavor: { type: String, required: true, trim: true, maxlength: 80 },
    weightKg: { type: Number, required: true, min: 0.5, max: 25 },
    messageOnCake: { type: String, trim: true, maxlength: 120 },
    deliveryDate: { type: String, required: true, trim: true },
    notes: { type: String, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ["submitted", "reviewed", "quoted", "confirmed", "cancelled"],
      default: "submitted",
      index: true,
    },
  },
  { timestamps: true }
);

const CustomOrder: Model<ICustomOrder> =
  mongoose.models.CustomOrder ||
  mongoose.model<ICustomOrder>("CustomOrder", CustomOrderSchema);

export default CustomOrder;
