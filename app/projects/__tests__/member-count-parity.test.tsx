import { render, screen, within } from "@testing-library/react";
import type { ProjectTeamMember } from "@/lib/types";
import PrivateProjectPage from "../[id]/page";
import PublicProjectPage from "../public/[id]/page";

// Audit M1: the private route showed "1 members" / "Team 1" to a mentor while
// the public route showed "2 members" / "Team 2" for the same project. Both
// routes must count the roster they list, via the shared team-display helpers.

type Row = Record<string, unknown>;

// Minimal PostgREST stand-in: every table is empty for these tests.
function emptyQuery() {
  const query = {
    select: () => query,
    eq: () => query,
    in: () => query,
    is: () => query,
    order: () => query,
    limit: () => query,
    overrideTypes: () => query,
    single: async () => ({ data: null, error: { message: "no rows" } }),
    maybeSingle: async () => ({ data: null, error: null }),
    then: (resolve: (value: { data: Row[]; count: number; error: null }) => unknown) =>
      Promise.resolve({ data: [], count: 0, error: null }).then(resolve),
  };
  return query;
}

jest.mock("@/lib/supabase", () => ({
  supabase: {
    from: () => emptyQuery(),
    auth: {
      getSession: async () => ({
        data: { session: { user: { id: "mentor-1", email: "mentor@example.com" } } },
      }),
    },
  },
}));
jest.mock("next/navigation", () => ({
  useParams: () => ({ id: "project-1" }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock("@/lib/hooks/use-admin", () => ({ useAdmin: () => false }));
jest.mock("@/features/projects/hooks/use-project-like", () => ({
  useProjectLike: () => ({ liked: false, count: 0, isLoading: false, error: null, toggleLike: jest.fn() }),
}));
jest.mock("@/lib/integrations/contextus", () => ({ createContextusProject: jest.fn() }));
jest.mock("@/components/projects/ProjectDescription", () => ({ ProjectDescription: () => null }));
jest.mock("@/components/project-scoring/default-scoring", () => ({ DefaultScoring: () => null }));
jest.mock("@/features/projects/components/displays/ProjectTimeline", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/features/projects/components/feedback/FeedbackDisplay", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/features/projects/components/feedback/GiveFeedbackDialog", () => ({
  GiveFeedbackDialog: () => null,
}));
jest.mock(
  "@/features/projects/components/management/project-dashboard/hooks/useQRCodeActions",
  () => ({ useQRCodeActions: () => ({ handleCopyQR: jest.fn(), handleDownloadQR: jest.fn() }) })
);

const member = (name: string, role: "lead" | "member"): ProjectTeamMember => ({
  id: name, display_name: name, avatar_url: null, affiliation: null, role,
});

// What a mentor (or any non-member) receives from either endpoint: the
// server-resolved roster, never lead_email / teammates.
function serveProject(team_members: ProjectTeamMember[]) {
  global.fetch = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      project: {
        id: "project-1",
        event_id: "event-1",
        project_name: "Alpha",
        project_description: "Description",
        lead_name: "Lead Person",
        submitted: true,
        team_members,
      },
    }),
  })) as unknown as typeof fetch;
}

const routes = [
  ["private", PrivateProjectPage],
  ["public", PublicProjectPage],
] as const;

describe.each(routes)("%s project route member count", (_name, Page) => {
  it.each([
    [[member("Lead Person", "lead")], "1 member", "Team1"],
    [[member("Lead Person", "lead"), member("Ada Builder", "member")], "2 members", "Team2"],
    [
      [member("Lead Person", "lead"), member("Ada Builder", "member"), member("Bo Coder", "member")],
      "3 members",
      "Team3",
    ],
    // The roster has not resolved anyone yet: a project still has its lead.
    [[], "1 member", "Team1"],
  ])("counts the listed roster (%#)", async (teamMembers, badge, tab) => {
    serveProject(teamMembers);
    render(<Page />);

    expect(await screen.findByText(badge)).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ members?$/, { selector: "*" })).toHaveTextContent(badge);
    const tabs = within(screen.getAllByRole("tablist")[0]).getAllByRole("tab");
    expect(tabs.map((item) => item.textContent)).toContain(tab);
  });
});
