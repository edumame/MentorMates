import { render, screen } from "@testing-library/react";
import { EventPageContent } from "@/components/events/event-page-content";
import { EventRole, type EventDetails } from "@/lib/types";

jest.mock("react-markdown", () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <div>{children}</div>,
}));
jest.mock("@/components/markdown/plugins", () => ({ markdownRehypePlugins: [], markdownRemarkPlugins: [] }));
jest.mock("@/components/markdown/custom-components", () => ({ customMarkdownComponents: {} }));
jest.mock("@/features/user/dashboards/dashboard/judge-dashboard", () => ({ JudgeDashboard: () => null }));
jest.mock("@/features/projects/components/displays/cover-image-with-fallback", () => ({
  CoverImageWithFallback: () => null,
}));
jest.mock("@/features/events/mentor-bookings/EventMentorshipSection", () => ({
  EventMentorshipSection: () => null,
}));
jest.mock("@/components/events/ActiveRoleContext", () => ({
  useActiveRole: () => ({ activeRole: "participant" }),
}));

const event = { event_id: "e1", event_name: "E", event_description: "", rules: [] } as unknown as EventDetails;

// L5: the header owns the single "Submit Project" action; the overview body
// must not repeat it (it used to add "Submit Project" and "Submit Your Project").
describe("EventPageContent submit actions (L5)", () => {
  it.each([
    ["no project yet", []],
    [
      "an existing draft",
      [
        {
          id: "p1",
          project_name: "Relief Map",
          project_description: null,
          cover_image_url: null,
          submitted: false,
          submitted_at: null,
          created_at: null,
        },
      ],
    ],
  ])("renders no link to the submission form for a joined participant with %s", (_name, userProjects) => {
    render(
      <EventPageContent event={event} tracks={[]} hasJoined userRole={EventRole.Participant} userProjects={userProjects} />
    );

    expect(screen.queryByText("Submit Your Project")).not.toBeInTheDocument();
    expect(screen.queryByText("Create Project")).not.toBeInTheDocument();
    const submitLinks = screen
      .queryAllByRole("link")
      .filter((link) => link.getAttribute("href")?.startsWith("/projects/submit"));
    expect(submitLinks).toHaveLength(0);
  });
});
