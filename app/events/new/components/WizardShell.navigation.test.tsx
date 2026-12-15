import { fireEvent, render, screen } from "@testing-library/react";
import { WizardShell } from "./WizardShell";
import type { WizardEventData } from "@/lib/types/wizard";

jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: jest.fn() }),
}));
jest.mock("@/lib/types/wizard", () => ({ applyScrapedData: jest.fn() }));
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
});

const renderShell = (canLeaveDetails?: () => boolean) =>
  render(
    <WizardShell event={{} as WizardEventData} setEvent={jest.fn()} canLeaveDetails={canLeaveDetails}>
      {(step) => <div>step content {step + 1}</div>}
    </WizardShell>,
  );

const next = () => fireEvent.click(screen.getByRole("button", { name: "Next" }));
const previous = () => fireEvent.click(screen.getByRole("button", { name: "Previous" }));
const breadcrumb = (name: RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("WizardShell step navigation", () => {
  it("stays on Details when Next is pressed and Details is invalid", () => {
    const canLeaveDetails = jest.fn(() => false);
    renderShell(canLeaveDetails);

    next();

    expect(canLeaveDetails).toHaveBeenCalledTimes(1);
    expect(screen.getByText("step content 1")).toBeInTheDocument();
  });

  it("does not let the breadcrumb skip past invalid Details", () => {
    renderShell(() => false);

    breadcrumb(/Judging/);

    expect(screen.getByText("step content 1")).toBeInTheDocument();
  });

  it("moves on once Details is valid", () => {
    renderShell(() => true);

    next();
    expect(screen.getByText("step content 2")).toBeInTheDocument();

    breadcrumb(/Invite/);
    expect(screen.getByText("step content 4")).toBeInTheDocument();
  });

  it("only checks Details when leaving Details, and never when going back", () => {
    const canLeaveDetails = jest.fn(() => true);
    renderShell(canLeaveDetails);

    next();
    next();
    previous();
    breadcrumb(/Details/);

    expect(canLeaveDetails).toHaveBeenCalledTimes(1);
    expect(screen.getByText("step content 1")).toBeInTheDocument();
  });

  it("navigates freely when no check is supplied", () => {
    renderShell();

    next();

    expect(screen.getByText("step content 2")).toBeInTheDocument();
  });

  // L8: saving from a later step with invalid Details brings the organizer
  // back to the step that has the errors.
  it("returns to Details when asked to, and labels the import field", () => {
    const shell = (returnToDetails: boolean) => (
      <WizardShell event={{} as WizardEventData} setEvent={jest.fn()} returnToDetails={returnToDetails}>
        {(step) => <div>step content {step + 1}</div>}
      </WizardShell>
    );
    const { rerender } = render(shell(false));
    next();
    next();
    expect(screen.getByText("step content 3")).toBeInTheDocument();

    rerender(shell(true));
    expect(screen.getByText("step content 1")).toBeInTheDocument();

    // Once the request is cleared the organizer can move on again.
    rerender(shell(false));
    next();
    expect(screen.getByText("step content 2")).toBeInTheDocument();

    expect(
      screen.getByRole("textbox", { name: "Hackathon URL to import details from" }),
    ).toBeInTheDocument();
  });
});
