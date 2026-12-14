import { NextResponse } from "next/server";
import { createSupabaseClient } from "@/app/utils/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

/**
 * Submitted projects the signed-in user leads in this event.
 *
 * Used before cancelling an event registration: a lead who left would leave
 * the project entered in the event with nobody registered behind it. Drafts
 * are not listed because they were never entered. Read with the service
 * client because projects.lead_email is not readable by client roles; the
 * filter is always the caller's own email.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ eventId: string }> }
) {
  try {
    const supabase = await createSupabaseClient();
    const { eventId } = await params;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!user.email) {
      return NextResponse.json({ projects: [] });
    }

    const { data, error } = await createSupabaseServiceClient()
      .from("projects")
      .select("id, project_name, submitted")
      .eq("event_id", eventId)
      .eq("lead_email", user.email);

    if (error) {
      console.error("Error in GET /api/events/[eventId]/my-submissions:", error);
      return NextResponse.json({ error: "Failed to fetch your submissions" }, { status: 500 });
    }

    // Legacy rows with a null flag count as submitted.
    const projects = (data ?? [])
      .filter((project) => project.submitted !== false)
      .map((project) => ({ id: project.id, project_name: project.project_name }));

    return NextResponse.json({ projects });
  } catch (error) {
    console.error("Error in GET /api/events/[eventId]/my-submissions:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
