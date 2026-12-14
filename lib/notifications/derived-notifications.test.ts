import { queryMock, supabaseMock, type QueryMock } from "@/lib/testing/supabase-query-mock";
import {
  loadDerivedNotifications,
  loadEventDecisionNotifications,
  loadFeedbackNotifications,
  MAX_FEEDBACK_NOTIFICATIONS,
  sortNotifications,
  type DerivedNotification,
} from "./derived-notifications";

const USER = "user-1";
const NOW = new Date("2026-12-14T12:00:00Z");

type Client = Parameters<typeof loadDerivedNotifications>[0];
const asClient = (mock: ReturnType<typeof supabaseMock>) => mock as unknown as Client;

const feedbackRow = (overrides: Record<string, unknown> = {}) => ({
  id: "f1",
  created_at: "2026-12-10T09:00:00",
  mentor_id: "mentor-1",
  mentor_name: "Mia Mentor",
  project_id: "p1",
  ...overrides,
});

function feedbackClient({
  projectIds = ["p1"] as string[] | null,
  projectIdsError = null as unknown,
  feedback = queryMock({ data: [feedbackRow()], error: null }),
  readStatus = queryMock({ data: [], error: null }),
  projects = queryMock({ data: [{ id: "p1", project_name: "Robo Garden" }], error: null }),
} = {}) {
  return supabaseMock({
    tables: { feedback, feedback_read_status: readStatus, projects },
    rpcResults: { my_project_ids: { data: projectIds, error: projectIdsError } },
  });
}

describe("loadFeedbackNotifications", () => {
  it("notifies about unread feedback on a project the user leads or is a teammate on", async () => {
    const feedback = queryMock({ data: [feedbackRow()], error: null });
    const readStatus = queryMock({ data: [], error: null });
    const client = feedbackClient({ feedback, readStatus });

    await expect(loadFeedbackNotifications(asClient(client), USER)).resolves.toEqual([
      {
        id: "feedback:f1",
        kind: "feedback_received",
        title: "New feedback on Robo Garden",
        body: "Mia Mentor left feedback for your team.",
        href: "/feedback",
        createdAt: "2026-12-10T09:00:00.000Z",
        dismissible: false,
      },
    ]);

    // Privacy: scoped to the caller's own projects and the caller's own read state.
    expect(client.rpc).toHaveBeenCalledWith("my_project_ids", {});
    expect(feedback.in).toHaveBeenCalledWith("project_id", ["p1"]);
    expect(feedback.limit).toHaveBeenCalledWith(MAX_FEEDBACK_NOTIFICATIONS);
    expect(readStatus.eq).toHaveBeenCalledWith("user_id", USER);
    expect(readStatus.in).toHaveBeenCalledWith("feedback_id", ["f1"]);
  });

  it("omits feedback the user has already read", async () => {
    const client = feedbackClient({
      feedback: queryMock({ data: [feedbackRow(), feedbackRow({ id: "f2" })], error: null }),
      readStatus: queryMock({ data: [{ feedback_id: "f1" }], error: null }),
    });
    const result = await loadFeedbackNotifications(asClient(client), USER);
    expect(result.map((n) => n.id)).toEqual(["feedback:f2"]);
  });

  it("omits feedback the user wrote themselves", async () => {
    const client = feedbackClient({
      feedback: queryMock({ data: [feedbackRow({ mentor_id: USER })], error: null }),
    });
    await expect(loadFeedbackNotifications(asClient(client), USER)).resolves.toEqual([]);
    expect(client.from).not.toHaveBeenCalledWith("feedback_read_status");
  });

  it("returns nothing, without querying feedback, when the user has no projects", async () => {
    const client = feedbackClient({ projectIds: [] });
    await expect(loadFeedbackNotifications(asClient(client), USER)).resolves.toEqual([]);
    expect(client.from).not.toHaveBeenCalled();
  });

  it("falls back to generic copy for anonymous feedback and an unreadable project name", async () => {
    const client = feedbackClient({
      feedback: queryMock({ data: [feedbackRow({ mentor_name: "  ", mentor_id: null, created_at: null })], error: null }),
      projects: queryMock({ data: null, error: { message: "denied" } }),
    });
    const [notification] = await loadFeedbackNotifications(asClient(client), USER);
    expect(notification).toMatchObject({
      title: "New feedback on your project",
      body: "A mentor left feedback for your team.",
      createdAt: null,
    });
  });

  it.each([
    ["project membership", () => feedbackClient({ projectIds: null, projectIdsError: { message: "rpc down" } })],
    ["feedback", () => feedbackClient({ feedback: queryMock({ data: null, error: { message: "boom" } }) })],
    // Unknown read state must not turn every item into an "unread" nag.
    ["read status", () => feedbackClient({ readStatus: queryMock({ data: null, error: { message: "boom" } }) })],
  ])("rejects when the %s query fails", async (_label, makeClient) => {
    await expect(loadFeedbackNotifications(asClient(makeClient()), USER)).rejects.toThrow();
  });
});

