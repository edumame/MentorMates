import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DerivedNotification } from "@/lib/notifications/derived-notifications";
import {
  NotificationPopoverContent,
  resetDerivedNotificationsCache,
  useNotificationData,
} from "./NotificationPopoverContent";

let mockSession: { user: { id: string } } | null = { user: { id: "u1" } };
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: mockSession } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
    },
  },
}));

const mockLoadCompletion = jest.fn();
jest.mock("@/features/user/profile/profile-completion", () => ({
  ...jest.requireActual("@/features/user/profile/profile-completion"),
  loadProfileCompletionFields: (...args: unknown[]) => mockLoadCompletion(...args),
}));

const mockLoadDerived = jest.fn();
jest.mock("@/lib/notifications/derived-notifications", () => ({
  loadDerivedNotifications: (...args: unknown[]) => mockLoadDerived(...args),
}));

const completeProfile = {
  affiliation: "State U",
  phone_number: "5551234567",
  links: { linkedin: "https://linkedin.com/in/ada" },
};

const feedback: DerivedNotification = {
  id: "feedback:f1",
  kind: "feedback_received",
  title: "New feedback on Robo Garden",
  body: "Mia Mentor left feedback for your team.",
  href: "/feedback",
  createdAt: "2026-12-10T09:00:00.000Z",
  dismissible: false,
};
const rejection: DerivedNotification = {
  id: "event-decision:e1:rejected:undated",
  kind: "event_decision",
  decision: "rejected" as DerivedNotification["decision"],
  title: "Winter Hack was not approved",
  body: "Reason: Missing venue details",
  href: "/events/winter-hack/overview",
  createdAt: null,
  dismissible: true,
};

function Dot() {
  const { hasNotifications, notificationCount } = useNotificationData();
  return <p data-testid="dot">{hasNotifications ? `dot:${notificationCount}` : "no-dot"}</p>;
}

beforeEach(() => {
  mockSession = { user: { id: "u1" } };
  window.localStorage.clear();
  resetDerivedNotificationsCache();
  mockLoadCompletion.mockReset().mockResolvedValue(completeProfile);
  mockLoadDerived.mockReset().mockResolvedValue([feedback, rejection]);
});

describe("NotificationPopoverContent (M11)", () => {
  it("lists feedback and event decisions, linked to where the user acts on them", async () => {
    render(<NotificationPopoverContent />);

    const feedbackLink = await screen.findByRole("link", { name: /New feedback on Robo Garden/ });
    expect(feedbackLink).toHaveAttribute("href", "/feedback");
    expect(feedbackLink).toHaveTextContent("Mia Mentor left feedback for your team.");

    const decisionLink = screen.getByRole("link", { name: /Winter Hack was not approved/ });
    expect(decisionLink).toHaveAttribute("href", "/events/winter-hack/overview");
    expect(decisionLink).toHaveTextContent("Reason: Missing venue details");

    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.queryByText("No notifications")).not.toBeInTheDocument();
    expect(screen.queryByText("Complete your profile")).not.toBeInTheDocument();
    // Loaded for the signed-in user only.
    expect(mockLoadDerived).toHaveBeenCalledWith(expect.anything(), "u1");
  });

  it("counts the profile reminder together with derived notifications", async () => {
    mockLoadCompletion.mockResolvedValue({ affiliation: null, phone_number: null, links: null });
    render(<NotificationPopoverContent />);

    expect(await screen.findByText("Complete your profile")).toBeInTheDocument();
    expect(await screen.findByText("New feedback on Robo Garden")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    // L16: only the required field is asked for, never phone / LinkedIn.
    expect(
      screen.getByText("Add your school or company to help others connect with you.")
    ).toBeInTheDocument();
  });

  it("does not remind when only the optional phone and LinkedIn are blank (L16)", async () => {
    mockLoadCompletion.mockResolvedValue({ affiliation: "State U", phone_number: null, links: null });
    render(<NotificationPopoverContent />);

    expect(await screen.findByText("New feedback on Robo Garden")).toBeInTheDocument();
    expect(screen.queryByText("Complete your profile")).not.toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows the empty state when there is nothing to report", async () => {
    mockLoadDerived.mockResolvedValue([]);
    render(<NotificationPopoverContent />);
    await waitFor(() => expect(mockLoadDerived).toHaveBeenCalled());
    expect(await screen.findByText("No notifications")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("shows the empty state, not an error, when loading fails", async () => {
    mockLoadDerived.mockRejectedValue(new Error("offline"));
    render(<NotificationPopoverContent />);
    await waitFor(() => expect(mockLoadDerived).toHaveBeenCalled());
    expect(await screen.findByText("No notifications")).toBeInTheDocument();
  });

  it("lets the user dismiss an event decision, and remembers it; feedback is not dismissible", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<NotificationPopoverContent />);
    const list = await screen.findByRole("list");
    expect(within(list).getAllByRole("button")).toHaveLength(1);

    await user.click(
      screen.getByRole("button", { name: "Dismiss notification: Winter Hack was not approved" })
    );

    expect(screen.queryByText("Winter Hack was not approved")).not.toBeInTheDocument();
    expect(screen.getByText("New feedback on Robo Garden")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();

    // A later mount (e.g. after a reload) keeps it dismissed.
    unmount();
    resetDerivedNotificationsCache();
    render(<NotificationPopoverContent />);
    expect(await screen.findByText("New feedback on Robo Garden")).toBeInTheDocument();
    expect(screen.queryByText("Winter Hack was not approved")).not.toBeInTheDocument();
  });

  it("does not load or show anything when signed out", async () => {
    mockSession = null;
    render(<NotificationPopoverContent />);
    expect(await screen.findByText("No notifications")).toBeInTheDocument();
    expect(mockLoadDerived).not.toHaveBeenCalled();
  });
});

describe("useNotificationData", () => {
  it("drives the bell dot from derived notifications and shares one load between bells", async () => {
    render(
      <>
        <Dot />
        <Dot />
      </>
    );
    await waitFor(() =>
      expect(screen.getAllByTestId("dot").map((el) => el.textContent)).toEqual(["dot:2", "dot:2"])
    );
    expect(mockLoadDerived).toHaveBeenCalledTimes(1);
  });

  it("clears the dot in every bell when the last notification is dismissed in one of them", async () => {
    mockLoadDerived.mockResolvedValue([rejection]);
    const user = userEvent.setup();
    render(
      <>
        <Dot />
        <NotificationPopoverContent />
      </>
    );
    await user.click(await screen.findByRole("button", { name: /Dismiss notification/ }));
    expect(screen.getByTestId("dot")).toHaveTextContent("no-dot");
  });

  it("shows no dot when there is nothing to report", async () => {
    mockLoadDerived.mockResolvedValue([]);
    render(<Dot />);
    await waitFor(() => expect(mockLoadDerived).toHaveBeenCalled());
    expect(screen.getByTestId("dot")).toHaveTextContent("no-dot");
  });
});
