import { render, screen } from "@testing-library/react";
import { EventRole } from "@/lib/types";
import { GalleryContent } from "./gallery-content";

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/lib/hooks/use-toast", () => ({
  useToast: () => ({ toast: jest.fn() }),
  toast: jest.fn(),
}));

// M12: the gallery passes the viewer's role through to the real ProjectBoard.
describe("GalleryContent empty state by role", () => {
  const originalFetch = global.fetch;
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ projects: [] }),
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("tells a judge that nothing has been submitted yet, with no Submit button", async () => {
    render(
      <GalleryContent eventId="ev-1" slug="ev" hasJoined isSignedIn userRole="judge" currentRole={EventRole.Judge} />
    );
    expect(
      await screen.findByRole("heading", { name: "No projects have been submitted yet" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/Join the event to submit/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /submit a project/i })).not.toBeInTheDocument();
  });

  it("falls back to the membership role when no view role is given", async () => {
    render(<GalleryContent eventId="ev-1" slug="ev" hasJoined isSignedIn userRole="mentor" />);
    expect(
      await screen.findByRole("heading", { name: "No projects have been submitted yet" })
    ).toBeInTheDocument();
  });

  it("keeps the participant copy for a participant", async () => {
    render(
      <GalleryContent eventId="ev-1" slug="ev" hasJoined isSignedIn userRole="participant" currentRole={EventRole.Participant} />
    );
    expect(await screen.findByRole("heading", { name: "No project yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Submit a project" })).toBeInTheDocument();
  });

  it("uses the role being viewed as when an organizer previews the participant view", async () => {
    render(
      <GalleryContent eventId="ev-1" slug="ev" hasJoined isSignedIn userRole="organizer" currentRole={EventRole.Participant} />
    );
    expect(await screen.findByRole("heading", { name: "No project yet" })).toBeInTheDocument();
  });

  it("keeps the join/submit copy for a signed-out visitor", async () => {
    render(<GalleryContent eventId="ev-1" slug="ev" hasJoined={false} isSignedIn={false} />);
    expect(
      await screen.findByText("Join the event to submit a project or create a project directly.")
    ).toBeInTheDocument();
  });
});
