/**
 * @jest-environment node
 */
import { createSupabaseClient } from "@/app/utils/supabase/server";
import { generateMetadata } from "./layout";

jest.mock("@/app/utils/supabase/server", () => ({ createSupabaseClient: jest.fn() }));

function serve(project: Record<string, unknown> | null) {
  (createSupabaseClient as jest.Mock).mockResolvedValue({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: table === "projects" ? project : { event_name: "Hack Night" },
            error: null,
          }),
        }),
      }),
    }),
  });
}

const metadataFor = () => generateMetadata({ params: Promise.resolve({ id: "project-1" }) });

describe("public project link preview", () => {
  it("describes the project in plain text, not raw Markdown (audit M10)", async () => {
    serve({
      project_name: "Alpha",
      project_description: `# Heading\nA **bold** description with [link](https://example.com). ${"x".repeat(300)}`,
      cover_image_url: null,
      event_id: "event-1",
    });

    const metadata = await metadataFor();

    expect(metadata.title).toEqual({ absolute: "Alpha — Hack Night" });
    expect(metadata.description).toMatch(/^Heading A bold description with link\. x+$/);
    expect(metadata.description).toHaveLength(200);
    expect(metadata.openGraph?.description).toBe(metadata.description);
  });

  it.each([null, "", "![](cover.png)"])(
    "falls back to the generic description when %p has no text",
    async (project_description) => {
      serve({ project_name: "Alpha", project_description, cover_image_url: null, event_id: null });
      expect((await metadataFor()).description).toBe("Explore hackathon projects on MentorMates.");
    }
  );

  it("uses generic metadata for a project the viewer cannot read", async () => {
    serve(null);
    expect(await metadataFor()).toEqual({
      title: { absolute: "Project — MentorMates" },
      description: "Explore hackathon projects on MentorMates.",
    });
  });
});
