"use client";

import { useEffect, useState } from "react";

export interface StorefrontProduct {
  id: number;
  productId: string;
  slug: string;
  title: string;
  description: string;
  price: number;
  priceInPaise: number;
  category: "cake" | "cookie";
  ingredients: string;
  isFeatured: boolean;
  image: string;
}

interface ApiProduct {
  id: string;
  legacyId?: number;
  slug: string;
  name: string;
  description: string;
  priceInPaise: number;
  priceInRupees: number;
  category: "cake" | "cookie";
  ingredients: string[];
  images: string[];
  imagePaths?: string[];
  isFeatured: boolean;
}

export function useProducts(options?: {
  category?: "cake" | "cookie";
  featured?: boolean;
}) {
  const [products, setProducts] = useState<StorefrontProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ limit: "100" });
    if (options?.category) params.set("category", options.category);
    if (options?.featured) params.set("featured", "true");

    fetch(`/api/v1/products?${params.toString()}`)
      .then(async (res) => {
        const payload = await res.json().catch(() => null);
        if (!res.ok || payload?.success === false) {
          const message =
            payload?.error?.message ||
            `Unable to load products (HTTP ${res.status})`;
          throw new Error(message);
        }
        return payload;
      })
      .then((payload) => {
        const productList = payload?.data?.products ?? payload?.products;
        if (!active) return;
        if (!Array.isArray(productList)) {
          throw new Error("Unexpected product response format");
        }
        const mapped: StorefrontProduct[] = productList.map(
          (p: ApiProduct, idx: number) => ({
            id: p.legacyId ?? idx + 1000,
            productId: p.id,
            slug: p.slug,
            title: p.name,
            description: p.description,
            price: p.priceInRupees,
            priceInPaise: p.priceInPaise,
            category: p.category,
            ingredients: Array.isArray(p.ingredients)
              ? p.ingredients.join(", ")
              : "",
            isFeatured: p.isFeatured,
            image: p.imagePaths?.[0] || p.images?.[0] || "/hero-cake.png",
          })
        );
        setProducts(mapped);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg =
          err instanceof Error ? err.message : "Failed to load products";
        console.error("useProducts error:", msg);
        setError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [options?.category, options?.featured]);

  return { products, loading, error };
}
