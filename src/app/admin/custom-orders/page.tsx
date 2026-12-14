"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GlobalSpinner } from "../../components/ui/GlobalSpinner";

interface AdminCustomOrder {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  cakeType: string;
  occasion: string;
  requestedSize: string;
  flavor: string;
  designDescription?: string;
  messageOnCake?: string;
  deliveryDate: string;
  adminNotes?: string;
  status: string;
  createdAt: string;
}

const CUSTOM_STATUSES = [
  "SUBMITTED",
  "REVIEWED",
  "QUOTED",
  "CONFIRMED",
  "CANCELLED",
];

export default function AdminCustomOrdersPage() {
  const [orders, setOrders] = useState<AdminCustomOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/admin/custom-orders")
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) throw new Error(data.error?.message || "Failed to load custom orders");
        const list: AdminCustomOrder[] = data.customOrders || [];
        setOrders(list);
        const drafts: Record<string, string> = {};
        for (const item of list) {
          drafts[item.id] = item.adminNotes || "";
        }
        setNotesDraft(drafts);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Failed to load custom orders");
      })
      .finally(() => setLoading(false));
  }, []);

  const updateCustomOrder = async (
    id: string,
    payload: { status?: string; adminNotes?: string }
  ) => {
    try {
      const res = await fetch(`/api/admin/custom-orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Update failed");
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? { ...o, ...data.customOrder } : o))
      );
      toast.success("Custom order updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  if (loading) {
    return (
      <div className="bg-white py-12 px-6 rounded-2xl border border-gray-100 flex items-center justify-center">
        <GlobalSpinner size="md" label="Loading custom cake orders..." />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-gray-100 text-sm text-gray-500">
        No custom cake requests submitted yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <div
          key={order.id}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-bold text-gray-900">
                {order.occasion} — {order.cakeType} ({order.requestedSize})
              </h3>
              <p className="text-xs text-gray-500">
                {order.customerName} • {order.customerPhone}
                {order.customerEmail ? ` • ${order.customerEmail}` : ""} • Delivery:{" "}
                {order.deliveryDate}
              </p>
            </div>
            <select
              value={order.status}
              onChange={(e) =>
                updateCustomOrder(order.id, { status: e.target.value })
              }
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white"
            >
              {CUSTOM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="text-sm text-gray-700 space-y-1">
            <p>
              <span className="font-medium">Flavour:</span> {order.flavor}
            </p>
            {order.messageOnCake && (
              <p>
                <span className="font-medium">Message on cake:</span>{" "}
                {order.messageOnCake}
              </p>
            )}
            {order.designDescription && (
              <p>
                <span className="font-medium">Design notes:</span>{" "}
                {order.designDescription}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={notesDraft[order.id] ?? ""}
              onChange={(e) =>
                setNotesDraft({ ...notesDraft, [order.id]: e.target.value })
              }
              placeholder="Internal admin notes..."
              className="flex-1 px-3 py-2 border border-gray-200 rounded-xl text-sm"
            />
            <button
              onClick={() =>
                updateCustomOrder(order.id, {
                  adminNotes: notesDraft[order.id] ?? "",
                })
              }
              className="px-4 py-2 bg-pink-600 text-white rounded-xl text-xs font-semibold hover:bg-pink-700 transition-colors"
            >
              Save Notes
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
