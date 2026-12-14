"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GlobalSpinner } from "../../components/ui/GlobalSpinner";

interface AdminOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerName?: string;
  customerEmail?: string;
  totalAmountInRupees: number;
  orderStatus: string;
  paymentStatus: string;
  platform: string;
  razorpayOrderId?: string;
  createdAt: string;
  items: Array<{ name: string; quantity: number; unitPriceInPaise: number }>;
}

const ORDER_STATUSES = [
  "PENDING",
  "PROCESSING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");

  const fetchOrders = async (status = "") => {
    setLoading(true);
    try {
      const url = status
        ? `/api/admin/orders?status=${encodeURIComponent(status)}`
        : "/api/admin/orders";
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || data.error || "Failed to load orders");
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders(statusFilter);
  }, [statusFilter]);

  const updateStatus = async (orderId: string, orderStatus: string) => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || data.error || "Failed to update status");
      toast.success("Order status updated");
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, orderStatus } : o))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update order status");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white"
        >
          <option value="">All Order Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
      {loading ? (
        <div className="py-12 flex items-center justify-center">
          <GlobalSpinner size="md" label="Loading orders..." />
        </div>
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
              <th className="py-3 px-4">Payment</th>
              <th className="py-3 px-4">Order Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {orders.map((order) => (
              <tr key={order.id}>
                <td className="py-3 px-4">
                  <div className="font-mono text-xs font-semibold text-gray-800">
                    {order.orderNumber}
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
                    .map((i) => `${i.name} ×${i.quantity}`)
                    .join(", ")}
                </td>
                <td className="py-3 px-4 font-semibold text-gray-900">
                  ₹{order.totalAmountInRupees}
                </td>
                <td className="py-3 px-4 text-xs font-medium text-gray-600">
                  {order.paymentStatus}
                </td>
                <td className="py-3 px-4">
                  <select
                    value={order.orderStatus}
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
    </div>
  );
}
