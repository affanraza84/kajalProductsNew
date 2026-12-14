import crypto from "crypto";
import dbConnect from "@/lib/dbConnect";
import Order from "@/models/Order";
import Cart from "@/models/Cart";
import { AppError } from "@/utils/apiResponse";

export function verifyRazorpaySignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Payment configuration missing on server",
      500
    );
  }

  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest("hex");

  const sigBuf = Buffer.from(params.razorpaySignature);
  const expectedBuf = Buffer.from(expectedSignature);

  return (
    sigBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(sigBuf, expectedBuf)
  );
}

export async function markOrderPaid(params: {
  userId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const isValid = verifyRazorpaySignature({
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
  });

  if (!isValid) {
    throw new AppError("BAD_REQUEST", "Invalid payment signature", 400);
  }

  await dbConnect();

  const order = await Order.findOneAndUpdate(
    { razorpayOrderId: params.razorpayOrderId, userId: params.userId },
    {
      paymentStatus: "PAID",
      orderStatus: "PROCESSING",
      razorpayPaymentId: params.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature,
    },
    { new: true }
  );

  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found", 404);
  }

  await Cart.findOneAndUpdate({ userId: params.userId }, { items: [] });

  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    paymentStatus: order.paymentStatus,
    orderStatus: order.orderStatus,
    totalInPaise: order.totalInPaise,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
  };
}
