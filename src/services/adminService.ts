import dbConnect from "@/lib/dbConnect";
import Product from "@/models/Product";
import Order from "@/models/Order";
import Contact from "@/models/Contact";
import { ensureProductsSeeded } from "@/lib/productService";

export async function getAdminOverviewMetrics() {
  await dbConnect();
  await ensureProductsSeeded();

  const [productCount, orderCount, contactCount, paidOrders] = await Promise.all([
    Product.countDocuments(),
    Order.countDocuments(),
    Contact.countDocuments(),
    Order.find({ status: { $in: ["paid", "preparing", "delivered"] } })
      .select("totalAmount")
      .lean(),
  ]);

  const paidRevenue = paidOrders.reduce(
    (sum, order) => sum + (order.totalAmount || 0),
    0
  );

  return {
    productCount,
    orderCount,
    contactCount,
    paidRevenue,
  };
}