const eventRow = (overrides: Record<string, unknown> = {}) => ({
  event_id: "e1",
  event_name: "Winter Hack",
  slug: "winter-hack",
  approval_status: "rejected",
  event_date: "2027-01-20",
  ...overrides,
});

function decisionClient({
  owned = queryMock({ data: [eventRow()], error: null }),
  organized,
  roles = queryMock({ data: [], error: null }),
  logs = queryMock({ data: [], error: null }),
  reasons = { data: [], error: null } as { data: unknown; error: unknown },
}: {
  owned?: QueryMock;
  organized?: QueryMock;
  roles?: QueryMock;
  logs?: QueryMock;
  reasons?: { data: unknown; error: unknown };
} = {}) {
  return supabaseMock({
    tables: {
      events: organized ? [owned, organized] : owned,
      user_event_roles: roles,
      event_approval_logs: logs,
    },
    rpcResults: { get_event_rejection_reasons: reasons },
  });
}

describe("loadEventDecisionNotifications", () => {
  it("notifies the owner of a rejection with the stored reason and decision time", async () => {
    const owned = queryMock({ data: [eventRow()], error: null });
    const roles = queryMock({ data: [], error: null });
    const client = decisionClient({
      owned,
      roles,
      logs: queryMock({
        data: [
          { event_id: "e1", new_status: "rejected", created_at: "2026-12-12T10:00:00+00:00" },
          { event_id: "e1", new_status: "submitted", created_at: "2026-12-01T10:00:00+00:00" },
        ],
        error: null,
      }),
      reasons: { data: [{ event_id: "e1", rejection_reason: "Missing venue details" }], error: null },
    });

    await expect(loadEventDecisionNotifications(asClient(client), USER, NOW)).resolves.toEqual([
      {
        id: "event-decision:e1:rejected:2026-12-12T10:00:00.000Z",
        kind: "event_decision",
        decision: "rejected",
        title: "Winter Hack was not approved",
        body: "Reason: Missing venue details",
        href: "/events/winter-hack/overview",
        createdAt: "2026-12-12T10:00:00.000Z",
        dismissible: true,
      },
    ]);

    // Privacy: only events the caller owns or organizes; reason via the manager-only RPC.
    expect(owned.eq).toHaveBeenCalledWith("owner_id", USER);
    expect(owned.in).toHaveBeenCalledWith("approval_status", ["approved", "rejected"]);
    expect(roles.eq).toHaveBeenCalledWith("user_id", USER);
    expect(roles.eq).toHaveBeenCalledWith("role", "organizer");
    expect(client.rpc).toHaveBeenCalledWith("get_event_rejection_reasons", { p_event_ids: ["e1"] });
  });

  it("notifies about an approval of an upcoming event and does not ask for a reason", async () => {
    const client = decisionClient({
      owned: queryMock({ data: [eventRow({ approval_status: "approved", slug: null })], error: null }),
    });
    const [notification] = await loadEventDecisionNotifications(asClient(client), USER, NOW);
    expect(notification).toMatchObject({
      id: "event-decision:e1:approved:undated",
      decision: "approved",
      title: "Winter Hack was approved",
      body: "Your event passed review and is now publicly listed.",
      href: "/events/e1/overview",
      createdAt: null,
    });
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("includes events the user co-organizes without owning, once each", async () => {
    const organized = queryMock({
      data: [eventRow({ event_id: "e2", event_name: "Spring Hack", slug: "spring-hack" })],
      error: null,
    });
    const client = decisionClient({
      organized,
      // e1 is already known through owner_id; only e2 needs a second lookup.
      roles: queryMock({ data: [{ event_id: "e1" }, { event_id: "e2" }, { event_id: "e2" }], error: null }),
    });
    const result = await loadEventDecisionNotifications(asClient(client), USER, NOW);
    expect(result.map((n) => n.title).sort()).toEqual([
      "Spring Hack was not approved",
      "Winter Hack was not approved",
    ]);
    expect(organized.in).toHaveBeenCalledWith("event_id", ["e2"]);
  });

  it("drops approvals of past events but keeps rejections of them", async () => {
    const client = decisionClient({
      owned: queryMock({
        data: [
          eventRow({ event_id: "past-approved", approval_status: "approved", event_date: "2026-11-01" }),
          eventRow({ event_id: "today-approved", approval_status: "approved", event_date: "2026-12-14" }),
          eventRow({ event_id: "undated-approved", approval_status: "approved", event_date: "not a date" }),
          eventRow({ event_id: "past-rejected", approval_status: "rejected", event_date: "2026-11-01" }),
        ],
        error: null,
      }),
    });
    const result = await loadEventDecisionNotifications(asClient(client), USER, NOW);
    expect(result.map((n) => n.id.split(":")[1]).sort()).toEqual([
      "past-rejected",
      "today-approved",
      "undated-approved",
    ]);
  });

  it("ignores undecided events even if the query returns them", async () => {
    const client = decisionClient({
      owned: queryMock({ data: [eventRow({ approval_status: "submitted" }), eventRow({ event_id: "e3", approval_status: null })], error: null }),
    });
    await expect(loadEventDecisionNotifications(asClient(client), USER, NOW)).resolves.toEqual([]);
    expect(client.from).not.toHaveBeenCalledWith("event_approval_logs");
  });

  it("degrades gracefully without logs, reason or event name", async () => {
    const client = decisionClient({
      owned: queryMock({ data: [eventRow({ event_name: " " })], error: null }),
      // The latest log describes another status (logging is best-effort): no time.
      logs: queryMock({ data: [{ event_id: "e1", new_status: "approved", created_at: "2026-12-12T10:00:00Z" }], error: null }),
      reasons: { data: null, error: { message: "denied" } },
    });
    const [notification] = await loadEventDecisionNotifications(asClient(client), USER, NOW);
    expect(notification).toMatchObject({
      id: "event-decision:e1:rejected:undated",
      title: "Your event was not approved",
      body: "Open your event to review it and resubmit.",
      createdAt: null,
    });
  });

  it("still reports co-organized events when the owned-events query fails", async () => {
    const client = decisionClient({
      owned: queryMock({ data: null, error: { message: "boom" } }),
      organized: queryMock({ data: [eventRow({ event_id: "e2" })], error: null }),
      roles: queryMock({ data: [{ event_id: "e2" }], error: null }),
    });
    const result = await loadEventDecisionNotifications(asClient(client), USER, NOW);
    expect(result).toHaveLength(1);
  });

  it("rejects when neither owned nor organized events can be read", async () => {
    const client = decisionClient({
      owned: queryMock({ data: null, error: { message: "boom" } }),
      roles: queryMock({ data: null, error: { message: "boom" } }),
    });
    await expect(loadEventDecisionNotifications(asClient(client), USER, NOW)).rejects.toThrow();
  });
});

describe("sortNotifications", () => {
  it("orders newest first with undated items last, without mutating the input", () => {
    const make = (id: string, createdAt: string | null) =>
      ({ id, createdAt }) as DerivedNotification;
    const input = [make("undated", null), make("old", "2026-01-01T00:00:00.000Z"), make("new", "2026-12-01T00:00:00.000Z")];
    expect(sortNotifications(input).map((n) => n.id)).toEqual(["new", "old", "undated"]);
    expect(input[0].id).toBe("undated");
  });
});

describe("loadDerivedNotifications", () => {
  function combinedClient(feedbackResult: { data: unknown; error: unknown }) {
    return supabaseMock({
      tables: {
        feedback: queryMock(feedbackResult),
        feedback_read_status: queryMock({ data: [], error: null }),
        projects: queryMock({ data: [{ id: "p1", project_name: "Robo Garden" }], error: null }),
        events: queryMock({ data: [eventRow()], error: null }),
        user_event_roles: queryMock({ data: [], error: null }),
        event_approval_logs: queryMock({ data: [], error: null }),
      },
      rpcResults: {
        my_project_ids: { data: ["p1"], error: null },
        get_event_rejection_reasons: { data: [], error: null },
      },
    });
  }

  it("combines both sources, newest first", async () => {
    const result = await loadDerivedNotifications(
      asClient(combinedClient({ data: [feedbackRow()], error: null })),
      USER,
      NOW
    );
    expect(result.map((n) => n.kind)).toEqual(["feedback_received", "event_decision"]);
  });

  it("keeps the working source when the other one fails", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await loadDerivedNotifications(
      asClient(combinedClient({ data: null, error: { message: "boom" } })),
      USER,
      NOW
    );
    expect(result.map((n) => n.kind)).toEqual(["event_decision"]);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
