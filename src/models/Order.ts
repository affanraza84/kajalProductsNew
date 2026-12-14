import mongoose, { Schema, Document, Model, Types } from "mongoose";

export type OrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "preparing"
  | "delivered"
  | "cancelled";

export interface IOrderItem {
  productId: Types.ObjectId;
  legacyId?: number;
  title: string;
  unitPrice: number;
  quantity: number;
  image: string;
}

export interface IShippingAddress {
  line1?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export interface IOrder extends Document {
  userId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  items: IOrderItem[];
  totalAmount: number;
  currency: string;
  status: OrderStatus;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  shippingAddress?: IShippingAddress;
  platform: "web" | "android";
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    legacyId: { type: Number },
    title: { type: String, required: true },
    unitPrice: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
    image: { type: String, required: true },
  },
  { _id: false }
);

const ShippingAddressSchema = new Schema<IShippingAddress>(
  {
    line1: { type: String },
    city: { type: String },
    state: { type: String },
    postalCode: { type: String },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    userId: { type: String, required: true, index: true },
    customerName: { type: String },
    customerEmail: { type: String },
    customerPhone: { type: String },
    items: { type: [OrderItemSchema], required: true },
    totalAmount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "preparing", "delivered", "cancelled"],
      default: "pending",
      index: true,
    },
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },
    shippingAddress: { type: ShippingAddressSchema },
    platform: {
      type: String,
      enum: ["web", "android"],
      default: "web",
    },
  },
  { timestamps: true }
);

const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);

export default Order;
