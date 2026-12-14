"use client";
import React from 'react';
import { HoverEffect } from "../components/ui/card-hover-effect";
import { GlobalSpinner } from "../components/ui/GlobalSpinner";
import { useProducts } from "../../hooks/useProducts";

export default function CookiesPage() {
  const { products: cookies, loading, error } = useProducts({ category: "cookie" });
  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-100 to-white pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-12">
            <h1 className="text-4xl font-bold text-gray-900 pt-10">
                Our Delicious Cookie Collection
            </h1>
            <p className="mt-4 text-lg text-gray-600 max-w-2xl mx-auto">
                Explore our wide variety of handcrafted cookies, baked to perfection with the finest ingredients.
            </p>
        </div>
        
        {loading ? (
          <div className="py-20 flex items-center justify-center">
            <GlobalSpinner size="lg" label="Baking our cookie collection..." />
          </div>
        ) : error ? (
          <div className="max-w-lg mx-auto my-12 p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center">
            <p className="font-semibold text-rose-800 mb-1">Unable to load cookies right now</p>
            <p className="text-sm text-rose-600">{error}</p>
          </div>
        ) : (
        <HoverEffect
            items={cookies.map((cookie) => ({
            id: cookie.id,
            title: cookie.title,
            description: cookie.description,
            image: cookie.image,
            price: cookie.price,
            ingredients: cookie.ingredients,
            }))}
        />
        )}
      </div>
    </div>
  );
}
