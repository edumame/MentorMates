import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

// "Cancel registration" lives in the banner's role menu (L11), so it is only
// in the DOM once that menu is open.
const openRoleMenu = async () => {
  await userEvent.click(screen.getAllByRole("button", { name: /^View as / })[0]);
  await screen.findByText("Switch Dashboard View");
};
const clickCancelRegistration = async () => {
  await openRoleMenu();
  await userEvent.click(screen.getByRole("menuitem", { name: "Cancel registration" }));
};

describe("EventPageClientWrapper", () => {
  it("shows the organizer dashboard without a cancel-registration action (EVT-ORG-001)", async () => {
    mockPathname = "/events/e1/overview";
    renderWrapper(EventRole.Organizer);
    expect(screen.getByText("organizer dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();

    await openRoleMenu();
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
  });

  it("renders the voting route content for organizers (JUDGE-018)", () => {
    mockPathname = "/events/e1/voting";
    renderWrapper(EventRole.Organizer);
    expect(screen.getByText("route content")).toBeInTheDocument();
    expect(screen.queryByText("organizer dashboard")).not.toBeInTheDocument();
  });

  it("offers cancel registration to participants from the role menu, not as a banner link", async () => {
    mockPathname = "/events/e1/overview";
    renderWrapper(EventRole.Participant);
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();

    await openRoleMenu();
    expect(screen.getByRole("menuitem", { name: "Cancel registration" })).toBeInTheDocument();
  });

  it("offers mentors, who have no role menu, a plain cancel button that opens the confirmation", async () => {
    mockPathname = "/events/e1/overview";
    renderWrapper(EventRole.Mentor);

    await userEvent.click(screen.getByRole("button", { name: "Cancel registration" }));

    expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
  });

  describe("cancel registration with a submitted project", () => {
    const realFetch = global.fetch;
    const fetchMock = jest.fn();
    const respond = (body: unknown, ok = true) =>
      fetchMock.mockResolvedValue({ ok, json: async () => body } as Response);
    const openDialog = clickCancelRegistration;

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

      await openDialog();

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

      await openDialog();

      expect(await screen.findByText(/You lead “A” and “Untitled project”, which are submitted/)).toBeInTheDocument();
    });

    it("shows the normal confirmation when the participant leads no submitted project", async () => {
      respond({ projects: [] });
      renderWrapper(EventRole.Participant);

      await openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
      expect(screen.queryByText("Your project is still in this event")).not.toBeInTheDocument();
    });

    it.each([
      ["the check returns an error", () => respond({ error: "nope" }, false)],
      ["the check cannot be reached", () => fetchMock.mockRejectedValue(new Error("offline"))],
    ])("still allows cancelling when %s", async (_name, arrange) => {
      arrange();
      renderWrapper(EventRole.Participant);

      await openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
    });

    it("does not look up projects for judges and mentors", async () => {
      renderWrapper(EventRole.Judge);

      await openDialog();

      expect(await screen.findByRole("button", { name: "Yes, cancel registration" })).toBeEnabled();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
