import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/dbConnect";
import { getAuthenticatedUser, unauthorizedResponse } from "@/lib/auth";
import Cart from "@/models/Cart";
import Product, { IProduct } from "@/models/Product";
import { ensureProductsSeeded, resolveImageUrl } from "@/lib/productService";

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
    return { items: [], totalAmount: 0, itemCount: 0 };
  }

  const hydratedItems = cart.items
    .map((item) => {
      const product = item.productId as unknown as IProduct | null;
      if (!product || !product.name) return null;
      const firstImage = product.images?.[0] || "";
      return {
        productId: String(product._id),
        id: product.legacyId ?? String(product._id),
        legacyId: product.legacyId,
        title: product.name,
        description: product.description,
        price: Math.round(product.priceInPaise / 100),
        priceInPaise: product.priceInPaise,
        image: resolveImageUrl(firstImage, origin),
        imagePath: firstImage,
        quantity: item.quantity,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const totalAmount = hydratedItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const itemCount = hydratedItems.reduce((sum, item) => sum + item.quantity, 0);

  return { items: hydratedItems, totalAmount, itemCount };
}

export async function GET(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { origin } = new URL(request.url);
    await dbConnect();
    await ensureProductsSeeded(origin);
    const data = await hydrateCart(authUser.userId, origin);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/cart error:", error);
    return NextResponse.json({ error: "Failed to fetch cart" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { origin } = new URL(request.url);
    const body = await request.json();
    const identifier = body.productId ?? body.legacyId ?? body.id;
    const quantity = Math.max(1, Number(body.quantity ?? 1));

    if (!identifier) {
      return NextResponse.json(
        { error: "productId or legacyId is required" },
        { status: 400 }
      );
    }

    await dbConnect();
    await ensureProductsSeeded(origin);

    const product = await findProductByIdentifier(identifier);
    if (!product || !product.isAvailable) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    let cart = await Cart.findOne({ userId: authUser.userId });
    if (!cart) {
      cart = new Cart({ userId: authUser.userId, items: [] });
    }

    const existing = cart.items.find(
      (item) => String(item.productId) === String(product._id)
    );
    if (existing) {
      existing.quantity += quantity;
    } else {
      cart.items.push({
        productId: product._id as mongoose.Types.ObjectId,
        legacyId: product.legacyId,
        quantity,
      });
    }

    await cart.save();
    const data = await hydrateCart(authUser.userId, origin);
    return NextResponse.json(data);
  } catch (error) {
    console.error("POST /api/cart error:", error);
    return NextResponse.json({ error: "Failed to add to cart" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { origin } = new URL(request.url);
    const body = await request.json();
    const identifier = body.productId ?? body.legacyId ?? body.id;
    const quantity = Number(body.quantity);

    if (!identifier || Number.isNaN(quantity)) {
      return NextResponse.json(
        { error: "productId and valid quantity are required" },
        { status: 400 }
      );
    }

    await dbConnect();
    await ensureProductsSeeded(origin);

    const product = await findProductByIdentifier(identifier);
    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const cart = await Cart.findOne({ userId: authUser.userId });
    if (!cart) {
      return NextResponse.json({ items: [], totalAmount: 0, itemCount: 0 });
    }

    if (quantity < 1) {
      cart.items = cart.items.filter(
        (item) => String(item.productId) !== String(product._id)
      );
    } else {
      const existing = cart.items.find(
        (item) => String(item.productId) === String(product._id)
      );
      if (existing) {
        existing.quantity = quantity;
      } else {
        cart.items.push({
          productId: product._id as mongoose.Types.ObjectId,
          legacyId: product.legacyId,
          quantity,
        });
      }
    }

    await cart.save();
    const data = await hydrateCart(authUser.userId, origin);
    return NextResponse.json(data);
  } catch (error) {
    console.error("PATCH /api/cart error:", error);
    return NextResponse.json({ error: "Failed to update cart" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    const { origin } = new URL(request.url);
    const body = await request.json();
    const rawItems: Array<{ productId?: string; legacyId?: number; id?: number; quantity: number }> =
      Array.isArray(body.items) ? body.items : [];

    await dbConnect();
    await ensureProductsSeeded(origin);

    const resolvedItems = [];
    for (const raw of rawItems) {
      const identifier = raw.productId ?? raw.legacyId ?? raw.id;
      const qty = Number(raw.quantity ?? 1);
      if (!identifier || qty < 1) continue;
      const product = await findProductByIdentifier(identifier);
      if (product && product.isAvailable) {
        resolvedItems.push({
          productId: product._id as mongoose.Types.ObjectId,
          legacyId: product.legacyId,
          quantity: qty,
        });
      }
    }

    await Cart.findOneAndUpdate(
      { userId: authUser.userId },
      { userId: authUser.userId, items: resolvedItems },
      { upsert: true, new: true }
    );

    const data = await hydrateCart(authUser.userId, origin);
    return NextResponse.json(data);
  } catch (error) {
    console.error("PUT /api/cart error:", error);
    return NextResponse.json({ error: "Failed to sync cart" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authUser = await getAuthenticatedUser();
  if (!authUser) return unauthorizedResponse();

  try {
    await dbConnect();
    const { searchParams, origin } = new URL(request.url);
    const productIdParam = searchParams.get("productId");

    if (!productIdParam) {
      await Cart.findOneAndUpdate({ userId: authUser.userId }, { items: [] });
      return NextResponse.json({ items: [], totalAmount: 0, itemCount: 0 });
    }

    const product = await findProductByIdentifier(productIdParam);
    const cart = await Cart.findOne({ userId: authUser.userId });
    if (cart && product) {
      cart.items = cart.items.filter(
        (item) => String(item.productId) !== String(product._id)
      );
      await cart.save();
    }

    const data = await hydrateCart(authUser.userId, origin);
    return NextResponse.json(data);
  } catch (error) {
    console.error("DELETE /api/cart error:", error);
    return NextResponse.json({ error: "Failed to clear cart" }, { status: 500 });
  }
}
