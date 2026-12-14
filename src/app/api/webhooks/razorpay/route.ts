import { NextRequest } from "next/server";
import { POST as v1WebhookPost } from "@/app/api/v1/webhooks/razorpay/route";

export async function POST(request: NextRequest) {
  return v1WebhookPost(request);
}
