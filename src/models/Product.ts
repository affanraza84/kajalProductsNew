import mongoose, { Schema, Document, Model } from "mongoose";

export type ProductCategory = "cake" | "cookie";

export interface IProduct extends Document {
  legacyId?: number;
  slug: string;
  title: string;
  description: string;
  price: number;
  category: ProductCategory;
  ingredients: string;
  isFeatured: boolean;
  isAvailable: boolean;
  image: string;
  stock: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    legacyId: { type: Number, index: true, sparse: true, unique: true },
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 1 },
    category: {
      type: String,
      enum: ["cake", "cookie"],
      required: true,
      index: true,
    },
    ingredients: { type: String, default: "" },
    isFeatured: { type: Boolean, default: false, index: true },
    isAvailable: { type: Boolean, default: true, index: true },
    image: { type: String, required: true },
    stock: { type: Number, default: 50, min: 0 },
  },
  { timestamps: true }
);

const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);

export default Product;
