import dbConnect from "@/lib/dbConnect";
import Product from "@/models/Product";
import Order from "@/models/Order";
import Contact from "@/models/Contact";
import { ensureProductsSeeded } from "@/services/productService";

export async function getAdminOverviewMetrics() {
  await dbConnect();
  await ensureProductsSeeded();

  const [productCount, orderCount, contactCount, paidOrders] = await Promise.all([
    Product.countDocuments(),
    Order.countDocuments(),
    Contact.countDocuments(),
    Order.find({ paymentStatus: "PAID" }).select("totalInPaise").lean(),
  ]);

  const paidRevenueInPaise = paidOrders.reduce(
    (sum, order) => sum + (order.totalInPaise || 0),
    0
  );

  return {
    productCount,
    orderCount,
    contactCount,
    paidRevenue: Math.round(paidRevenueInPaise / 100),
  };
}
