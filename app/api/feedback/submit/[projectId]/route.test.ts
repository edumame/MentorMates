/** @jest-environment node */
import { createSupabaseClient } from "@/app/utils/supabase/server";
import { queryMock, supabaseMock } from "@/lib/testing/supabase-query-mock";
import { POST } from "./route";

jest.mock("@/app/utils/supabase/server", () => ({ createSupabaseClient: jest.fn() }));
jest.mock("openai", () => jest.fn());

const PROJECT = "44444444-4444-4444-8444-444444444444";

type MyProjectIds = { data: unknown; error: unknown };
let client: ReturnType<typeof supabaseMock>;

function setup({ user = null as null | { id: string; user_metadata?: Record<string, unknown> }, project = { id: PROJECT, event_id: "evt-1" } as unknown, insertError = null as unknown, myProjectIds = { data: [], error: null } as MyProjectIds } = {}) {
  const feedback = queryMock({ data: null, error: insertError });
  client = supabaseMock({
    user,
    tables: { projects: queryMock({ data: project, error: null }), feedback },
    rpcResults: { my_project_ids: myProjectIds },
  });
  (createSupabaseClient as jest.Mock).mockResolvedValue(client);
  return feedback;
}

const submit = (body: unknown, projectId = PROJECT) =>
  POST(new Request(`http://localhost/api/feedback/submit/${projectId}`, {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ projectId }) });

describe("POST /api/feedback/submit/[projectId] (MENT-001)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("ignores client-supplied authorship, project and event for anonymous callers", async () => {
    const feedback = setup();
    const res = await submit({
      feedback_text: "Nice work",
      mentor_id: "victim-mentor",
      mentor_name: "Spoofed",
      mentor_email: "victim@example.test",
      project_id: "other-project",
      event_id: "other-event",
    });
    expect(res.status).toBe(200);
    const [rows] = feedback.insert.mock.calls[0];
    expect(rows[0]).toEqual(expect.objectContaining({
      feedback_text: "Nice work", project_id: PROJECT, event_id: "evt-1", mentor_id: null, mentor_name: null,
    }));
    expect(rows[0]).not.toHaveProperty("mentor_email");
  });

  it("attributes signed-in feedback to the caller only", async () => {
    const feedback = setup({ user: { id: "me", user_metadata: { full_name: "Me" } } });
    await submit({ feedback_text: "Nice", mentor_id: "victim-mentor" });
    expect(feedback.insert.mock.calls[0][0][0]).toEqual(expect.objectContaining({ mentor_id: "me", mentor_name: "Me" }));
  });

  it("returns 400 for invalid bodies instead of 500", async () => {
    setup();
    expect((await submit("not json")).status).toBe(400);
    expect((await submit({ feedback_text: "" })).status).toBe(400);
  });

  it("returns 404 when the project is not visible", async () => {
    setup({ project: null });
    expect((await submit({ feedback_text: "Hi" })).status).toBe(404);
  });

  it("maps an RLS refusal to 403", async () => {
    setup({ insertError: { code: "42501" } });
    expect((await submit({ feedback_text: "Hi" })).status).toBe(403);
  });

  it("rejects malformed project ids", async () => {
    setup();
    expect((await submit({ feedback_text: "Hi" }, "nope")).status).toBe(400);
  });

  describe("self-feedback", () => {
    const me = { id: "me", user_metadata: { full_name: "Me" } };

    it("rejects feedback from the project's lead or teammates", async () => {
      const feedback = setup({ user: me, myProjectIds: { data: [PROJECT, "other"], error: null } });
      const res = await submit({ feedback_text: "We are great" });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "You cannot give feedback on your own project" });
      expect(client.rpc).toHaveBeenCalledWith("my_project_ids", { p_event_id: "evt-1" });
      expect(feedback.insert).not.toHaveBeenCalled();
    });

    it("recognises membership on projects without an event", async () => {
      const feedback = setup({
        user: me,
        project: { id: PROJECT, event_id: null },
        myProjectIds: { data: [{ my_project_ids: PROJECT }], error: null },
      });
      expect((await submit({ feedback_text: "Hi" })).status).toBe(403);
      expect(client.rpc).toHaveBeenCalledWith("my_project_ids", {});
      expect(feedback.insert).not.toHaveBeenCalled();
    });

    it("accepts feedback from signed-in users who are on other teams only", async () => {
      const feedback = setup({ user: me, myProjectIds: { data: ["other"], error: null } });
      expect((await submit({ feedback_text: "Nice" })).status).toBe(200);
      expect(feedback.insert).toHaveBeenCalledTimes(1);
    });

    it("refuses rather than inserts when the membership lookup fails", async () => {
      const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
      const feedback = setup({ user: me, myProjectIds: { data: null, error: { code: "XX000" } } });
      expect((await submit({ feedback_text: "Hi" })).status).toBe(500);
      expect(feedback.insert).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it("does not look up membership for anonymous callers", async () => {
      const feedback = setup();
      expect((await submit({ feedback_text: "Hi" })).status).toBe(200);
      expect(client.rpc).not.toHaveBeenCalled();
      expect(feedback.insert).toHaveBeenCalledTimes(1);
    });
  });
});
