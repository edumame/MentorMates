/**
 * @jest-environment node
 */

import { createSupabaseClient } from "@/app/utils/supabase/server";
import { sendEventApprovalNotification } from "@/lib/email/send-event-approval-notification";
import { getEventApprovalRequestEmailTemplate } from "@/lib/email_templates/event-approval-request";
import { EventVisibility } from "@/lib/types";
import { POST } from "./route";

jest.mock("@/app/utils/supabase/server", () => ({
  createSupabaseClient: jest.fn(),
}));

// The creator's organizer role and the approval-history entry are written
// with the service client (RLS refuses both for a non-admin organizer).
const serviceInsert = jest.fn();
const serviceFrom = jest.fn<unknown, [table: string]>(() => ({
  upsert: jest.fn().mockResolvedValue({ error: null }),
  insert: serviceInsert,
}));
jest.mock("@/lib/supabase/service", () => ({
  createSupabaseServiceClient: jest.fn(() => ({
    from: (table: string) => serviceFrom(table),
  })),
}));

jest.mock("@/lib/email/send-event-approval-notification", () => ({
  sendEventApprovalNotification: jest.fn(() =>
    Promise.resolve({ sent: 1, failed: 0 }),
  ),
}));

const USER_ID = "11111111-1111-4111-8111-111111111111";
const EVENT_ID = "22222222-2222-4222-8222-222222222222";

const savedEvent = {
  event_id: EVENT_ID,
  event_name: "Hack Night",
  event_date: "2026-08-01T18:00:00Z",
  location: "San Francisco",
  slug: "old-slug",
};

// Each events query ends in single(), so results are queued in call order.
function mockSupabase(eventResults: unknown[]) {
  const single = jest.fn();
  eventResults.forEach((data) =>
    single.mockResolvedValueOnce({ data, error: null }),
  );

  const eventsTable = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    update: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    single,
  };

  (createSupabaseClient as jest.Mock).mockResolvedValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: { id: USER_ID, email: "casey@mentormates.ai" } },
        error: null,
      }),
    },
    from: jest.fn((table: string) => {
      if (table === "events") return eventsTable;
      if (table === "user_event_roles") {
        return { upsert: jest.fn().mockResolvedValue({ error: null }) };
      }
      return { insert: userScopedInsert };
    }),
  });
}

// Inserts made with the caller's own (RLS-bound) client.
const userScopedInsert = jest.fn().mockResolvedValue({ error: null });

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/events/request-approval", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function emailedHtml() {
  const [data] = (sendEventApprovalNotification as jest.Mock).mock.calls[0];
  return getEventApprovalRequestEmailTemplate(data).html;
}

// An event can be renamed while it awaits approval, so the admin's link must
// not depend on the slug.
describe("POST /api/events/request-approval approval email", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    serviceInsert.mockResolvedValue({ error: null });
  });

  it("links by event id when an existing event with a slug is submitted", async () => {
    mockSupabase([
      {
        event_id: EVENT_ID,
        owner_id: USER_ID,
        approval_status: null,
        visibility: EventVisibility.Private,
      },
      savedEvent,
    ]);

    const response = await POST(makeRequest({ eventId: EVENT_ID }));

    expect(response.status).toBe(200);
    expect(sendEventApprovalNotification).toHaveBeenCalledTimes(1);
    expect(emailedHtml()).toContain(`/events/${EVENT_ID}/overview`);
    expect(emailedHtml()).not.toContain("old-slug");
  });

  it("links by event id when a new event with a slug is created", async () => {
    mockSupabase([savedEvent]);

    const response = await POST(
      makeRequest({
        event: {
          event_name: "Hack Night",
          event_date: "2026-08-01T18:00:00Z",
          location: "San Francisco",
          slug: "old-slug",
        },
      }),
    );

    expect(response.status).toBe(201);
    expect(sendEventApprovalNotification).toHaveBeenCalledTimes(1);
    expect(emailedHtml()).toContain(`/events/${EVENT_ID}/overview`);
    expect(emailedHtml()).not.toContain("old-slug");
  });
});

// L15: the admin console showed "No approval history yet" for submitted
// events because the log insert went through the organizer's own client,
// which RLS refuses (only admins may insert into event_approval_logs).
describe("POST /api/events/request-approval approval history", () => {
  const existingEvent = (approval_status: string | null) => ({
    event_id: EVENT_ID,
    owner_id: USER_ID,
    approval_status,
    visibility: EventVisibility.Private,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    serviceInsert.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("logs the submission of an existing event with the service client", async () => {
    mockSupabase([existingEvent(null), savedEvent]);

    const response = await POST(makeRequest({ eventId: EVENT_ID }));

    expect(response.status).toBe(200);
    expect(serviceFrom).toHaveBeenCalledWith("event_approval_logs");
    expect(serviceInsert).toHaveBeenCalledTimes(1);
    expect(serviceInsert).toHaveBeenCalledWith({
      event_id: EVENT_ID,
      previous_status: "not_submitted",
      new_status: "submitted",
      admin_user_id: USER_ID,
      notes: "Event submitted for approval",
    });
    expect(userScopedInsert).not.toHaveBeenCalled();
  });

  it("records the status the event was resubmitted from", async () => {
    mockSupabase([existingEvent("rejected"), savedEvent]);

    await POST(makeRequest({ eventId: EVENT_ID }));

    expect(serviceInsert).toHaveBeenCalledWith(
      expect.objectContaining({ previous_status: "rejected", new_status: "submitted" }),
    );
  });

  it("logs the submission when a new event is created for approval", async () => {
    mockSupabase([savedEvent]);

    const response = await POST(
      makeRequest({
        event: {
          event_name: "Hack Night",
          event_date: "2026-08-01T18:00:00Z",
          location: "San Francisco",
        },
      }),
    );

    expect(response.status).toBe(201);
    expect(serviceInsert).toHaveBeenCalledWith({
      event_id: EVENT_ID,
      previous_status: "not_submitted",
      new_status: "submitted",
      admin_user_id: USER_ID,
      notes: "Event submitted for approval",
    });
  });

  it.each([
    ["returns an error", () => serviceInsert.mockResolvedValue({ error: { message: "denied" } })],
    ["throws", () => serviceInsert.mockRejectedValue(new Error("network"))],
  ])("still submits the event when the log insert %s", async (_label, failInsert) => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    failInsert();
    mockSupabase([existingEvent(null), savedEvent]);

    const response = await POST(makeRequest({ eventId: EVENT_ID }));

    expect(response.status).toBe(200);
    expect(sendEventApprovalNotification).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(
      "Error logging event submission:",
      expect.anything(),
    );
  });

  it("does not log when the submission is refused", async () => {
    mockSupabase([{ ...existingEvent(null), visibility: EventVisibility.Draft }]);

    const response = await POST(makeRequest({ eventId: EVENT_ID }));

    expect(response.status).toBe(400);
    expect(serviceInsert).not.toHaveBeenCalled();
  });
});
