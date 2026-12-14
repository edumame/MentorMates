import type { SupabaseClient } from "@supabase/supabase-js";
import { isValidUUID } from "@/app/utils/supabase/queries";

// Pure access rules (no next/headers, no service key) so the projects API and
// the request middleware decide "can this viewer open the project?" the same
// way. Always pass the viewer's cookie-bound client: RLS is part of the rule.
type ViewerClient = Pick<SupabaseClient, "from" | "auth">;

/**
 * Public-mode listings are open for public events. Members of a non-public
 * (e.g. private) event may use the same email-free listing — popular voting
 * and galleries call public=true for every viewer, and a members-only event
 * must not look empty to its own participants.
 */
export async function canViewEventProjects(
  supabase: ViewerClient,
  eventId: string | null | undefined
): Promise<boolean> {
  if (!eventId) return false;
  const { data: eventMeta, error: eventMetaError } = await supabase
    .from("events")
    .select("visibility")
    .eq("event_id", eventId)
    .maybeSingle();
  if (eventMetaError || !eventMeta) return false;
  if (eventMeta.visibility === "public") return true;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data: roles, error: roleError } = await supabase
    .from("user_event_roles")
    .select("role")
    .eq("event_id", eventId)
    .eq("user_id", user.id)
    .limit(1);
  return !roleError && (roles?.length ?? 0) > 0;
}

/**
 * How the current viewer can reach a project by id:
 * - "public":  what GET /api/projects?public=true&projectId= serves — a
 *              submitted project the viewer can read whose event (if any) is
 *              public or one the viewer belongs to.
 * - "member":  not public, but readable by the signed-in viewer under RLS
 *              (what the authenticated GET /api/projects?projectId= serves).
 * - "none":    malformed id, no such project, or not readable by this viewer.
 * - "unknown": the lookup itself failed; callers must not treat it as missing.
 */
export type ProjectRouteAccess = "public" | "member" | "none" | "unknown";

export async function getProjectRouteAccess(
  supabase: ViewerClient,
  projectId: string
): Promise<ProjectRouteAccess> {
  // A malformed id cannot match a row (and would make PostgREST error).
  if (!isValidUUID(projectId)) return "none";

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, event_id, submitted")
    .eq("id", projectId)
    .maybeSingle();
  if (error) return "unknown";
  if (!project) return "none";

  // Projects whose event was deleted (event_id NULL) are governed by projects
  // RLS alone, exactly as in the public API branch.
  if (
    project.submitted === true &&
    (!project.event_id || (await canViewEventProjects(supabase, project.event_id)))
  ) {
    return "public";
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? "member" : "none";
}
