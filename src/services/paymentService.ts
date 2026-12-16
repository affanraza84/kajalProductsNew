import crypto from "crypto";
import mongoose from "mongoose";
import Razorpay from "razorpay";
import dbConnect from "@/lib/dbConnect";
import Order from "@/models/Order";
import Payment from "@/models/Payment";
import Cart from "@/models/Cart";
import { AppError } from "@/utils/apiResponse";
import {
  resolveWebhookOrderUpdate,
  validatePaymentAmountAndCurrency,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/paymentRules";

function generatePaymentNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PAY-${datePart}-${randomPart}`;
}

function getRazorpayCredentials() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Payment configuration missing on server",
      500
    );
  }
  return { keyId, keySecret };
}

export async function createRazorpayPaymentOrder(params: {
  userId: string;
  orderId: string;
}) {
  if (!mongoose.Types.ObjectId.isValid(params.orderId)) {
    throw new AppError("BAD_REQUEST", "Invalid orderId", 400);
  }

  const { keyId, keySecret } = getRazorpayCredentials();
  await dbConnect();

  const order = await Order.findOne({
    _id: params.orderId,
    userId: params.userId,
  });

  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found", 404);
  }

  if (order.orderStatus === "CANCELLED") {
    throw new AppError(
      "CONFLICT",
      "Cannot initiate payment for a cancelled order",
      409
    );
  }

  if (order.paymentStatus === "PAID") {
    throw new AppError("CONFLICT", "Order is already paid", 409);
  }

  // Reuse an active PAYMENT_INITIATED record for safe interrupted-checkout retries
  const existingInitiated = await Payment.findOne({
    orderId: order._id,
    userId: params.userId,
    status: "PAYMENT_INITIATED",
    amountInPaise: order.totalInPaise,
  });

  if (existingInitiated) {
    return {
      paymentId: String(existingInitiated._id),
      paymentNumber: existingInitiated.paymentNumber,
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      razorpayOrderId: existingInitiated.razorpayOrderId,
      amountInPaise: existingInitiated.amountInPaise,
      amountInRupees: Math.round(existingInitiated.amountInPaise / 100),
      currency: existingInitiated.currency,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
      reused: true,
    };
  }

  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const rzpOrder = await razorpay.orders.create({
    amount: order.totalInPaise,
    currency: order.currency,
    receipt: order.orderNumber,
    notes: {
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      userId: params.userId,
      platform: order.platform,
    },
  });

  const payment = await Payment.create({
    paymentNumber: generatePaymentNumber(),
    userId: params.userId,
    orderId: order._id,
    razorpayOrderId: rzpOrder.id,
    amountInPaise: order.totalInPaise,
    currency: order.currency,
    status: "PAYMENT_INITIATED",
  });

  order.paymentStatus = "PAYMENT_INITIATED";
  order.razorpayOrderId = rzpOrder.id;
  await order.save();

  return {
    paymentId: String(payment._id),
    paymentNumber: payment.paymentNumber,
    orderId: String(order._id),
    orderNumber: order.orderNumber,
    razorpayOrderId: rzpOrder.id,
    amountInPaise: payment.amountInPaise,
    amountInRupees: Math.round(payment.amountInPaise / 100),
    currency: payment.currency,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || keyId,
    reused: false,
  };
}

export async function verifyAndCapturePayment(params: {
  userId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const { keySecret } = getRazorpayCredentials();

  const signatureValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: params.razorpayOrderId,
    razorpayPaymentId: params.razorpayPaymentId,
    razorpaySignature: params.razorpaySignature,
    keySecret,
  });

  if (!signatureValid) {
    throw new AppError("BAD_REQUEST", "Invalid payment signature", 400);
  }

  await dbConnect();

  const payment = await Payment.findOne({
    razorpayOrderId: params.razorpayOrderId,
    userId: params.userId,
  });

  if (!payment) {
    throw new AppError("NOT_FOUND", "Payment record not found", 404);
  }

  const order = await Order.findOne({
    _id: payment.orderId,
    userId: params.userId,
  });

  if (!order) {
    throw new AppError("NOT_FOUND", "Order not found", 404);
  }

  // Idempotent return if already verified for the same payment ID
  if (
    payment.status === "PAID" &&
    payment.razorpayPaymentId === params.razorpayPaymentId
  ) {
    return {
      alreadyVerified: true,
      payment: {
        id: String(payment._id),
        paymentNumber: payment.paymentNumber,
        status: payment.status,
        amountInPaise: payment.amountInPaise,
        currency: payment.currency,
        razorpayOrderId: payment.razorpayOrderId,
        razorpayPaymentId: payment.razorpayPaymentId,
      },
      order: {
        id: String(order._id),
        orderNumber: order.orderNumber,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
        totalInPaise: order.totalInPaise,
      },
    };
  }

  const amountCheck = validatePaymentAmountAndCurrency({
    expectedAmountInPaise: order.totalInPaise,
    expectedCurrency: order.currency,
    actualAmountInPaise: payment.amountInPaise,
    actualCurrency: payment.currency,
  });

  if (!amountCheck.valid) {
    throw new AppError("CONFLICT", amountCheck.reason, 409);
  }

  const updatedPayment = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      userId: params.userId,
      status: { $ne: "PAID" },
    },
    {
      $set: {
        status: "PAID",
        razorpayPaymentId: params.razorpayPaymentId,
        verification: {
          verifiedAt: new Date(),
          method: "signature",
          signatureValid: true,
        },
      },
    },
    { new: true }
  );

  if (!updatedPayment) {
    const [latestPayment, latestOrder] = await Promise.all([
      Payment.findOne({ _id: payment._id, userId: params.userId }),
      Order.findOne({ _id: payment.orderId, userId: params.userId }),
    ]);

    if (!latestPayment) {
      throw new AppError("NOT_FOUND", "Payment record not found", 404);
    }
    if (!latestOrder) {
      throw new AppError("NOT_FOUND", "Order not found", 404);
    }

    return {
      alreadyVerified: true,
      payment: {
        id: String(latestPayment._id),
        paymentNumber: latestPayment.paymentNumber,
        status: latestPayment.status,
        amountInPaise: latestPayment.amountInPaise,
        currency: latestPayment.currency,
        razorpayOrderId: latestPayment.razorpayOrderId,
        razorpayPaymentId: latestPayment.razorpayPaymentId ?? params.razorpayPaymentId,
      },
      order: {
        id: String(latestOrder._id),
        orderNumber: latestOrder.orderNumber,
        paymentStatus: latestOrder.paymentStatus,
        orderStatus: latestOrder.orderStatus,
        totalInPaise: latestOrder.totalInPaise,
      },
    };
  }

  order.paymentStatus = "PAID";
  order.razorpayPaymentId = params.razorpayPaymentId;
  order.razorpaySignature = params.razorpaySignature;
  if (order.orderStatus === "PENDING") {
    order.orderStatus = "PROCESSING";
  }
  await order.save();

  await Cart.findOneAndUpdate({ userId: params.userId }, { items: [] });

  return {
    alreadyVerified: false,
    payment: {
      id: String(updatedPayment._id),
      paymentNumber: updatedPayment.paymentNumber,
      status: updatedPayment.status,
      amountInPaise: updatedPayment.amountInPaise,
      currency: updatedPayment.currency,
      razorpayOrderId: updatedPayment.razorpayOrderId,
      razorpayPaymentId: updatedPayment.razorpayPaymentId,
    },
    order: {
      id: String(order._id),
      orderNumber: order.orderNumber,
      paymentStatus: order.paymentStatus,
      orderStatus: order.orderStatus,
      totalInPaise: order.totalInPaise,
    },
  };
}

/**
 * Legacy helper alias kept for compatibility.
 */
export async function markOrderPaid(params: {
  userId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const result = await verifyAndCapturePayment(params);
  return {
    ...result.order,
    razorpayOrderId: result.payment.razorpayOrderId,
    razorpayPaymentId: result.payment.razorpayPaymentId,
  };
}

export async function reconcileRazorpayWebhook(params: {
  rawBody: string;
  signature: string;
  eventId?: string | null;
}) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Webhook secret not configured",
      500
    );
  }

  const valid = verifyRazorpayWebhookSignature({
    rawBody: params.rawBody,
    signature: params.signature,
    webhookSecret,
  });

  if (!valid) {
    throw new AppError("BAD_REQUEST", "Invalid webhook signature", 400);
  }

  const event = JSON.parse(params.rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          error_description?: string;
        };
      };
      refund?: {
        entity?: {
          id?: string;
          payment_id?: string;
        };
      };
    };
  };

  const entity = event.payload?.payment?.entity;
  const refundEntity = event.payload?.refund?.entity;
  const razorpayOrderId = entity?.order_id;
  const razorpayPaymentId = entity?.id ?? refundEntity?.payment_id;

  if (!razorpayOrderId && !razorpayPaymentId) {
    return { received: true, processed: false };
  }

  await dbConnect();

  const payment = razorpayOrderId
    ? await Payment.findOne({ razorpayOrderId })
    : await Payment.findOne({ razorpayPaymentId });
  if (!payment) {
    return { received: true, processed: false };
  }

  if (params.eventId && payment.webhookEventIds.includes(params.eventId)) {
    return { received: true, duplicate: true };
  }

  if (params.eventId) {
    payment.webhookEventIds.push(params.eventId);
  }

  if (event.event === "payment.captured") {
    if (
      typeof entity?.amount === "number" &&
      typeof entity?.currency === "string"
    ) {
      const check = validatePaymentAmountAndCurrency({
        expectedAmountInPaise: payment.amountInPaise,
        expectedCurrency: payment.currency,
        actualAmountInPaise: entity.amount,
        actualCurrency: entity.currency,
      });
      if (!check.valid) {
        throw new AppError("CONFLICT", check.reason, 409);
      }
    }

    if (payment.status !== "PAID") {
      payment.status = "PAID";
      payment.razorpayPaymentId = razorpayPaymentId;
      payment.verification = {
        verifiedAt: new Date(),
        method: "webhook",
        signatureValid: true,
      };
    }
    await payment.save();

    const order = await Order.findById(payment.orderId);
    if (order) {
      const resolved = resolveWebhookOrderUpdate({
        currentOrderStatus: order.orderStatus,
        currentPaymentStatus: order.paymentStatus,
        eventType: "payment.captured",
      });
      if (resolved.changed || !order.razorpayPaymentId) {
        order.paymentStatus = resolved.nextPaymentStatus;
        order.orderStatus = resolved.nextOrderStatus;
        if (razorpayPaymentId) {
          order.razorpayPaymentId = razorpayPaymentId;
        }
        await order.save();
      }
    }
  } else if (event.event === "payment.failed") {
    if (payment.status !== "PAID") {
      payment.status = "FAILED";
      payment.razorpayPaymentId = razorpayPaymentId;
      payment.failureReason = entity?.error_description || "Payment failed";
      await payment.save();

      await Order.findOneAndUpdate(
        { _id: payment.orderId, paymentStatus: { $ne: "PAID" } },
        { paymentStatus: "FAILED", razorpayPaymentId }
      );
    } else {
      await payment.save();
    }
  } else if (event.event === "refund.created") {
    payment.status = "REFUND_PENDING";
    await payment.save();
    await Order.findByIdAndUpdate(payment.orderId, {
      paymentStatus: "REFUND_PENDING",
    });
  } else if (event.event === "refund.processed") {
    payment.status = "REFUNDED";
    await payment.save();
    await Order.findByIdAndUpdate(payment.orderId, {
      paymentStatus: "REFUNDED",
    });
  } else {
    await payment.save();
  }

  return { received: true, processed: true };
}
