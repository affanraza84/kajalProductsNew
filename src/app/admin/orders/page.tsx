"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

interface AdminOrder {
  id: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  totalAmount: number;
  status: string;
  platform: string;
  razorpayOrderId: string;
  createdAt: string;
  items: Array<{ title: string; quantity: number; unitPrice: number }>;
}

const ORDER_STATUSES = [
  "pending",
  "paid",
  "preparing",
  "delivered",
  "failed",
  "cancelled",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchOrders = async () => {
    try {
      const res = await fetch("/api/admin/orders");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load orders");
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const updateStatus = async (orderId: string, status: string) => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      toast.success("Order status updated");
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o))
      );
    } catch {
      toast.error("Failed to update order status");
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
      {loading ? (
        <p className="p-6 text-sm text-gray-500">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="p-6 text-sm text-gray-500">No orders placed yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600 border-b border-gray-100">
            <tr>
              <th className="py-3 px-4">Order</th>
              <th className="py-3 px-4">Customer</th>
              <th className="py-3 px-4">Items</th>
              <th className="py-3 px-4">Total</th>
              <th className="py-3 px-4">Platform</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {orders.map((order) => (
              <tr key={order.id}>
                <td className="py-3 px-4">
                  <div className="font-mono text-xs text-gray-700">
                    {order.razorpayOrderId}
                  </div>
                  <div className="text-xs text-gray-400">
                    {new Date(order.createdAt).toLocaleString()}
                  </div>
                </td>
                <td className="py-3 px-4">
                  <div className="font-medium text-gray-900">
                    {order.customerName || order.userId}
                  </div>
                  {order.customerEmail && (
                    <div className="text-xs text-gray-500">
                      {order.customerEmail}
                    </div>
                  )}
                </td>
                <td className="py-3 px-4 text-gray-700">
                  {order.items
                    .map((i) => `${i.title} ×${i.quantity}`)
                    .join(", ")}
                </td>
                <td className="py-3 px-4 font-semibold text-gray-900">
                  ₹{order.totalAmount}
                </td>
                <td className="py-3 px-4 capitalize text-gray-600">
                  {order.platform}
                </td>
                <td className="py-3 px-4">
                  <select
                    value={order.status}
                    onChange={(e) => updateStatus(order.id, e.target.value)}
                    className="px-2.5 py-1 border border-gray-200 rounded-lg text-xs font-medium bg-white"
                  >
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
