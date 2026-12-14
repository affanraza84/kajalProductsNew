import { auth, clerkClient, verifyToken } from "@clerk/nextjs/server";
import { headers } from "next/headers";
import { apiError, AppError } from "@/utils/apiResponse";

export interface AuthenticatedContext {
  userId: string;
  authSource: "bearer" | "session";
  orgId?: string;
  orgRole?: string;
  sessionClaims?: Record<string, unknown>;
}

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") {
    return null;
  }
  return parts[1] || null;
}

/**
 * Explicitly verifies a Clerk session JWT (e.g. from mobile `Authorization: Bearer <token>`).
 * Validates cryptographic signature, expiry, not-before, and issuer/audience if configured.
 */
export async function verifyClerkToken(token: string): Promise<AuthenticatedContext> {
  if (!token || token.trim().length === 0) {
    throw new AppError("UNAUTHORIZED", "Missing authentication token", 401);
  }

  const secretKey = process.env.CLERK_SECRET_KEY;
  const jwtKey = process.env.CLERK_JWT_KEY;

  if (!secretKey && !jwtKey) {
    throw new AppError(
      "SERVICE_UNAVAILABLE",
      "Authentication configuration missing on server",
      500
    );
  }

  const authorizedParties = (process.env.CLERK_AUTHORIZED_PARTIES || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  const audience = process.env.CLERK_JWT_AUDIENCE || undefined;

  try {
    const payload = await verifyToken(token, {
      secretKey,
      jwtKey,
      audience,
      authorizedParties:
        authorizedParties.length > 0 ? authorizedParties : undefined,
    });

    if (!payload || typeof payload.sub !== "string" || !payload.sub) {
      throw new AppError("UNAUTHORIZED", "Invalid authentication token", 401);
    }

    return {
      userId: payload.sub,
      authSource: "bearer",
      orgId: typeof payload.org_id === "string" ? payload.org_id : undefined,
      orgRole: typeof payload.org_role === "string" ? payload.org_role : undefined,
      sessionClaims: payload as unknown as Record<string, unknown>,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError("UNAUTHORIZED", "Invalid or expired authentication token", 401);
  }
}

/**
 * Resolves the authenticated Clerk user from:
 * 1. Explicit `Authorization: Bearer <jwt>` header (Expo / React Native Android)
 * 2. Clerk Next.js session cookie (`auth()`)
 */
export async function getAuthenticatedUser(
  request?: Request
): Promise<AuthenticatedContext | null> {
  const authHeader = request
    ? request.headers.get("authorization")
    : (await headers()).get("authorization");

  if (authHeader !== null) {
    const bearerToken = extractBearerToken(authHeader);
    if (!bearerToken) {
      throw new AppError(
        "UNAUTHORIZED",
        "Malformed Authorization header. Expected 'Bearer <token>'",
        401
      );
    }
    return verifyClerkToken(bearerToken);
  }

  const authResult = await auth();
  if (!authResult.userId) {
    return null;
  }

  return {
    userId: authResult.userId,
    authSource: "session",
    orgId: authResult.orgId ?? undefined,
    orgRole: authResult.orgRole ?? undefined,
    sessionClaims: authResult.sessionClaims as Record<string, unknown> | undefined,
  };
}

/**
 * Enforces an authenticated Clerk user (HTTP 401 if unauthenticated).
 */
export async function requireUser(request?: Request): Promise<AuthenticatedContext> {
  const user = await getAuthenticatedUser(request);
  if (!user) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  return user;
}

/**
 * Checks whether a user (or current request) holds administrator privileges via:
 * 1. Clerk Organization admin role (`orgRole === "org:admin"`)
 * 2. Clerk user `publicMetadata.role === "admin"` (never client-provided claims)
 * 3. `ADMIN_USER_IDS` environment variable
 */
export async function isUserAdmin(
  userId?: string | null,
  context?: AuthenticatedContext
): Promise<boolean> {
  let resolvedContext = context;
  let resolvedUserId = userId ?? context?.userId;

  if (!resolvedUserId) {
    const authResult = await auth();
    resolvedUserId = authResult.userId ?? undefined;
    if (resolvedUserId) {
      resolvedContext = {
        userId: resolvedUserId,
        authSource: "session",
        orgId: authResult.orgId ?? undefined,
        orgRole: authResult.orgRole ?? undefined,
        sessionClaims: authResult.sessionClaims as Record<string, unknown> | undefined,
      };
    }
  }

  if (!resolvedUserId) {
    return false;
  }

  const adminIds = (process.env.ADMIN_USER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (adminIds.includes(resolvedUserId)) {
    return true;
  }

  if (resolvedContext?.orgRole === "org:admin") {
    return true;
  }

  const claimsMetadata = (
    resolvedContext?.sessionClaims?.metadata as { role?: string } | undefined
  )?.role;
  if (claimsMetadata === "admin") {
    return true;
  }

  try {
    const client = await clerkClient();
    const user = await client.users.getUser(resolvedUserId);
    return (user.publicMetadata as { role?: string } | undefined)?.role === "admin";
  } catch {
    return false;
  }
}

/**
 * Enforces an authenticated administrator (HTTP 401 if unauthenticated, HTTP 403 if not admin).
 */
export async function requireAdmin(request?: Request): Promise<AuthenticatedContext> {
  const user = await requireUser(request);
  const admin = await isUserAdmin(user.userId, user);
  if (!admin) {
    throw new AppError("FORBIDDEN", "Admin access required", 403);
  }
  return user;
}

export function unauthorizedResponse(message = "Authentication required") {
  return apiError("UNAUTHORIZED", message, 401);
}

export function forbiddenResponse(message = "Admin access required") {
  return apiError("FORBIDDEN", message, 403);
}
