import { findExistingEventProjects } from "./resumableDraft";

type Row = {
  id: string;
  event_id: string | null;
  contextus_project_id: string | null;
  submitted: boolean | null;
};

const row = (id: string, overrides: Partial<Row> = {}): Row => ({
  id,
  event_id: "event-1",
  contextus_project_id: null,
  submitted: false,
  ...overrides,
});

// Rows are given newest first, as the created_at-descending query returns them.
function client({
  ids = [] as string[],
  rpcError = null as unknown,
  rows = [] as Row[],
  queryError = null as unknown,
  throws = false,
} = {}) {
  const order = jest.fn(async () => ({ data: queryError ? null : rows, error: queryError }));
  const inFilter = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ in: inFilter }));
  const from = jest.fn(() => ({ select }));
  const rpc = jest.fn(async () => {
    if (throws) throw new Error("network down");
    return { data: rpcError ? null : ids, error: rpcError };
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { supabase: { rpc, from } as any, rpc, from, inFilter, order };
}

const NONE = { resumableDraftId: null, latestContextusId: null };

describe("findExistingEventProjects", () => {
  it("returns the caller's unsubmitted draft for the event", async () => {
    const { supabase, rpc, from, inFilter, order } = client({ ids: ["d1"], rows: [row("d1")] });
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual({
      resumableDraftId: "d1",
      latestContextusId: null,
    });
    expect(rpc).toHaveBeenCalledWith("my_project_ids", { p_event_id: "event-1" });
    expect(from).toHaveBeenCalledWith("projects");
    expect(inFilter).toHaveBeenCalledWith("id", ["d1"]);
    expect(order).toHaveBeenCalledWith("created_at", { ascending: false });
  });

  it("returns nothing, without querying projects, when the caller has no projects", async () => {
    const { supabase, from } = client({ ids: [] });
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual(NONE);
    expect(from).not.toHaveBeenCalled();
  });

  it("does not resume submitted projects, including legacy rows with a null flag", async () => {
    const { supabase } = client({
      ids: ["s1", "s2"],
      rows: [row("s1", { submitted: true }), row("s2", { submitted: null })],
    });
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual(NONE);
  });

  it("picks the newest draft and skips a newer submitted project", async () => {
    const { supabase } = client({
      ids: ["s1", "d2", "d1"],
      rows: [
        row("s1", { submitted: true, contextus_project_id: "ctx-s1" }),
        row("d2"),
        row("d1"),
      ],
    });
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual({
      resumableDraftId: "d2",
      latestContextusId: "ctx-s1",
    });
  });

  it("only considers event-less projects when there is no event", async () => {
    const { supabase, rpc } = client({
      ids: ["other", "loose"],
      rows: [row("other", { event_id: "event-9" }), row("loose", { event_id: null })],
    });
    await expect(findExistingEventProjects(supabase, null)).resolves.toEqual({
      resumableDraftId: "loose",
      latestContextusId: null,
    });
    expect(rpc).toHaveBeenCalledWith("my_project_ids", {});
  });

  it("ignores rows from another event even if the id lookup returned them", async () => {
    const { supabase } = client({ ids: ["other"], rows: [row("other", { event_id: "event-9" })] });
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual(NONE);
  });

  it.each([
    ["the membership lookup fails", { rpcError: { message: "denied" } }],
    ["the project query fails", { ids: ["d1"], queryError: { message: "boom" } }],
    ["the client throws", { throws: true }],
  ])("resolves to nothing found when %s, so a new project can still be started", async (_label, options) => {
    const { supabase } = client(options);
    await expect(findExistingEventProjects(supabase, "event-1")).resolves.toEqual(NONE);
  });
});
