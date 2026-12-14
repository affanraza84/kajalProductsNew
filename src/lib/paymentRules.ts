import crypto from "crypto";

export function computeRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac("sha256", keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): boolean {
  if (
    !params.razorpayOrderId ||
    !params.razorpayPaymentId ||
    !params.razorpaySignature ||
    !params.keySecret
  ) {
    return false;
  }

  const expected = computeRazorpayPaymentSignature(
    params.razorpayOrderId,
    params.razorpayPaymentId,
    params.keySecret
  );

  const actualBuf = Buffer.from(params.razorpaySignature);
  const expectedBuf = Buffer.from(expected);

  return (
    actualBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(actualBuf, expectedBuf)
  );
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  if (!params.rawBody || !params.signature || !params.webhookSecret) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", params.webhookSecret)
    .update(params.rawBody)
    .digest("hex");

  const actualBuf = Buffer.from(params.signature);
  const expectedBuf = Buffer.from(expected);

  return (
    actualBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(actualBuf, expectedBuf)
  );
}

export function validatePaymentAmountAndCurrency(params: {
  expectedAmountInPaise: number;
  expectedCurrency: string;
  actualAmountInPaise: number;
  actualCurrency: string;
}): { valid: true } | { valid: false; reason: string } {
  if (params.actualAmountInPaise !== params.expectedAmountInPaise) {
    return {
      valid: false,
      reason: `Amount mismatch: expected ${params.expectedAmountInPaise} paise, got ${params.actualAmountInPaise}`,
    };
  }

  if (
    params.actualCurrency.toUpperCase() !==
    params.expectedCurrency.toUpperCase()
  ) {
    return {
      valid: false,
      reason: `Currency mismatch: expected ${params.expectedCurrency}, got ${params.actualCurrency}`,
    };
  }

  return { valid: true };
}
