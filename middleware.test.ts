/**
 * @jest-environment node
 */

import { NextRequest, NextResponse } from "next/server";
import {
  createMiddlewareReadClient,
  updateSession,
} from "@/app/utils/supabase/middleware";
import { isMissingRoute, NOT_FOUND_REWRITE_PATH } from "@/lib/routing/missing-route";
import { REQUEST_PATHNAME_HEADER } from "@/lib/events/navigation";
import { middleware } from "./middleware";

jest.mock("@/app/utils/supabase/middleware", () => ({
  createMiddlewareReadClient: jest.fn(() => ({ client: "read-only" })),
  updateSession: jest.fn(),
}));

// The lookups themselves are covered in lib/routing/missing-route.test.ts.
jest.mock("@/lib/routing/missing-route", () => ({
  ...jest.requireActual("@/lib/routing/missing-route"),
  isMissingRoute: jest.fn(),
}));

describe("middleware", () => {
  it("tells server components which path was requested", async () => {
    (updateSession as jest.Mock).mockResolvedValue(NextResponse.next());

    await middleware(
      new NextRequest(
        "https://mentormates.ai/events/old-slug/accept-judge?email=a%40b.co",
        // A client-supplied value must not survive.
        { headers: { [REQUEST_PATHNAME_HEADER]: "/spoofed" } }
      )
    );

    const forwarded = (updateSession as jest.Mock).mock.calls[0][0] as NextRequest;
    expect(forwarded.headers.get(REQUEST_PATHNAME_HEADER)).toBe(
      "/events/old-slug/accept-judge"
    );
  });
});

describe("middleware 404s for missing records (audit M16)", () => {
  const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
  const REWRITE_HEADER = "x-middleware-rewrite";

  function sessionResponse() {
    const response = NextResponse.next();
    response.cookies.set("sb-ref-auth-token", "refreshed");
    return response;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    (updateSession as jest.Mock).mockResolvedValue(sessionResponse());
  });

  it.each([
    ["/events/not-a-real-event", { kind: "event", param: "not-a-real-event" }],
    ["/events/not-a-real-event/overview?tab=1", { kind: "event", param: "not-a-real-event" }],
    [`/projects/public/${PROJECT_ID}`, { kind: "publicProject", id: PROJECT_ID }],
    [`/certificate/${PROJECT_ID}?m=abc`, { kind: "certificate", id: PROJECT_ID }],
  ])("rewrites the missing %s to the not-found page and keeps session cookies", async (path, target) => {
    (isMissingRoute as jest.Mock).mockResolvedValue(true);
    const request = new NextRequest(`https://mentormates.ai${path}`);

    const response = await middleware(request);

    expect(createMiddlewareReadClient).toHaveBeenCalledWith(request);
    expect(isMissingRoute).toHaveBeenCalledWith({ client: "read-only" }, target);
    expect(response.headers.get(REWRITE_HEADER)).toBe(
      `https://mentormates.ai${NOT_FOUND_REWRITE_PATH}`
    );
    expect(response.cookies.get("sb-ref-auth-token")?.value).toBe("refreshed");
  });

  it("passes an existing record through untouched", async () => {
    (isMissingRoute as jest.Mock).mockResolvedValue(false);
    const session = sessionResponse();
    (updateSession as jest.Mock).mockResolvedValue(session);

    const response = await middleware(new NextRequest("https://mentormates.ai/events/hack-night"));

    expect(response).toBe(session);
    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
  });

  it.each([
    ["an invite acceptance link", "/events/old-slug/accept-judge", {}],
    ["the event wizard", "/events/new", {}],
    ["the events list", "/events", {}],
    ["the private project route", `/projects/${PROJECT_ID}`, {}],
    ["a client-side navigation", "/events/not-a-real-event", { rsc: "1" }],
    ["a link prefetch", "/events/not-a-real-event", { "next-router-prefetch": "1" }],
  ])("does no existence lookup for %s", async (_label, path, headers) => {
    (isMissingRoute as jest.Mock).mockResolvedValue(true);

    const response = await middleware(new NextRequest(`https://mentormates.ai${path}`, { headers }));

    expect(isMissingRoute).not.toHaveBeenCalled();
    expect(response.headers.get(REWRITE_HEADER)).toBeNull();
  });

  it("does no existence lookup for non-GET requests", async () => {
    (isMissingRoute as jest.Mock).mockResolvedValue(true);

    await middleware(new NextRequest("https://mentormates.ai/events/not-a-real-event", { method: "POST" }));

    expect(isMissingRoute).not.toHaveBeenCalled();
  });
});
