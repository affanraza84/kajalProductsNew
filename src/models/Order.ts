import mongoose, { Schema, Document, Model, Types } from "mongoose";

export const ORDER_STATUSES = [
  "PENDING",
  "PROCESSING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "PENDING",
  "PAYMENT_INITIATED",
  "PAID",
  "FAILED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface IOrderItem {
  productId: Types.ObjectId;
  legacyId?: number;
  name: string;
  slug: string;
  quantity: number;
  unitPriceInPaise: number;
  lineTotalInPaise: number;
  image: string;
}

export interface IDeliveryAddressSnapshot {
  addressId?: Types.ObjectId;
  label?: string;
  recipientName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  deliveryInstructions?: string;
}

export interface IOrder extends Document {
  orderNumber: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  items: IOrderItem[];
  subtotalInPaise: number;
  deliveryFeeInPaise: number;
  discountInPaise: number;
  totalInPaise: number;
  currency: string;
  deliveryAddress?: IDeliveryAddressSnapshot;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  idempotencyKey?: string;
  platform: "web" | "android";
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    legacyId: { type: Number },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceInPaise: { type: Number, required: true, min: 100 },
    lineTotalInPaise: { type: Number, required: true, min: 100 },
    image: { type: String, default: "" },
  },
  { _id: false }
);

const DeliveryAddressSnapshotSchema = new Schema<IDeliveryAddressSnapshot>(
  {
    addressId: { type: Schema.Types.ObjectId, ref: "Address" },
    label: { type: String, trim: true },
    recipientName: { type: String, trim: true },
    phone: { type: String, trim: true },
    line1: { type: String, required: true, trim: true },
    line2: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    country: { type: String, trim: true },
    deliveryInstructions: { type: String, trim: true },
  },
  { _id: false }
);

const OrderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    customerName: { type: String, trim: true },
    customerEmail: { type: String, trim: true },
    customerPhone: { type: String, trim: true },
    items: {
      type: [OrderItemSchema],
      required: true,
      validate: {
        validator: (arr: IOrderItem[]) => Array.isArray(arr) && arr.length > 0,
        message: "Order must contain at least one item",
      },
    },
    subtotalInPaise: { type: Number, required: true, min: 0 },
    deliveryFeeInPaise: { type: Number, required: true, min: 0 },
    discountInPaise: { type: Number, required: true, min: 0, default: 0 },
    totalInPaise: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "INR" },
    deliveryAddress: { type: DeliveryAddressSnapshotSchema },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "PENDING",
      index: true,
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      default: "PENDING",
      index: true,
    },
    razorpayOrderId: { type: String, unique: true, sparse: true },
    razorpayPaymentId: { type: String },
    razorpaySignature: { type: String },
    idempotencyKey: { type: String },
    platform: {
      type: String,
      enum: ["web", "android"],
      default: "web",
    },
  },
  { timestamps: true }
);

OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index(
  { userId: 1, idempotencyKey: 1 },
  { unique: true, sparse: true }
);

const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);

export default Order;
