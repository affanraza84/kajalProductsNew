import { NextRequest } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import { requireUser } from "@/lib/auth";
import Cart from "@/models/Cart";
import Product, { IProduct } from "@/models/Product";
import { ensureProductsSeeded, resolveImageUrl } from "@/services/productService";
import {
  cartItemSchema,
  syncCartSchema,
  updateCartItemSchema,
} from "@/validations/cart";
import { apiError, apiSuccess, handleRouteError } from "@/utils/apiResponse";

async function findProductByIdentifier(identifier: string | number) {
  if (typeof identifier === "string" && mongoose.Types.ObjectId.isValid(identifier)) {
    const byId = await Product.findById(identifier);
    if (byId) return byId;
  }
  const num = Number(identifier);
  if (!Number.isNaN(num)) {
    const byLegacy = await Product.findOne({ legacyId: num });
    if (byLegacy) return byLegacy;
  }
  if (typeof identifier === "string") {
    return Product.findOne({ slug: identifier.toLowerCase() });
  }
  return null;
}

async function hydrateCart(userId: string, origin: string) {
  const cart = await Cart.findOne({ userId }).populate("items.productId").lean();
  if (!cart) {
    return { items: [], subtotalInPaise: 0, itemCount: 0 };
  }

  const hydratedItems = cart.items
    .map((item) => {
      const product = item.productId as unknown as IProduct | null;
      if (!product || !product.name) return null;
      const firstImage = product.images?.[0] || "";
      return {
        productId: String(product._id),
        legacyId: product.legacyId,
        name: product.name,
        slug: product.slug,
        priceInPaise: product.priceInPaise,
        priceInRupees: Math.round(product.priceInPaise / 100),
        image: resolveImageUrl(firstImage, origin),
        quantity: item.quantity,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const subtotalInPaise = hydratedItems.reduce(
    (sum, item) => sum + item.priceInPaise * item.quantity,
    0
  );
  const itemCount = hydratedItems.reduce((sum, item) => sum + item.quantity, 0);

  return { items: hydratedItems, subtotalInPaise, itemCount };
}

export async function GET(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    await dbConnect();
    await ensureProductsSeeded(origin);
    const cart = await hydrateCart(authUser.userId, origin);
    return apiSuccess({ cart }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = cartItemSchema.parse(body);

    const identifier = parsed.productId ?? parsed.legacyId;
    if (!identifier) {
      return apiError("VALIDATION_ERROR", "productId or legacyId is required", 400);
    }

    await dbConnect();
    await ensureProductsSeeded(origin);

    const product = await findProductByIdentifier(identifier);
    if (!product || !product.isAvailable) {
      return apiError("NOT_FOUND", "Product not found", 404);
    }

    let cartDoc = await Cart.findOne({ userId: authUser.userId });
    if (!cartDoc) {
      cartDoc = new Cart({ userId: authUser.userId, items: [] });
    }

    const existing = cartDoc.items.find(
      (item) => String(item.productId) === String(product._id)
    );
    if (existing) {
      existing.quantity += parsed.quantity;
    } else {
      cartDoc.items.push({
        productId: product._id as mongoose.Types.ObjectId,
        legacyId: product.legacyId,
        quantity: parsed.quantity,
      });
    }

    await cartDoc.save();
    const cart = await hydrateCart(authUser.userId, origin);
    return apiSuccess({ cart }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = updateCartItemSchema.parse(body);

    const identifier = parsed.productId ?? parsed.legacyId;
    if (!identifier) {
      return apiError("VALIDATION_ERROR", "productId or legacyId is required", 400);
    }

    await dbConnect();
    await ensureProductsSeeded(origin);

    const product = await findProductByIdentifier(identifier);
    if (!product) {
      return apiError("NOT_FOUND", "Product not found", 404);
    }

    const cartDoc = await Cart.findOne({ userId: authUser.userId });
    if (!cartDoc) {
      return apiSuccess({ cart: { items: [], subtotalInPaise: 0, itemCount: 0 } }, 200);
    }

    if (parsed.quantity < 1) {
      cartDoc.items = cartDoc.items.filter(
        (item) => String(item.productId) !== String(product._id)
      );
    } else {
      const existing = cartDoc.items.find(
        (item) => String(item.productId) === String(product._id)
      );
      if (existing) {
        existing.quantity = parsed.quantity;
      } else {
        cartDoc.items.push({
          productId: product._id as mongoose.Types.ObjectId,
          legacyId: product.legacyId,
          quantity: parsed.quantity,
        });
      }
    }

    await cartDoc.save();
    const cart = await hydrateCart(authUser.userId, origin);
    return apiSuccess({ cart }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { origin } = new URL(request.url);
    const body = await request.json();
    const parsed = syncCartSchema.parse(body);

    await dbConnect();
    await ensureProductsSeeded(origin);

    const resolvedItems = [];
    for (const raw of parsed.items) {
      const identifier = raw.productId ?? raw.legacyId;
      if (!identifier) continue;
      const product = await findProductByIdentifier(identifier);
      if (product && product.isAvailable) {
        resolvedItems.push({
          productId: product._id as mongoose.Types.ObjectId,
          legacyId: product.legacyId,
          quantity: raw.quantity,
        });
      }
    }

    await Cart.findOneAndUpdate(
      { userId: authUser.userId },
      { userId: authUser.userId, items: resolvedItems },
      { upsert: true, new: true }
    );

    const cart = await hydrateCart(authUser.userId, origin);
    return apiSuccess({ cart }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const authUser = await requireUser(request);
    const { searchParams, origin } = new URL(request.url);
    const productIdParam = searchParams.get("productId");

    await dbConnect();

    if (!productIdParam) {
      await Cart.findOneAndUpdate({ userId: authUser.userId }, { items: [] });
      return apiSuccess({ cart: { items: [], subtotalInPaise: 0, itemCount: 0 } }, 200);
    }

    const product = await findProductByIdentifier(productIdParam);
    const cartDoc = await Cart.findOne({ userId: authUser.userId });
    if (cartDoc && product) {
      cartDoc.items = cartDoc.items.filter(
        (item) => String(item.productId) !== String(product._id)
      );
      await cartDoc.save();
    }

    const cart = await hydrateCart(authUser.userId, origin);
    return apiSuccess({ cart }, 200);
  } catch (error) {
    return handleRouteError(error);
  }
}
