import { type NextRequest, NextResponse } from "next/server";
import {
  createMiddlewareReadClient,
  updateSession,
} from "@/app/utils/supabase/middleware";
import { REQUEST_PATHNAME_HEADER } from "@/lib/events/navigation";
import {
  getMissingRouteTarget,
  isDocumentRequest,
  isMissingRoute,
  NOT_FOUND_REWRITE_PATH,
} from "@/lib/routing/missing-route";

export async function middleware(request: NextRequest) {
  const hostname = request.headers.get('host') || '';
  const pathname = request.nextUrl.pathname;

  // Handle PostHog proxy
  if (pathname.startsWith("/relay-V6f6")) {
    return handlePosthog(request);
  }

  // Redirect /admin on main domain to home (admin only accessible via subdomain)
  // if (pathname.startsWith('/admin') && !hostname.startsWith('admin.')) {
  //   const url = request.nextUrl.clone();
  //   url.pathname = '/';
  //   return NextResponse.redirect(url);
  // }

  request.headers.set(REQUEST_PATHNAME_HEADER, pathname);

  // Update user's auth session
  const sessionResponse = await updateSession(request);

  // Unknown events / public projects / certificates must answer 404, and the
  // status can only be set before rendering starts (see lib/routing/missing-route.ts).
  const target = isDocumentRequest(request.method, request.headers)
    ? getMissingRouteTarget(pathname)
    : null;
  if (target && (await isMissingRoute(createMiddlewareReadClient(request), target))) {
    const url = request.nextUrl.clone();
    url.pathname = NOT_FOUND_REWRITE_PATH;
    url.search = "";
    const notFoundResponse = NextResponse.rewrite(url);
    // Keep the refreshed (or pruned) auth cookies from updateSession.
    sessionResponse.cookies.getAll().forEach((cookie) => notFoundResponse.cookies.set(cookie));
    return notFoundResponse;
  }

  return sessionResponse;
}

function handlePosthog(request: NextRequest) {
  const url = request.nextUrl.clone();
  const hostname = url.pathname.startsWith("/relay-V6f6/static/")
    ? "us-assets.i.posthog.com"
    : "us.i.posthog.com";
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set("host", hostname);

  url.protocol = "https";
  url.hostname = hostname;
  url.port = "443";
  url.pathname = url.pathname.replace(/^\/relay-V6f6/, "");

  return NextResponse.rewrite(url, {
    headers: requestHeaders,
  });
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
