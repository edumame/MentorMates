import { fireEvent, render, screen } from "@testing-library/react";
import { supabase } from "@/lib/supabase";
import { EventRole } from "@/lib/types";
import { EventPageClientWrapper } from "./event-page-client-wrapper";

let mockPathname = "/events/e1/overview";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));
jest.mock("@/lib/supabase", () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
jest.mock("@/lib/hooks/use-toast", () => ({ useToast: () => ({ toast: jest.fn() }) }));
jest.mock("./organizer-edit-overview", () => ({ OrganizerEditOverview: () => <div>organizer dashboard</div> }));
jest.mock("./event-page-header", () => ({ EventPageHeader: () => <div>header</div> }));
jest.mock("./ActiveRoleContext", () => ({ useActiveRole: () => ({ activeRole: null, setActiveRole: jest.fn() }) }));

const renderWrapper = (userRole: EventRole) =>
  render(
    <EventPageClientWrapper
      userRole={userRole}
      eventId="e1"
      eventName="E"
      eventBlurb=""
      eventDate=""
      location=""
      displayEventId="e1"
      hasJoined
      paid={false}
      eventType={["Hackathon"]}
      tabsAndContent={<div>route content</div>}
    />
  );

describe("EventPageClientWrapper", () => {
  it("shows the organizer dashboard without a cancel-registration action (EVT-ORG-001)", () => {
    mockPathname = "/events/e1/overview";
    renderWrapper(EventRole.Organizer);
    expect(screen.getByText("organizer dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
  });

  it("renders the voting route content for organizers (JUDGE-018)", () => {
    mockPathname = "/events/e1/voting";
    renderWrapper(EventRole.Organizer);
    expect(screen.getByText("route content")).toBeInTheDocument();
    expect(screen.queryByText("organizer dashboard")).not.toBeInTheDocument();
  });

  it("offers cancel registration to participants", () => {
    mockPathname = "/events/e1/overview";
    renderWrapper(EventRole.Participant);
    expect(screen.getByText("Cancel registration")).toBeInTheDocument();
  });

  describe("cancel registration with a submitted project", () => {
    const realFetch = global.fetch;
    const fetchMock = jest.fn();
    const respond = (body: unknown, ok = true) =>
      fetchMock.mockResolvedValue({ ok, json: async () => body } as Response);
    const openDialog = () => fireEvent.click(screen.getByText("Cancel registration"));

    beforeEach(() => {
      fetchMock.mockReset();
      global.fetch = fetchMock;
      (supabase.from as jest.Mock).mockClear();
      mockPathname = "/events/e1/overview";
    });
    afterAll(() => {
      global.fetch = realFetch;
    });

    it("blocks a lead whose project is submitted and points them to it", async () => {
      respond({ projects: [{ id: "p1", project_name: "Relief Map" }] });
      renderWrapper(EventRole.Participant);

      openDialog();

      expect(await screen.findByText("Your project is still in this event")).toBeInTheDocument();
      expect(screen.getByText(/You lead “Relief Map”, which is submitted/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Open project" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Yes, cancel registration" })).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith("/api/events/e1/my-submissions", { cache: "no-store" });
      expect(supabase.from).not.toHaveBeenCalled();
    });

    it("names every submitted project and falls back for an unnamed one", async () => {
      respond({ projects: [{ id: "p1", project_name: "A" }, { id: "p2", project_name: " " }] });
      renderWrapper(EventRole.Participant);

      openDialog();

      expect(await screen.findByText(/You lead “A” and “Untitled project”, which are submitted/)).toBeInTheDocument();
    });

    it("shows the normal confirmation when the participant leads no submitted project", async () => {
      respond({ projects: [] });
      renderWrapper(EventRole.Participant);

      openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
      expect(screen.queryByText("Your project is still in this event")).not.toBeInTheDocument();
    });

    it.each([
      ["the check returns an error", () => respond({ error: "nope" }, false)],
      ["the check cannot be reached", () => fetchMock.mockRejectedValue(new Error("offline"))],
    ])("still allows cancelling when %s", async (_name, arrange) => {
      arrange();
      renderWrapper(EventRole.Participant);

      openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
    });

    it("does not look up projects for judges and mentors", async () => {
      renderWrapper(EventRole.Judge);

      openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
