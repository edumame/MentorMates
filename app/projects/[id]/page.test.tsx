import { fireEvent, render, screen } from "@testing-library/react";
import { supabase } from "@/lib/supabase";
import ProjectPage from "./page";

const push = jest.fn();

jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "project-1" }),
  useRouter: () => ({ push }),
}));

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { user: { email: "lead@example.com" } } },
      }),
    },
  },
}));

jest.mock("@/lib/hooks/use-admin", () => ({ useAdmin: () => false }));
jest.mock("@/features/projects/hooks/use-project-like", () => ({
  useProjectLike: () => ({
    liked: false,
    count: 0,
    isLoading: false,
    error: null,
    toggleLike: jest.fn(),
  }),
}));
jest.mock("@/lib/integrations/contextus", () => ({
  createContextusProject: jest.fn(),
}));
jest.mock("@/components/projects/ProjectDescription", () => ({
  ProjectDescription: () => null,
}));
jest.mock("@/features/projects/components/displays/ProjectTimeline", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/features/projects/components/feedback/FeedbackDisplay", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  "@/features/projects/components/feedback/GiveFeedbackDialog",
  () => ({ GiveFeedbackDialog: () => null })
);

describe("ProjectPage draft banner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        project: {
          id: "project-1",
          project_name: "Draft project",
          lead_name: "Lead",
          lead_email: "lead@example.com",
          project_description: "Draft",
          teammates: [],
          submitted: false,
          event_id: "event-1",
        },
      }),
    })) as unknown as typeof fetch;
  });

  it("sends Submit to event through the edit form instead of posting directly", async () => {
    render(<ProjectPage />);

    fireEvent.click(
      await screen.findByRole("button", { name: "Submit to event" }),
    );

    expect(push).toHaveBeenCalledWith("/projects/project-1/edit");
    expect(global.fetch).not.toHaveBeenCalledWith(
      "/api/projects/submit",
      expect.anything(),
    );
  });
});

describe("ProjectPage feedback call to action (parity with /projects/public/[id])", () => {
  const signInAs = (email: string) =>
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: "viewer-1", email } } },
    });
  // Team emails are only in the payload for team members, organizers and admins.
  const loadProject = (team: { lead_email?: string; teammates?: string[] }) => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        project: {
          id: "project-1",
          project_name: "Alpha",
          lead_name: "Lead",
          project_description: "Description",
          submitted: true,
          event_id: "event-1",
          team_members: [
            { id: "lead-1", display_name: "Lead", avatar_url: null, affiliation: null, role: "lead" },
          ],
          ...team,
        },
      }),
    })) as unknown as typeof fetch;
  };
  const openFeedbackTab = async () => {
    fireEvent.mouseDown(await screen.findByRole("tab", { name: /^Feedback/ }));
    await screen.findByText("Project Feedback");
  };

  beforeEach(() => jest.clearAllMocks());
  afterAll(() => signInAs("lead@example.com"));

  it.each([
    ["lead", "lead@example.com"],
    ["teammate", "Mate@Example.com"],
  ])("hides give-feedback from the project's %s", async (_role, email) => {
    signInAs(email);
    loadProject({ lead_email: "lead@example.com", teammates: ["mate@example.com"] });
    render(<ProjectPage />);
    await openFeedbackTab();

    expect(screen.getByText("Feedback from mentors and judges will appear here.")).toBeInTheDocument();
    expect(screen.queryByText("Share Your Feedback")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /give feedback/i })).not.toBeInTheDocument();
  });

  it("keeps give-feedback for signed-in viewers who are not on the team", async () => {
    signInAs("visitor@example.com");
    loadProject({});
    render(<ProjectPage />);
    await openFeedbackTab();

    expect(screen.getByText("Share Your Feedback")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /give feedback/i }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Feedback from mentors and judges will appear here.")).not.toBeInTheDocument();
  });
});
