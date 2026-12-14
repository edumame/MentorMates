import { canViewEventProjects, getProjectRouteAccess } from "./route-access";

type Row = Record<string, unknown>;
type Tables = Record<string, { rows?: Row[]; error?: { message: string } }>;

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const EVENT_ID = "event-1";
const USER_ID = "user-1";

// Minimal PostgREST stand-in: applies .eq filters to the rows in `tables`.
function clientFor(tables: Tables, userId: string | null = null) {
  const queried: string[] = [];
  const getUser = jest.fn(async () => ({ data: { user: userId ? { id: userId } : null } }));
  const client = {
    auth: { getUser },
    from: (table: string) => {
      queried.push(table);
      let rows = tables[table]?.rows ?? [];
      const error = tables[table]?.error ?? null;
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          rows = rows.filter((row) => row[column] === value);
          return query;
        },
        limit: () => query,
        maybeSingle: async () => ({ data: error ? null : rows[0] ?? null, error }),
        then: (resolve: (value: { data: Row[] | null; error: typeof error }) => unknown) =>
          Promise.resolve({ data: error ? null : rows, error }).then(resolve),
      };
      return query;
    },
  };
  return { client: client as never, queried, getUser };
}

const project = (overrides: Row = {}) => ({
  id: PROJECT_ID, event_id: EVENT_ID, submitted: true, ...overrides,
});
const event = (visibility: string) => ({ event_id: EVENT_ID, visibility });
const role = { event_id: EVENT_ID, user_id: USER_ID, role: "participant" };

describe("getProjectRouteAccess", () => {
  it.each(["", "not-a-uuid", "123", `${PROJECT_ID}x`])(
    "treats the malformed id %p as missing without querying",
    async (id) => {
      const { client, queried } = clientFor({ projects: { rows: [project()] } });
      await expect(getProjectRouteAccess(client, id)).resolves.toBe("none");
      expect(queried).toEqual([]);
    }
  );

  it("is none when no readable project has the id", async () => {
    const { client } = clientFor({ projects: { rows: [] } }, USER_ID);
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("none");
  });

  it("is unknown when the project lookup fails", async () => {
    const { client } = clientFor({ projects: { error: { message: "timeout" } } });
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("unknown");
  });

  it("is public for a submitted project in a public event, signed out", async () => {
    const { client, getUser } = clientFor({
      projects: { rows: [project()] },
      events: { rows: [event("public")] },
    });
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("public");
    expect(getUser).not.toHaveBeenCalled();
  });

  it("is public for a submitted project whose event was deleted", async () => {
    const { client, queried } = clientFor({ projects: { rows: [project({ event_id: null })] } });
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("public");
    expect(queried).toEqual(["projects"]);
  });

  it("is public for a member of the project's private event", async () => {
    const { client } = clientFor(
      {
        projects: { rows: [project()] },
        events: { rows: [event("private")] },
        user_event_roles: { rows: [role] },
      },
      USER_ID
    );
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("public");
  });

  it("is none for a signed-out viewer of a private event's project", async () => {
    const { client } = clientFor({
      projects: { rows: [project()] },
      events: { rows: [event("private")] },
    });
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("none");
  });

  it("is member for a signed-in viewer who can read a private event's project without an event role", async () => {
    const { client } = clientFor(
      { projects: { rows: [project()] }, events: { rows: [event("private")] } },
      USER_ID
    );
    await expect(getProjectRouteAccess(client, PROJECT_ID)).resolves.toBe("member");
  });

  it.each([false, null])("never calls an unsubmitted (%p) project public", async (submitted) => {
    const tables = {
      projects: { rows: [project({ submitted })] },
      events: { rows: [event("public")] },
    };
    await expect(getProjectRouteAccess(clientFor(tables).client, PROJECT_ID)).resolves.toBe("none");
    await expect(getProjectRouteAccess(clientFor(tables, USER_ID).client, PROJECT_ID)).resolves.toBe("member");
  });
});

describe("canViewEventProjects", () => {
  it.each([null, undefined, ""])("rejects the missing event id %p", async (eventId) => {
    await expect(canViewEventProjects(clientFor({}).client, eventId)).resolves.toBe(false);
  });

  it("rejects an unreadable event and a failed event lookup", async () => {
    await expect(canViewEventProjects(clientFor({ events: { rows: [] } }).client, EVENT_ID)).resolves.toBe(false);
    await expect(
      canViewEventProjects(clientFor({ events: { error: { message: "timeout" } } }).client, EVENT_ID)
    ).resolves.toBe(false);
  });

  it("rejects a private event when the role lookup fails", async () => {
    const { client } = clientFor(
      { events: { rows: [event("private")] }, user_event_roles: { error: { message: "timeout" } } },
      USER_ID
    );
    await expect(canViewEventProjects(client, EVENT_ID)).resolves.toBe(false);
  });
});
