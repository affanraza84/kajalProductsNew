import mongoose, { Schema, Document, Model } from "mongoose";

export type ProductCategory = "cake" | "cookie";

export interface IProduct extends Document {
  name: string;
  slug: string;
  description: string;
  priceInPaise: number;
  category: ProductCategory;
  ingredients: string[];
  images: string[];
  isFeatured: boolean;
  isAvailable: boolean;
  stock: number;
  legacyId?: number;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      minlength: [2, "Product name must be at least 2 characters"],
      maxlength: [120, "Product name cannot exceed 120 characters"],
    },
    slug: {
      type: String,
      required: [true, "Product slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Product description is required"],
      trim: true,
    },
    priceInPaise: {
      type: Number,
      required: [true, "Product price in paise is required"],
      min: [100, "Price must be at least 100 paise (₹1)"],
      validate: {
        validator: Number.isInteger,
        message: "priceInPaise must be an integer",
      },
    },
    category: {
      type: String,
      enum: {
        values: ["cake", "cookie"],
        message: "Category must be either 'cake' or 'cookie'",
      },
      required: [true, "Product category is required"],
      index: true,
    },
    ingredients: {
      type: [String],
      default: [],
    },
    images: {
      type: [String],
      required: [true, "At least one product image is required"],
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length > 0,
        message: "Product must have at least one image",
      },
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
    stock: {
      type: Number,
      default: 50,
      min: [0, "Stock cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "stock must be an integer",
      },
    },
    legacyId: {
      type: Number,
      unique: true,
      sparse: true,
      index: true,
    },
  },
  { timestamps: true }
);

ProductSchema.index({ category: 1, isAvailable: 1, isFeatured: 1 });
ProductSchema.index({ name: "text", description: "text" });

const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);

export default Product;
