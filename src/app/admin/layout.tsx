import Link from "next/link";
import { isUserAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await isUserAdmin();

  if (!admin) {
    return (
      <div className="min-h-screen pt-32 pb-16 px-4 bg-gray-50 flex flex-col items-center justify-center text-center">
        <div className="max-w-md bg-white p-8 rounded-3xl shadow-sm border border-gray-100">
          <h1 className="text-2xl font-serif font-bold text-gray-900 mb-3">
            Admin Access Required
          </h1>
          <p className="text-gray-600 mb-6">
            Your account does not have administrator privileges. Set{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm">
              publicMetadata.role = &quot;admin&quot;
            </code>{" "}
            in Clerk or add your user ID to{" "}
            <code className="bg-gray-100 px-1.5 py-0.5 rounded text-sm">
              ADMIN_USER_IDS
            </code>
            .
          </p>
          <Link
            href="/"
            className="inline-block px-6 py-3 bg-pink-600 text-white rounded-full font-semibold hover:bg-pink-700 transition-colors"
          >
            Back to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pt-28 pb-16 px-4 sm:px-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8 pb-4 border-b border-gray-200">
          <div>
            <h1 className="text-3xl font-serif font-bold text-gray-900">
              Kajal Bakery Admin
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Manage shared catalogue, orders, and customer inquiries
            </p>
          </div>
          <nav className="flex flex-wrap gap-2">
            <Link
              href="/admin"
              className="px-4 py-2 rounded-full text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:border-pink-400 hover:text-pink-600 transition-colors"
            >
              Overview
            </Link>
            <Link
              href="/admin/products"
              className="px-4 py-2 rounded-full text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:border-pink-400 hover:text-pink-600 transition-colors"
            >
              Products
            </Link>
            <Link
              href="/admin/orders"
              className="px-4 py-2 rounded-full text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:border-pink-400 hover:text-pink-600 transition-colors"
            >
              Orders
            </Link>
            <Link
              href="/admin/custom-orders"
              className="px-4 py-2 rounded-full text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:border-pink-400 hover:text-pink-600 transition-colors"
            >
              Custom Orders
            </Link>
            <Link
              href="/admin/contacts"
              className="px-4 py-2 rounded-full text-sm font-medium bg-white border border-gray-200 text-gray-700 hover:border-pink-400 hover:text-pink-600 transition-colors"
            >
              Inquiries
            </Link>
          </nav>
        </div>
        {children}
      </div>
    </div>
  );
}
