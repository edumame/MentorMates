"use client";

import { useCallback, useEffect, useState, useRef, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Ticket,
  Mail,
  User as UserIcon,
  Calendar,
  CheckCircle,
  Clock,
  AlertCircle,
  Loader2,
  Send,
} from "lucide-react";
import { useToast } from "@/lib/hooks/use-toast";
import { NOTIFICATIONS_EMAIL_FROM } from "@/lib/email_templates/constants";
import { getClaimTicketEmailTemplate } from "@/lib/email_templates/claim-ticket";
import { User } from "@supabase/supabase-js";

interface EventTicket {
  id: string;
  assigned_to_user_id: string | null;
  assigned_to_email: string | null;
  ticket_status: string;
  assigned_at: string | null;
  created_at: string;
  assigned_user?: {
    display_name: string | null;
    email: string;
  };
}

/** Every load ends in one of these; "loading" is never a resting state (M13). */
type TicketLoadState = "loading" | "signed-out" | "error" | "ready";

class TicketsUnauthorizedError extends Error {}

interface EventTicketProps {
  eventId: string;
}

function TicketNotice({
  title,
  description,
  role,
  children,
}: {
  title: string;
  description: string;
  role?: "alert";
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col flex-1 px-2 md:px-4">
      <Card>
        <CardContent className="p-8 text-center" role={role}>
          <Ticket className="h-12 w-12 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">{title}</h3>
          <p className="text-gray-600">{description}</p>
          {children && <div className="mt-4">{children}</div>}
        </CardContent>
      </Card>
    </div>
  );
}

