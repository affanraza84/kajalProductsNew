import { AppError } from "@/utils/apiResponse";
import { checkRateLimit } from "@/lib/rateLimitRules";

export { checkRateLimit };

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

async function checkUpstashRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL;
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!restUrl || !restToken) {
    return null;
  }

  try {
    const windowKey = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
    const res = await fetch(`${restUrl.replace(/\/+$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", windowKey],
        ["PEXPIRE", windowKey, windowMs, "NX"],
      ]),
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 0);
    if (count > limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  } catch {
    // Fall back to in-memory limiter if Upstash is temporarily unreachable
    return null;
  }
}

export async function enforceRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
  identifier?: string
) {
  const key = `${scope}:${identifier || getClientIp(request)}`;

  const distributed = await checkUpstashRateLimit(key, limit, windowMs);
  if (distributed) {
    if (!distributed.allowed) {
      throw new AppError(
        "RATE_LIMITED",
        `Too many requests. Please retry after ${distributed.retryAfterSeconds}s.`,
        429
      );
    }
    return;
  }

  const local = checkRateLimit(key, limit, windowMs);
  if (!local.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      `Too many requests. Please retry after ${local.retryAfterSeconds}s.`,
      429
    );
  }
}
