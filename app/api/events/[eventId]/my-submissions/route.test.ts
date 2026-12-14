/** @jest-environment node */
import { GET } from "./route";

const mockGetUser = jest.fn();
const mockServiceFrom = jest.fn();
jest.mock("@/app/utils/supabase/server", () => ({
  createSupabaseClient: async () => ({ auth: { getUser: mockGetUser } }),
}));
jest.mock("@/lib/supabase/service", () => ({
  createSupabaseServiceClient: () => ({ from: mockServiceFrom }),
}));

const context = { params: Promise.resolve({ eventId: "event-1" }) };
const request = new Request("http://localhost/api/events/event-1/my-submissions");

function projectsQuery(result: { data: unknown; error: unknown }) {
  const filters: Array<[string, unknown]> = [];
  const query: Record<string, unknown> = {};
  query.select = jest.fn(() => query);
  query.eq = jest.fn((column: string, value: unknown) => {
    filters.push([column, value]);
    return query;
  });
  query.then = (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  mockServiceFrom.mockReturnValue(query);
  return { query, filters };
}

beforeEach(() => {
  mockGetUser.mockReset();
  mockServiceFrom.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("GET /api/events/[eventId]/my-submissions", () => {
  it("rejects signed-out callers", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await GET(request, context);
    expect(response.status).toBe(401);
    expect(mockServiceFrom).not.toHaveBeenCalled();
  });

  it("returns nothing for a user without an email, without querying", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: null } }, error: null });
    const response = await GET(request, context);
    expect(await response.json()).toEqual({ projects: [] });
    expect(mockServiceFrom).not.toHaveBeenCalled();
  });

  it("lists only submitted projects led by the caller in this event", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "lead@example.test" } }, error: null });
    const { filters } = projectsQuery({
      data: [
        { id: "p1", project_name: "Submitted", submitted: true },
        { id: "p2", project_name: "Draft", submitted: false },
        { id: "p3", project_name: "Legacy", submitted: null },
      ],
      error: null,
    });

    const response = await GET(request, context);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      projects: [
        { id: "p1", project_name: "Submitted" },
        { id: "p3", project_name: "Legacy" },
      ],
    });
    expect(mockServiceFrom).toHaveBeenCalledWith("projects");
    expect(filters).toEqual([
      ["event_id", "event-1"],
      ["lead_email", "lead@example.test"],
    ]);
  });

  it("returns an empty list when the caller leads nothing here", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "lead@example.test" } }, error: null });
    projectsQuery({ data: null, error: null });
    expect(await (await GET(request, context)).json()).toEqual({ projects: [] });
  });

  it("reports a failed lookup as a 500", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1", email: "lead@example.test" } }, error: null });
    projectsQuery({ data: null, error: { message: "boom" } });
    expect((await GET(request, context)).status).toBe(500);
  });
});
