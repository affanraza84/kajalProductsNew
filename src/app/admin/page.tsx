import Link from "next/link";
import dbConnect from "@/lib/dbConnect";
import Product from "@/models/Product";
import Order from "@/models/Order";
import Contact from "@/models/Contact";
import { ensureProductsSeeded } from "@/lib/productService";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  let productCount = 0;
  let orderCount = 0;
  let paidRevenue = 0;
  let contactCount = 0;
  let dbError: string | null = null;

  try {
    if (!process.env.MONGODB_URI) {
      dbError = "MONGODB_URI is not configured.";
    } else {
      await dbConnect();
      await ensureProductsSeeded();
      const [pCount, oCount, cCount, paidOrders] = await Promise.all([
        Product.countDocuments(),
        Order.countDocuments(),
        Contact.countDocuments(),
        Order.find({ paymentStatus: "PAID" })
          .select("totalInPaise")
          .lean(),
      ]);
      productCount = pCount;
      orderCount = oCount;
      contactCount = cCount;
      paidRevenue = Math.round(
        paidOrders.reduce((sum, o) => sum + (o.totalInPaise || 0), 0) / 100
      );
    }
  } catch (err) {
    dbError = err instanceof Error ? err.message : "Failed to load metrics";
  }

  return (
    <div className="space-y-8">
      {dbError && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm">
          {dbError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Link
          href="/admin/products"
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
        >
          <p className="text-sm text-gray-500 font-medium">Products</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{productCount}</p>
          <p className="text-xs text-pink-600 mt-2 font-medium">Manage catalogue →</p>
        </Link>

        <Link
          href="/admin/orders"
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
        >
          <p className="text-sm text-gray-500 font-medium">Total Orders</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{orderCount}</p>
          <p className="text-xs text-pink-600 mt-2 font-medium">View orders →</p>
        </Link>

        <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
          <p className="text-sm text-gray-500 font-medium">Verified Revenue</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            ₹{paidRevenue.toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-gray-400 mt-2">Paid, preparing &amp; delivered</p>
        </div>

        <Link
          href="/admin/contacts"
          className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow"
        >
          <p className="text-sm text-gray-500 font-medium">Contact Inquiries</p>
          <p className="text-3xl font-bold text-gray-900 mt-2">{contactCount}</p>
          <p className="text-xs text-pink-600 mt-2 font-medium">Read messages →</p>
        </Link>
      </div>
    </div>
  );
}
