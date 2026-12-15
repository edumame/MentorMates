/** @jest-environment node */

import { POST } from "./route";
import { createSupabaseClient } from "@/app/utils/supabase/server";
import { ONBOARDING_SKIP_STATUS } from "@/features/user/onboarding/metadata";
import { DISPLAY_NAME_MAX_LENGTH } from "@/features/user/onboarding/display-name";
import {
  FAMILIARITY_VALUES,
  GOAL_VALUES,
  INDUSTRY_VALUES,
  PLATFORM_ROLE_VALUES,
  ROLE_VALUES,
} from "@/features/user/onboarding/questions-data";

jest.mock("next/server", () => {
  class MockNextResponse {
    status: number;
    private readonly body: unknown;

    constructor(body: unknown, init?: ResponseInit) {
      this.status = init?.status ?? 200;
      this.body = body;
    }

    static json(body: unknown, init?: ResponseInit) {
      return new MockNextResponse(body, init);
    }

    async json() {
      return this.body;
    }
  }

  return { NextResponse: MockNextResponse };
});

jest.mock("@/app/utils/supabase/server", () => ({
  createSupabaseClient: jest.fn(),
}));

describe("POST /api/onboarding", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("accepts skipped onboarding payloads and persists them", async () => {
    const eq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq });

    (createSupabaseClient as jest.Mock).mockResolvedValue({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: {
            user: {
              id: "user-123",
            },
          },
          error: null,
        }),
      },
      from: jest.fn().mockReturnValue({
        update,
      }),
    });

    const response = await POST(
      new Request("https://mentormates.ai/api/onboarding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          version: 4,
          status: ONBOARDING_SKIP_STATUS,
          skippedAt: "2026-04-03T12:00:00.000Z",
        }),
      })
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ success: true });
    expect(update).toHaveBeenCalledWith({
      onboarding_metadata: {
        version: 4,
        status: ONBOARDING_SKIP_STATUS,
        skippedAt: "2026-04-03T12:00:00.000Z",
      },
    });
    expect(eq).toHaveBeenCalledWith("uid", "user-123");
  });

  describe("display name (L7)", () => {
    const completed = {
      version: 3,
      completedAt: "2026-04-03T12:00:00.000Z",
      answers: {
        familiarity: FAMILIARITY_VALUES[0],
        mainGoals: [GOAL_VALUES[0]],
        role: ROLE_VALUES[0],
        industries: [INDUSTRY_VALUES[0]],
        aiTools: [],
        nonAiTools: [],
        platformRole: PLATFORM_ROLE_VALUES[0],
      },
    };

    function mockClient(user: { id: string } | null = { id: "user-123" }) {
      const eq = jest.fn().mockResolvedValue({ error: null });
      const update = jest.fn().mockReturnValue({ eq });
      (createSupabaseClient as jest.Mock).mockResolvedValue({
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }) },
        from: jest.fn().mockReturnValue({ update }),
      });
      return { update, eq };
    }

    const post = (body: unknown) =>
      POST(
        new Request("https://mentormates.ai/api/onboarding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      );

    it("saves a trimmed display name next to the answers, for the signed-in user only", async () => {
      const { update, eq } = mockClient();
      const response = await post({ ...completed, displayName: "  Ada Lovelace " });

      expect(response.status).toBe(200);
      expect(update).toHaveBeenCalledWith({
        onboarding_metadata: completed,
        display_name: "Ada Lovelace",
      });
      expect(eq).toHaveBeenCalledWith("uid", "user-123");
    });

    it("keeps the name out of the stored answers even if a client nests it there", async () => {
      const { update } = mockClient();
      await post({ ...completed, answers: { ...completed.answers, displayName: "Ada" } });
      expect(update).toHaveBeenCalledWith({ onboarding_metadata: completed });
    });

    it("leaves display_name untouched when no name is sent", async () => {
      const { update } = mockClient();
      const response = await post(completed);
      expect(response.status).toBe(200);
      expect(update).toHaveBeenCalledWith({ onboarding_metadata: completed });
    });

    it("saves a name sent with a skip", async () => {
      const { update } = mockClient();
      const skip = {
        version: 4,
        status: ONBOARDING_SKIP_STATUS,
        skippedAt: "2026-04-03T12:00:00.000Z",
      };
      await post({ ...skip, displayName: "Ada" });
      expect(update).toHaveBeenCalledWith({ onboarding_metadata: skip, display_name: "Ada" });
    });

    it.each([
      ["blank", "   "],
      ["empty", ""],
      ["too long", "a".repeat(DISPLAY_NAME_MAX_LENGTH + 1)],
      ["not a string", 42],
      ["null", null],
    ])("rejects a %s display name without saving anything", async (_name, displayName) => {
      const { update } = mockClient();
      const response = await post({ ...completed, displayName });
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({ error: "Invalid display name" });
      expect(update).not.toHaveBeenCalled();
    });

    it("rejects unauthenticated requests before reading the name", async () => {
      const { update } = mockClient(null);
      const response = await post({ ...completed, displayName: "Ada" });
      expect(response.status).toBe(401);
      expect(update).not.toHaveBeenCalled();
    });
  });
});
