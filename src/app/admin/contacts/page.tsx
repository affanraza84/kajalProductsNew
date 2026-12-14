"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { GlobalSpinner } from "../../components/ui/GlobalSpinner";

interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export default function AdminContactsPage() {
  const [contacts, setContacts] = useState<ContactInquiry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/contacts")
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) throw new Error(data.error || "Failed to load inquiries");
        setContacts(data.contacts || []);
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : "Failed to load inquiries");
      })
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/admin/contacts?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      setContacts((prev) => prev.filter((c) => c.id !== id));
      toast.success("Inquiry deleted");
    } catch {
      toast.error("Failed to delete inquiry");
    }
  };

  if (loading) {
    return (
      <div className="bg-white py-12 px-6 rounded-2xl border border-gray-100 flex items-center justify-center">
        <GlobalSpinner size="md" label="Loading inquiries..." />
      </div>
    );
  }

  if (contacts.length === 0) {
    return (
      <div className="bg-white p-6 rounded-2xl border border-gray-100 text-sm text-gray-500">
        No contact inquiries found.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {contacts.map((contact) => (
        <div
          key={contact.id}
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-gray-900">{contact.name}</span>
              <span className="text-xs text-gray-500">{contact.email}</span>
            </div>
            <p className="text-sm font-medium text-pink-600">{contact.subject}</p>
            <p className="text-sm text-gray-700 whitespace-pre-line">
              {contact.message}
            </p>
            <p className="text-xs text-gray-400">
              {new Date(contact.createdAt).toLocaleString()}
            </p>
          </div>
          <button
            onClick={() => handleDelete(contact.id)}
            className="text-xs font-medium text-red-600 hover:underline self-start"
          >
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}
