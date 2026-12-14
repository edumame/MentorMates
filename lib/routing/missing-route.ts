import type { SupabaseClient } from "@supabase/supabase-js";
import { isInviteAcceptancePath } from "@/lib/events/navigation";
import { lookupByEventRouteParam } from "@/lib/events/resolve-event-route";
import { getProjectRouteAccess } from "@/lib/projects/route-access";

/**
 * Real 404s for detail URLs whose record does not exist (audit M16).
 *
 * Why this runs in middleware instead of relying on notFound(): the root
 * layout wraps every route in <Suspense> (and app/events/loading.tsx adds
 * another), so the response has already started streaming with a 200 by the
 * time an async layout/page can call notFound(). The status can only be
 * decided before rendering starts, which is here. The layouts/pages keep
 * their own not-found handling for client-side navigations.
 *
 * Keep these checks to one cheap, RLS-bound existence lookup per request.
 */
export type MissingRouteTarget =
  | { kind: "event"; param: string }
  | { kind: "publicProject"; id: string }
  | { kind: "certificate"; id: string };

/**
 * No route matches this path, so a middleware rewrite to it makes Next.js
 * render app/not-found.tsx with a real 404 status while the address bar keeps
 * the URL the visitor asked for. Never add a page at this path.
 */
export const NOT_FOUND_REWRITE_PATH = "/_missing/not-found";

/** /events/<segment> children that are real pages, not event ids/slugs. */
const STATIC_EVENT_SEGMENTS = new Set(["new", "submit"]);

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    // Malformed escapes cannot match a record; look the raw value up as-is.
    return segment;
  }
}

/** The record a pathname depends on, or null when no existence check applies. */
export function getMissingRouteTarget(pathname: string): MissingRouteTarget | null {
  const segments = pathname.split("/").filter(Boolean);

  if (segments[0] === "events" && segments[1]) {
    if (STATIC_EVENT_SEGMENTS.has(segments[1])) return null;
    // Invite links must keep rendering their own "link changed" page: the
    // invitee may not be able to read the (draft or renamed) event yet.
    if (isInviteAcceptancePath(pathname)) return null;
    return { kind: "event", param: decodeSegment(segments[1]) };
  }

  if (segments[0] === "projects" && segments[1] === "public" && segments.length === 3) {
    return { kind: "publicProject", id: decodeSegment(segments[2]) };
  }

  if (segments[0] === "certificate" && segments.length === 2) {
    return { kind: "certificate", id: decodeSegment(segments[1]) };
  }

  return null;
}

type HeaderReader = { get(name: string): string | null };

/**
 * Only full document loads carry an HTTP status a browser or crawler sees.
 * Client-side navigations and prefetches (RSC requests) are skipped so link
 * prefetching does not multiply these lookups; the pages handle those.
 */
export function isDocumentRequest(method: string, headers: HeaderReader): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  return !headers.get("rsc") && !headers.get("next-router-prefetch");
}

type ViewerClient = Pick<SupabaseClient, "from" | "auth">;

/**
 * True only when the lookup positively shows the viewer has nothing to open.
 * Lookup failures return false (fail open): a transient database error must
 * not turn a real page into a 404.
 */
export async function isMissingRoute(
  supabase: ViewerClient,
  target: MissingRouteTarget
): Promise<boolean> {
  try {
    if (target.kind === "event") {
      // Same id-before-slug rule and RLS visibility as app/events/[id]/layout.tsx.
      const { data, error } = await lookupByEventRouteParam(target.param, (column, value) =>
        supabase.from("events").select("event_id").eq(column, value).maybeSingle()
      );
      return !error && !data;
    }

    const access = await getProjectRouteAccess(supabase, target.id);
    if (access === "unknown") return false;
    // The public project page only serves the public payload; the certificate
    // page also falls back to the authenticated payload for signed-in members.
    return target.kind === "publicProject" ? access !== "public" : access === "none";
  } catch {
    return false;
  }
}
