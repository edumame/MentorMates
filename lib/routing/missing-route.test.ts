import fs from "node:fs";
import path from "node:path";
import {
  getMissingRouteTarget,
  isDocumentRequest,
  isMissingRoute,
  NOT_FOUND_REWRITE_PATH,
} from "./missing-route";
import { getProjectRouteAccess } from "@/lib/projects/route-access";

jest.mock("@/lib/projects/route-access", () => ({
  getProjectRouteAccess: jest.fn(),
}));

const UUID = "11111111-1111-4111-8111-111111111111";

describe("getMissingRouteTarget", () => {
  it.each([
    ["/events/not-a-real-event", { kind: "event", param: "not-a-real-event" }],
    ["/events/hack-night/overview", { kind: "event", param: "hack-night" }],
    ["/events/hack-night/accept", { kind: "event", param: "hack-night" }],
    ["/events/caf%C3%A9/", { kind: "event", param: "café" }],
    ["/events/%E0%A4%A", { kind: "event", param: "%E0%A4%A" }],
    [`/projects/public/${UUID}`, { kind: "publicProject", id: UUID }],
    [`/projects/public/${UUID}/`, { kind: "publicProject", id: UUID }],
    ["/certificate/nope", { kind: "certificate", id: "nope" }],
  ])("checks %s", (pathname, target) => {
    expect(getMissingRouteTarget(pathname)).toEqual(target);
  });

  it.each([
    "/",
    "/events",
    "/events/",
    "/events/new",
    "/events/new/anything",
    "/events/submit",
    "/events/old-slug/accept-judge",
    "/events/old-slug/accept-participant/",
    "/events/old-slug/accept-organizer",
    "/projects",
    "/projects/public",
    `/projects/${UUID}`,
    `/projects/public/${UUID}/extra`,
    "/certificate",
    `/certificate/${UUID}/extra`,
    `/api/projects/${UUID}`,
  ])("leaves %s alone", (pathname) => {
    expect(getMissingRouteTarget(pathname)).toBeNull();
  });
});

describe("isDocumentRequest", () => {
  const headers = (values: Record<string, string> = {}) => new Headers(values);

  it("accepts plain GET and HEAD document loads", () => {
    expect(isDocumentRequest("GET", headers())).toBe(true);
    expect(isDocumentRequest("HEAD", headers())).toBe(true);
  });

  it.each([
    ["POST", {}],
    ["GET", { rsc: "1" }],
    ["GET", { "next-router-prefetch": "1" }],
  ])("skips %s %p", (method, values) => {
    expect(isDocumentRequest(method, headers(values))).toBe(false);
  });
});

describe("isMissingRoute", () => {
  type Result = { data: unknown; error: unknown };

  function eventClient(results: Partial<Record<"event_id" | "slug", Result>>) {
    const lookups: Array<[string, string]> = [];
    const client = {
      auth: {},
      from: (table: string) => {
        expect(table).toBe("events");
        return {
          select: () => ({
            eq: (column: "event_id" | "slug", value: string) => ({
              maybeSingle: async () => {
                lookups.push([column, value]);
                return results[column] ?? { data: null, error: null };
              },
            }),
          }),
        };
      },
    };
    return { client: client as never, lookups };
  }

  beforeEach(() => jest.clearAllMocks());

  it("reports an unknown event slug as missing", async () => {
    const { client, lookups } = eventClient({});
    await expect(isMissingRoute(client, { kind: "event", param: "nope" })).resolves.toBe(true);
    expect(lookups).toEqual([["slug", "nope"]]);
  });

  it("finds an event by id before trying the slug", async () => {
    const { client, lookups } = eventClient({ event_id: { data: { event_id: UUID }, error: null } });
    await expect(isMissingRoute(client, { kind: "event", param: UUID })).resolves.toBe(false);
    expect(lookups).toEqual([["event_id", UUID]]);
  });

  it("finds an event by slug", async () => {
    const { client } = eventClient({ slug: { data: { event_id: UUID }, error: null } });
    await expect(isMissingRoute(client, { kind: "event", param: "hack-night" })).resolves.toBe(false);
  });

  it("fails open when the event lookup errors", async () => {
    const { client } = eventClient({ slug: { data: null, error: { message: "timeout" } } });
    await expect(isMissingRoute(client, { kind: "event", param: "hack-night" })).resolves.toBe(false);
  });

  it("fails open when the lookup throws", async () => {
    const client = { auth: {}, from: () => { throw new Error("network"); } } as never;
    await expect(isMissingRoute(client, { kind: "event", param: "hack-night" })).resolves.toBe(false);
    (getProjectRouteAccess as jest.Mock).mockRejectedValue(new Error("network"));
    await expect(isMissingRoute(client, { kind: "certificate", id: UUID })).resolves.toBe(false);
  });

  // access -> [public project page missing?, certificate missing?]
  it.each([
    ["public", false, false],
    ["member", true, false],
    ["none", true, true],
    ["unknown", false, false],
  ])("maps %s project access to the right pages", async (access, publicMissing, certificateMissing) => {
    (getProjectRouteAccess as jest.Mock).mockResolvedValue(access);
    const client = {} as never;
    await expect(isMissingRoute(client, { kind: "publicProject", id: UUID })).resolves.toBe(publicMissing);
    await expect(isMissingRoute(client, { kind: "certificate", id: UUID })).resolves.toBe(certificateMissing);
    expect(getProjectRouteAccess).toHaveBeenCalledWith(client, UUID);
  });
});

it("keeps the not-found rewrite path unrouted", () => {
  const firstSegment = NOT_FOUND_REWRITE_PATH.split("/")[1];
  expect(fs.existsSync(path.join(process.cwd(), "app", firstSegment))).toBe(false);
});