export function EventTicket({ eventId }: EventTicketProps) {
  // One idempotency key per ticket, reused across retries of a failed send and
  // cleared once it succeeds, so a deliberate resend is a new email.
  const emailRequestIds = useRef<Record<string, string>>({});
  const [tickets, setTickets] = useState<EventTicket[]>([]);
  const [loadState, setLoadState] = useState<TicketLoadState>("loading");
  const [assigning, setAssigning] = useState<string | null>(null);
  const [ticketEmails, setTicketEmails] = useState<Record<string, string>>({});
  const [user, setUser] = useState<User | null>(null);
  const { toast } = useToast();

  const fetchMyTickets = useCallback(async () => {
    const response = await fetch(`/api/events/${eventId}/my-tickets`);
    if (response.status === 401) {
      throw new TicketsUnauthorizedError("Sign in to see your tickets");
    }
    // A non-JSON body (e.g. an HTML error page) is a failed load, not a crash.
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) {
      throw new Error(payload?.error || "Failed to load tickets");
    }
    return (Array.isArray(payload.tickets) ? payload.tickets : []) as EventTicket[];
  }, [eventId]);

  const loadTickets = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      setLoadState("loading");
      let nextState: TicketLoadState = "ready";
      let nextTickets: EventTicket[] = [];
      let nextUser: User | null = null;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) {
          nextState = "signed-out";
        } else {
          nextUser = session.user;
          nextTickets = await fetchMyTickets();
        }
      } catch (error) {
        // The browser session can outlive the server one (expired cookie).
        nextState =
          error instanceof TicketsUnauthorizedError ? "signed-out" : "error";
      }
      if (!isCurrent()) return;
      setUser(nextState === "signed-out" ? null : nextUser);
      setTickets(nextTickets);
      setLoadState(nextState);
    },
    [fetchMyTickets]
  );

  useEffect(() => {
    let current = true;
    void loadTickets(() => current);
    return () => {
      current = false;
    };
  }, [loadTickets]);

  const sendInvitationEmail = async (ticketId: string, recipient: string) => {
    // Get event and user info for email
    const { data: eventData } = await supabase
      .from("events")
      .select("event_name")
      .eq("event_id", eventId)
      .single();

    const email = getClaimTicketEmailTemplate(
      eventData?.event_name || "Event",
      ticketId,
      user?.user_metadata?.display_name || user?.email || "Someone"
    );

    // Send claim ticket email
    const response = await fetch("/api/email_notification", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requestId: (emailRequestIds.current[ticketId] ||= crypto.randomUUID()),
        ticketId,
        to: recipient,
        from: NOTIFICATIONS_EMAIL_FROM,
        subject: email.subject,
        html: email.html,
      }),
    });

    if (!response.ok) {
      throw new Error("Failed to send invitation email");
    }
    delete emailRequestIds.current[ticketId];
  };

  const assignTicket = async (ticketId: string) => {
    const ticketEmail = ticketEmails[ticketId]?.trim();

    if (!ticketEmail) {
      toast({
        title: "Error",
        description: "Please enter an email address",
        variant: "destructive",
      });
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(ticketEmail)) {
      toast({
        title: "Error",
        description: "Please enter a valid email address",
        variant: "destructive",
      });
      return;
    }

    setAssigning(ticketId);

    try {
      const assignedAt = new Date().toISOString();

      // Update ticket with email assignment
      const { error: updateError } = await supabase
        .from("event_tickets")
        .update({
          assigned_to_email: ticketEmail,
          ticket_status: "assigned",
          assigned_at: assignedAt,
          updated_at: assignedAt,
        })
        .eq("id", ticketId);

      if (updateError) throw updateError;

      // The assignment is saved from here on, so nothing below may report it
      // as failed or leave the list showing the ticket as available.
      setTickets((prev) =>
        prev.map((ticket) =>
          ticket.id === ticketId
            ? {
                ...ticket,
                assigned_to_email: ticketEmail,
                ticket_status: "assigned",
                assigned_at: assignedAt,
              }
            : ticket
        )
      );
      // Clear the email input for this specific ticket
      setTicketEmails((prev) => ({ ...prev, [ticketId]: "" }));

      let emailSent = true;
      try {
        await sendInvitationEmail(ticketId, ticketEmail);
      } catch {
        emailSent = false;
      }

      try {
        setTickets(await fetchMyTickets());
      } catch {
        // The list already reflects the saved assignment.
      }

      if (emailSent) {
        toast({
          title: "Success",
          description: `Ticket assigned to ${ticketEmail}. An invitation email has been sent.`,
        });
      } else {
        toast({
          title: "Invitation not sent",
          description: `Ticket assigned to ${ticketEmail}, but the invitation email could not be sent. Use Resend Invitation to try again.`,
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to assign ticket. Please try again.",
        variant: "destructive",
      });
    } finally {
      setAssigning(null);
    }
  };

  const resendInvitation = async (ticketId: string, recipient: string) => {
    setAssigning(ticketId);

    try {
      await sendInvitationEmail(ticketId, recipient);
      toast({
        title: "Success",
        description: `Invitation resent to ${recipient}.`,
      });
    } catch {
      toast({
        title: "Error",
        description: `The invitation email to ${recipient} could not be sent. Please try again.`,
        variant: "destructive",
      });
    } finally {
      setAssigning(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "unassigned":
        return (
          <Badge variant="secondary">
            <Clock className="h-3 w-3 mr-1" />
            Unassigned
          </Badge>
        );
      case "assigned":
        return (
          <Badge variant="default">
            <UserIcon className="h-3 w-3 mr-1" />
            Assigned
          </Badge>
        );
      case "used":
        return (
          <Badge variant="destructive">
            <CheckCircle className="h-3 w-3 mr-1" />
            Used
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (loadState === "loading") {
    return (
      <div className="flex flex-col flex-1 px-2 md:px-4">
        <div
          className="flex items-center justify-center p-8"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center space-x-2">
            <Loader2 className="h-5 w-5 animate-spin text-blue-900" />
            <span>Loading tickets...</span>
          </div>
        </div>
      </div>
    );
  }

  if (loadState === "signed-out") {
    // Only rendered after the client-side load, so window is available.
    const returnUrl = encodeURIComponent(
      `${window.location.pathname}${window.location.search}`
    );
    return (
      <TicketNotice
        title="Sign in to see your tickets"
        description="Tickets you buy for this event appear here once you are signed in."
      >
        <Button asChild>
          <a href={`/login?returnUrl=${returnUrl}`}>Sign in</a>
        </Button>
      </TicketNotice>
    );
  }

  if (loadState === "error") {
    return (
      <TicketNotice
        title="We couldn't load your tickets"
        description="Something went wrong while loading your tickets. Check your connection and try again."
        role="alert"
      >
        <Button variant="outline" onClick={() => void loadTickets()}>
          Try again
        </Button>
      </TicketNotice>
    );
  }

  if (tickets.length === 0) {
    return (
      <TicketNotice
        title="No Tickets Found"
        description="You haven't purchased any tickets for this event."
      />
    );
  }

  const unassignedTickets = tickets.filter(
    (t) => t.ticket_status === "unassigned"
  );
  const assignedTickets = tickets.filter(
    (t) => t.ticket_status !== "unassigned"
  );

  return (
    <div className="flex flex-col flex-1 px-2 md:px-4">
      {/* Page Title */}
      <div className="flex flex-col pb-4 pt-0 px-0 w-full">
        <h2 className="font-semibold text-[24px] leading-[32px] text-black tracking-[-0.6px]">
          Your Tickets
        </h2>
      </div>

      <div className="space-y-6">
        {/* Unassigned Tickets */}
        {unassignedTickets.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Ticket className="h-5 w-5" />
                <span>Available Tickets ({unassignedTickets.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert>
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>
                  You can assign these tickets to friends or colleagues by
                  entering their email address. They&apos;ll receive an invitation
                  to claim their ticket.
                </AlertDescription>
              </Alert>

              {unassignedTickets.map((ticket) => (
                <div key={ticket.id} className="border rounded-lg p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Ticket className="h-4 w-4 text-blue-600" />
                      <span className="font-medium">
                        Ticket #{ticket.id.slice(-8)}
                      </span>
                      {getStatusBadge(ticket.ticket_status)}
                    </div>
                    <div className="text-sm text-gray-500">
                      <Calendar className="h-4 w-4 inline mr-1" />
                      Purchased {new Date(ticket.created_at).toLocaleDateString()}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                    <div className="md:col-span-2">
                      <Label htmlFor={`email-${ticket.id}`}>
                        Assign to Email
                      </Label>
                      <Input
                        id={`email-${ticket.id}`}
                        type="email"
                        placeholder="Enter email address"
                        value={ticketEmails[ticket.id] || ""}
                        onChange={(e) =>
                          setTicketEmails((prev) => ({
                            ...prev,
                            [ticket.id]: e.target.value,
                          }))
                        }
                        disabled={assigning === ticket.id}
                      />
                    </div>
                    <Button
                      onClick={() => assignTicket(ticket.id)}
                      disabled={
                        assigning === ticket.id ||
                        !ticketEmails[ticket.id]?.trim()
                      }
                      className="w-full"
                    >
                      {assigning === ticket.id ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-2 text-blue-900" />
                          Assigning...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4 mr-2" />
                          Send Invitation
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Assigned Tickets */}
        {assignedTickets.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <UserIcon className="h-5 w-5" />
                <span>Assigned Tickets ({assignedTickets.length})</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {assignedTickets.map((ticket) => (
                  <div key={ticket.id} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <Ticket className="h-4 w-4 text-green-600" />
                        <span className="font-medium">
                          Ticket #{ticket.id.slice(-8)}
                        </span>
                        {getStatusBadge(ticket.ticket_status)}
                      </div>
                      <div className="text-sm text-gray-500">
                        <Calendar className="h-4 w-4 inline mr-1" />
                        Assigned{" "}
                        {ticket.assigned_at
                          ? new Date(ticket.assigned_at).toLocaleDateString()
                          : "N/A"}
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 text-sm text-gray-600">
                      <Mail className="h-4 w-4" />
                      <span>
                        Assigned to: <strong>{ticket.assigned_to_email}</strong>
                      </span>
                      {ticket.assigned_user && (
                        <span className="text-green-600">
                          (Claimed by{" "}
                          {ticket.assigned_user.display_name ||
                            ticket.assigned_user.email}
                          )
                        </span>
                      )}
                    </div>

                    {ticket.ticket_status === "assigned" &&
                      ticket.assigned_to_email &&
                      !ticket.assigned_to_user_id && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-3"
                          onClick={() =>
                            resendInvitation(
                              ticket.id,
                              ticket.assigned_to_email as string
                            )
                          }
                          disabled={assigning === ticket.id}
                        >
                          {assigning === ticket.id ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin mr-2 text-blue-900" />
                              Sending...
                            </>
                          ) : (
                            <>
                              <Send className="h-4 w-4 mr-2" />
                              Resend Invitation
                            </>
                          )}
                        </Button>
                      )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Ticket Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-blue-600">
                  {tickets.length}
                </div>
                <div className="text-sm text-gray-600">Total Tickets</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-orange-600">
                  {unassignedTickets.length}
                </div>
                <div className="text-sm text-gray-600">Available</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-600">
                  {tickets.filter((t) => t.ticket_status === "assigned").length}
                </div>
                <div className="text-sm text-gray-600">Assigned</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-red-600">
                  {tickets.filter((t) => t.ticket_status === "used").length}
                </div>
                <div className="text-sm text-gray-600">Used</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
