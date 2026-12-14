import { auth, clerkClient } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export interface AuthenticatedContext {
  userId: string;
}

/**
 * Resolves the authenticated Clerk user from either a web session cookie
 * or a mobile `Authorization: Bearer <jwt>` header.
 */
export async function getAuthenticatedUser(): Promise<AuthenticatedContext | null> {
  const { userId } = await auth();
  if (!userId) {
    return null;
  }
  return { userId };
}

/**
 * Checks whether the given Clerk user has admin privileges via either:
 * 1. `sessionClaims.metadata.role === "admin"` / `publicMetadata.role === "admin"`
 * 2. `ADMIN_USER_IDS` environment variable (comma-separated Clerk user IDs)
 */
export async function isUserAdmin(userId?: string | null): Promise<boolean> {
  const authResult = await auth();
  const resolvedUserId = userId ?? authResult.userId;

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

  const claimsMetadata = (authResult.sessionClaims?.metadata as { role?: string } | undefined)
    ?.role;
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

export function unauthorizedResponse(message = "Authentication required") {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbiddenResponse(message = "Admin access required") {
  return NextResponse.json({ error: message }, { status: 403 });
}
