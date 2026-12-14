"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GlobalSpinner } from "../../components/ui/GlobalSpinner";

interface AdminProduct {
  id: string;
  legacyId?: number;
  name: string;
  description: string;
  priceInRupees: number;
  category: "cake" | "cookie";
  ingredients: string[];
  isFeatured: boolean;
  isAvailable: boolean;
  images: string[];
  stock: number;
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    title: "",
    description: "",
    price: "",
    category: "cake" as "cake" | "cookie",
    ingredients: "",
    image: "/images/products/cake95.jpg",
    stock: "50",
    isFeatured: false,
  });

  const fetchProducts = async () => {
    try {
      const res = await fetch("/api/admin/products");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load products");
      setProducts(data.products || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          price: Number(form.price),
          stock: Number(form.stock),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      toast.success("Product created");
      setForm({
        title: "",
        description: "",
        price: "",
        category: "cake",
        ingredients: "",
        image: "/images/products/cake95.jpg",
        stock: "50",
        isFeatured: false,
      });
      fetchProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Create failed");
    }
  };

  const toggleAvailability = async (product: AdminProduct) => {
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isAvailable: !product.isAvailable }),
      });
      if (!res.ok) throw new Error("Update failed");
      toast.success(`Updated ${product.name}`);
      fetchProducts();
    } catch {
      toast.error("Failed to update availability");
    }
  };

  const deleteProduct = async (product: AdminProduct) => {
    try {
      const res = await fetch(`/api/admin/products/${product.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success(`Deleted ${product.name}`);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
    } catch {
      toast.error("Failed to delete product");
    }
  };

  return (
    <div className="space-y-8">
      <form
        onSubmit={handleCreate}
        className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-bold text-gray-900">Add New Product</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            required
            placeholder="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
          <input
            required
            type="number"
            min={1}
            placeholder="Price (INR)"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
          <select
            value={form.category}
            onChange={(e) =>
              setForm({ ...form, category: e.target.value as "cake" | "cookie" })
            }
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          >
            <option value="cake">Cake</option>
            <option value="cookie">Cookie</option>
          </select>
          <input
            required
            placeholder="Image path or URL"
            value={form.image}
            onChange={(e) => setForm({ ...form, image: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            required
            placeholder="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
          <input
            placeholder="Ingredients (comma-separated)"
            value={form.ingredients}
            onChange={(e) => setForm({ ...form, ingredients: e.target.value })}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm"
          />
        </div>
        <button
          type="submit"
          className="px-5 py-2.5 bg-pink-600 text-white rounded-xl text-sm font-semibold hover:bg-pink-700 transition-colors"
        >
          Create Product
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="py-12 flex items-center justify-center">
            <GlobalSpinner size="md" label="Loading products..." />
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
              <tr>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((product) => (
                <tr key={product.id}>
                  <td className="py-3 px-4 font-medium text-gray-900">
                    {product.name}
                  </td>
                  <td className="py-3 px-4 capitalize text-gray-600">
                    {product.category}
                  </td>
                  <td className="py-3 px-4 text-gray-900">₹{product.priceInRupees}</td>
                  <td className="py-3 px-4 text-gray-600">{product.stock}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        product.isAvailable
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {product.isAvailable ? "Available" : "Hidden"}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      onClick={() => toggleAvailability(product)}
                      className="text-xs font-medium text-pink-600 hover:underline"
                    >
                      {product.isAvailable ? "Hide" : "Show"}
                    </button>
                    <button
                      onClick={() => deleteProduct(product)}
                      className="text-xs font-medium text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
