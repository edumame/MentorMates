import type { SupabaseClient } from "@supabase/supabase-js";
import { getUserProjectIds } from "@/lib/projects/membership";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = SupabaseClient<any, any, any>;

export interface ExistingEventProjects {
  /**
   * The caller's most recent unsubmitted draft in the event, if any. Starting
   * a submission resumes this instead of creating a second project.
   */
  resumableDraftId: string | null;
  /** Contextus id of the caller's most recent project in the event, if any. */
  latestContextusId: string | null;
}

const NONE: ExistingEventProjects = { resumableDraftId: null, latestContextusId: null };

/**
 * Looks up the signed-in caller's projects (as lead or teammate) for one
 * event, or for no event when `eventId` is null. Only rows explicitly marked
 * `submitted = false` are drafts: legacy rows with a null flag count as
 * submitted, matching the rest of the app.
 *
 * Any failure resolves to "nothing found" so a lookup problem can never block
 * someone from starting a project.
 */
export async function findExistingEventProjects(
  supabase: AnyClient,
  eventId: string | null
): Promise<ExistingEventProjects> {
  try {
    const { ids } = await getUserProjectIds(supabase, eventId);
    if (!ids || ids.length === 0) return NONE;

    const { data, error } = await supabase
      .from("projects")
      .select("id, event_id, contextus_project_id, submitted, created_at")
      .in("id", ids)
      .order("created_at", { ascending: false });
    if (error || !Array.isArray(data)) return NONE;

    // Without an event the id lookup spans every event, so keep only
    // projects that belong to none.
    const rows = (data as Array<{
      id: string;
      event_id: string | null;
      contextus_project_id: string | null;
      submitted: boolean | null;
    }>).filter((row) => (eventId ? row.event_id === eventId : !row.event_id));

    return {
      resumableDraftId: rows.find((row) => row.submitted === false)?.id ?? null,
      latestContextusId: rows[0]?.contextus_project_id ?? null,
    };
  } catch {
    return NONE;
  }
}
