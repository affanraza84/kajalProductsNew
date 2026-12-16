import mongoose, { Schema, Document, Model, Types } from "mongoose";
import { PAYMENT_STATUSES, type PaymentStatus } from "@/models/Order";

export interface IPaymentVerification {
  verifiedAt?: Date;
  method?: "signature" | "webhook";
  signatureValid?: boolean;
}

export interface IPayment extends Document {
  paymentNumber: string;
  userId: string;
  orderId: Types.ObjectId;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  amountInPaise: number;
  currency: string;
  status: PaymentStatus;
  verification?: IPaymentVerification;
  webhookEventIds: string[];
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentVerificationSchema = new Schema<IPaymentVerification>(
  {
    verifiedAt: { type: Date },
    method: { type: String, enum: ["signature", "webhook"] },
    signatureValid: { type: Boolean },
  },
  { _id: false }
);

const PaymentSchema = new Schema<IPayment>(
  {
    paymentNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    razorpayOrderId: { type: String, required: true, unique: true, index: true },
    razorpayPaymentId: { type: String, sparse: true, index: true },
    amountInPaise: { type: Number, required: true, min: 100 },
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "PAYMENT_INITIATED",
      index: true,
    },
    verification: { type: PaymentVerificationSchema },
    webhookEventIds: { type: [String], default: [] },
    failureReason: { type: String },
  },
  { timestamps: true }
);

PaymentSchema.index({ orderId: 1, status: 1 });

const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>("Payment", PaymentSchema);

export default Payment;
