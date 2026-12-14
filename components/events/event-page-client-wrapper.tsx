"use client";

import { useState, ReactNode, useEffect } from "react";
import { EventRole } from "@/lib/types";
import { RoleBanner } from "./role-banner";
import { EventPageHeader } from "./event-page-header";
import { supabase } from "@/lib/supabase";
import { usePathname, useRouter } from "next/navigation";
import { useToast } from "@/lib/hooks/use-toast";
import { OrganizerEditOverview } from "./organizer-edit-overview";
import { useActiveRole } from "./ActiveRoleContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EVENT_PAGE_SHELL_CLASS } from "./event-page-shell";

interface LedSubmission {
  id: string;
  project_name: string | null;
}

/**
 * Submitted projects the signed-in user leads in this event. If the check
 * itself fails the list is empty, so a network error never traps someone in
 * an event; the confirmation then behaves as it did before this check existed.
 */
async function fetchLedSubmissions(eventId: string): Promise<LedSubmission[]> {
  try {
    const response = await fetch(`/api/events/${encodeURIComponent(eventId)}/my-submissions`, { cache: "no-store" });
    if (!response.ok) return [];
    const body = (await response.json()) as { projects?: LedSubmission[] };
    return Array.isArray(body.projects) ? body.projects : [];
  } catch {
    return [];
  }
}

