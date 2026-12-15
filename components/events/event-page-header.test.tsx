import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("./join-event-button", () => ({
  JoinEventButton: () => null,
}));
jest.mock("@/features/events/rsvp/RsvpButton", () => ({
  RsvpButton: () => null,
}));
jest.mock("@/features/events/post-survey/PostSurveyButton", () => ({
  PostSurveyButton: () => null,
}));

import { EventPageHeader } from "./event-page-header";
import { EventRole } from "@/lib/types";

const baseProps = {
  eventName: "Spring Showcase",
  eventBlurb: "Demo day for student builders.",
  eventDate: "2026-05-10T14:00:00.000Z",
  location: "New York, NY",
  eventId: "event-123",
  hasJoined: true,
  paid: false,
  eventType: ["Hackathon"],
};

describe("EventPageHeader — Edit Event button (#779)", () => {
  it("renders 'Edit event' button for organizer when onEditEventClick is provided", () => {
    render(
      <EventPageHeader
        {...baseProps}
        userRole={EventRole.Organizer}
        onManageEventClick={() => {}}
        onEditEventClick={() => {}}
      />
    );
    expect(
      screen.getByRole("button", { name: /edit event/i })
    ).toBeInTheDocument();
  });

  it("renders 'Edit event' button for admin", () => {
    render(
      <EventPageHeader
        {...baseProps}
        userRole={EventRole.Admin}
        onManageEventClick={() => {}}
        onEditEventClick={() => {}}
      />
    );
    expect(
      screen.getByRole("button", { name: /edit event/i })
    ).toBeInTheDocument();
  });

  it("does NOT render 'Edit event' for participant", () => {
    render(
      <EventPageHeader
        {...baseProps}
        userRole={EventRole.Participant}
        onManageEventClick={() => {}}
        onEditEventClick={() => {}}
      />
    );
    expect(
      screen.queryByRole("button", { name: /edit event/i })
    ).not.toBeInTheDocument();
  });

  it("calls onEditEventClick when clicked", async () => {
    const onEdit = jest.fn();
    render(
      <EventPageHeader
        {...baseProps}
        userRole={EventRole.Organizer}
        onManageEventClick={() => {}}
        onEditEventClick={onEdit}
      />
    );
    await userEvent.click(screen.getByRole("button", { name: /edit event/i }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("omits 'Edit event' button when onEditEventClick is not provided (back-compat)", () => {
    render(
      <EventPageHeader
        {...baseProps}
        userRole={EventRole.Organizer}
        onManageEventClick={() => {}}
      />
    );
    expect(
      screen.queryByRole("button", { name: /edit event/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /manage event/i })
    ).toBeInTheDocument();
  });
});

describe("EventPageHeader — long titles (ORG-016)", () => {
  it("lets long unbroken event names wrap instead of being clipped", () => {
    render(<EventPageHeader {...baseProps} eventName={"x".repeat(120)} userRole={EventRole.Participant} />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveClass("break-words", "[overflow-wrap:anywhere]");
  });
});

describe("EventPageHeader — cover band height (L12)", () => {
  const TALL = "h-[200px]";

  it("keeps the full-height band when the event has a cover image", () => {
    render(<EventPageHeader {...baseProps} coverImageUrl="https://example.com/cover.png" />);
    const band = screen.getByTestId("event-cover");
    expect(band).toHaveClass(TALL, "sm:h-[224px]");
    expect(screen.getByRole("img", { name: "Spring Showcase" })).toHaveAttribute("src", "https://example.com/cover.png");
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["blank", "   "],
  ])("uses a short band sized by the tags when the cover is %s", (_name, coverImageUrl) => {
    render(<EventPageHeader {...baseProps} coverImageUrl={coverImageUrl} />);
    const band = screen.getByTestId("event-cover");
    expect(band).not.toHaveClass(TALL);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    // Tags stay in flow (not absolutely positioned) so they set the height.
    expect(screen.getByText("Hackathon").closest("div.flex")).toHaveClass("relative");
    expect(screen.getByText("Free")).toBeInTheDocument();
    // Title, date and location stay readable.
    expect(screen.getByRole("heading", { level: 1, name: "Spring Showcase" })).toBeInTheDocument();
    expect(screen.getByText(/May 2026/)).toBeInTheDocument();
    expect(screen.getByText("New York, NY")).toBeInTheDocument();
  });

  it("collapses to the short band when the cover fails to load, and recovers for a new URL", () => {
    const { rerender } = render(<EventPageHeader {...baseProps} coverImageUrl="https://example.com/broken.png" />);
    fireEvent.error(screen.getByRole("img", { name: "Spring Showcase" }));
    expect(screen.getByTestId("event-cover")).not.toHaveClass(TALL);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();

    rerender(<EventPageHeader {...baseProps} coverImageUrl="https://example.com/fixed.png" />);
    expect(screen.getByTestId("event-cover")).toHaveClass(TALL);
  });
});

describe("EventPageHeader — single project action (L5)", () => {
  it("labels the participant CTA 'Submit Project' and links to the submit page", () => {
    render(<EventPageHeader {...baseProps} userRole={EventRole.Participant} />);
    const cta = screen.getByRole("link", { name: "Submit Project" });
    expect(cta).toHaveAttribute("href", "/projects/submit?eventId=event-123");
    expect(screen.queryByText("Create Project")).not.toBeInTheDocument();
  });

  it("shows the CTA when an organizer previews the participant view, but not in their own view", () => {
    const { rerender } = render(
      <EventPageHeader {...baseProps} userRole={EventRole.Organizer} activeRole={EventRole.Participant} />
    );
    expect(screen.getByRole("link", { name: "Submit Project" })).toBeInTheDocument();

    rerender(<EventPageHeader {...baseProps} userRole={EventRole.Organizer} activeRole={EventRole.Organizer} />);
    expect(screen.queryByRole("link", { name: "Submit Project" })).not.toBeInTheDocument();
  });
});
