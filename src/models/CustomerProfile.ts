import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ICustomerProfile extends Document {
  userId: string;
  name?: string;
  email?: string;
  phone?: string;
  defaultAddressId?: Types.ObjectId;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerProfileSchema = new Schema<ICustomerProfile>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    name: { type: String, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 200 },
    phone: { type: String, trim: true, maxlength: 20 },
    defaultAddressId: { type: Schema.Types.ObjectId, ref: "Address" },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const CustomerProfile: Model<ICustomerProfile> =
  mongoose.models.CustomerProfile ||
  mongoose.model<ICustomerProfile>("CustomerProfile", CustomerProfileSchema);

export default CustomerProfile;