function formatProjectNames(projects: LedSubmission[]): string {
  const names = projects.map((project) => `“${project.project_name?.trim() || "Untitled project"}”`);
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

interface EventPageClientWrapperProps {
  userRole: EventRole;
  eventId: string;
  eventRoleLabels?: Record<string, string> | null;
  eventName: string;
  eventBlurb: string;
  eventDate: string;
  location: string;
  coverImageUrl?: string;
  displayEventId: string;
  hasJoined: boolean;
  paid: boolean;
  eventType: string[];
  tabsAndContent: ReactNode; // The tabs and main content to show for non-organizer roles
}

export function EventPageClientWrapper({
  userRole,
  eventId,
  eventRoleLabels,
  eventName,
  eventBlurb,
  eventDate,
  location,
  coverImageUrl,
  hasJoined,
  paid,
  tabsAndContent,
  eventType,
}: EventPageClientWrapperProps) {
  const { activeRole, setActiveRole } = useActiveRole();
  const [isLoading, setIsLoading] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  // Submitted projects this participant leads here. While any exist the
  // registration can't be cancelled: the project would stay entered in the
  // event, visible to judges, with nobody registered behind it.
  const [ledSubmissions, setLedSubmissions] = useState<LedSubmission[]>([]);
  const [checkingSubmissions, setCheckingSubmissions] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useToast();

  // Initialize activeRole with userRole
  useEffect(() => {
    if (!activeRole) {
      setActiveRole(userRole);
    }
  }, [userRole, activeRole, setActiveRole]);

  // Track showCancelDialog changes
  useEffect(() => {
    // Dialog state tracking
  }, [showCancelDialog]);

  const handleRoleChange = (role: EventRole) => {
    setActiveRole(role);
  };

  const handleCancelRegistration = () => {
    setShowCancelDialog(true);
    if (userRole !== EventRole.Participant) return;

    setLedSubmissions([]);
    setCheckingSubmissions(true);
    void fetchLedSubmissions(eventId)
      .then(setLedSubmissions)
      .finally(() => setCheckingSubmissions(false));
  };

  // Organizers/admins manage the event and cannot "cancel registration".
  const canCancelRegistration =
    userRole !== EventRole.Organizer && userRole !== EventRole.Admin;
  const cancelRegistrationHandler = canCancelRegistration
    ? handleCancelRegistration
    : undefined;

  const confirmCancelRegistration = async () => {
    if (isLoading || checkingSubmissions || ledSubmissions.length > 0) return;

    try {
      setIsLoading(true);

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        toast({
          title: "Error",
          description: "You must be logged in to cancel registration",
          variant: "destructive",
        });
        return;
      }

      const userId = session.user.id;

      // Only the role this page was rendered for is removed; organizers never
      // reach this path (EVT-ORG-001).
      const { error: deleteError } = await supabase
        .from("user_event_roles")
        .delete()
        .eq("user_id", userId)
        .eq("event_id", eventId)
        .eq("role", userRole);

      if (deleteError) {
        toast({
          title: "Error",
          description:
            deleteError.hint === "last_organizer"
              ? "An event must keep at least one organizer."
              : "Failed to cancel registration. Please try again.",
          variant: "destructive",
        });
        console.error("Error removing user role:", deleteError.message);
        return;
      }

      toast({
        title: "Registration Cancelled",
        description: "You have successfully cancelled your event registration.",
      });

      setShowCancelDialog(false);
      router.refresh();
    } catch (error) {
      console.error("Error canceling registration:", error);
      toast({
        title: "Error",
        description: "An unexpected error occurred. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Show organizer dashboard when viewing as organizer/admin
  const currentRole = activeRole || userRole;
  // The voting route renders its own organizer results view (JUDGE-018), so
  // organizers get the route's content there instead of the edit dashboard.
  const isVotingRoute = /\/voting\/?$/.test(pathname ?? "");
  if (
    (currentRole === EventRole.Organizer || currentRole === EventRole.Admin) &&
    !isVotingRoute
  ) {
    return (
      <div className="flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden">
        <RoleBanner
          actualRole={userRole}
          activeRole={currentRole}
          onRoleChange={handleRoleChange}
          eventType="event"
          onCancelRegistration={cancelRegistrationHandler}
          eventRoleLabels={eventRoleLabels}
        />
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
          <OrganizerEditOverview eventId={eventId} />
        </div>

        <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel Event Registration</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to cancel your registration for this event? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmCancelRegistration}
                disabled={isLoading}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isLoading ? "Cancelling..." : "Yes, cancel registration"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  // Show regular event page for other roles
  return (
    <>
      <RoleBanner
        actualRole={userRole}
        activeRole={currentRole}
        onRoleChange={handleRoleChange}
        eventType="event"
        onCancelRegistration={cancelRegistrationHandler}
        eventRoleLabels={eventRoleLabels}
      />
      <EventPageHeader
        eventName={eventName}
        eventBlurb={eventBlurb}
        eventDate={eventDate}
        location={location}
        coverImageUrl={coverImageUrl}
        eventId={eventId}
        hasJoined={hasJoined}
        userRole={userRole}
        activeRole={currentRole}
        onManageEventClick={() => handleRoleChange(EventRole.Organizer)}
        onEditEventClick={() => {
          handleRoleChange(EventRole.Organizer);
          router.push(`?tab=overview`);
        }}
        paid={paid}
        eventType={eventType}
        containerClassName={EVENT_PAGE_SHELL_CLASS}
      />
      {tabsAndContent}

      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent className="z-[100]">
          {ledSubmissions.length > 0 ? (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Your project is still in this event</AlertDialogTitle>
                <AlertDialogDescription>
                  You lead {formatProjectNames(ledSubmissions)}, which {ledSubmissions.length === 1 ? "is" : "are"} submitted
                  to this event and visible to judges. Delete the project or move it out of this event first, then cancel
                  your registration.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my registration</AlertDialogCancel>
                <AlertDialogAction onClick={() => router.push(`/projects/${ledSubmissions[0].id}`)}>
                  Open project
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          ) : (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancel Event Registration</AlertDialogTitle>
                <AlertDialogDescription>
                  Are you sure you want to cancel your registration for this event? This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={isLoading}>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={confirmCancelRegistration}
                  disabled={isLoading || checkingSubmissions}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {isLoading ? "Cancelling..." : checkingSubmissions ? "Checking your projects..." : "Yes, cancel registration"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
