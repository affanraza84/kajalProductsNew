import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isAdminPageRoute = createRouteMatcher(["/admin(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  // Only protect browser admin pages with Clerk redirect;
  // API routes enforce JSON 401/403 via requireUser()/requireAdmin() without HTML redirects.
  if (isAdminPageRoute(req)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
