import { fireEvent, render, screen } from "@testing-library/react";
import { INITIAL_WIZARD_EVENT } from "@/lib/types/wizard";
import {
  wizardDetailsFieldId,
  type WizardDetailsField,
  type WizardDetailsFieldErrors,
} from "@/lib/events/wizard-details-validation";
import { DetailsStep } from "./DetailsStep";

jest.mock("./editors/CoverImageInput", () => ({ CoverImageInput: () => null }));
jest.mock("./editors/ContentEditor", () => ({ ContentEditor: () => <div>overview editor</div> }));
jest.mock("./editors/ScheduleEditor", () => ({ ScheduleEditor: () => null }));
jest.mock("./editors/FAQEditor", () => ({ FAQEditor: () => null }));
jest.mock("./editors/RulesEditor", () => ({ RulesEditor: () => null }));
jest.mock("./editors/ResourcesEditor", () => ({ ResourcesEditor: () => null }));
jest.mock("@/lib/hooks/use-object-url", () => ({ useObjectUrl: () => null }));

const onFocusHandled = jest.fn();

const step = (focusField: WizardDetailsField | null, fieldErrors?: WizardDetailsFieldErrors) => (
  <DetailsStep
    event={INITIAL_WIZARD_EVENT}
    setEvent={jest.fn()}
    fieldErrors={fieldErrors}
    focusField={focusField}
    onFocusHandled={onFocusHandled}
  />
);

const field = (name: WizardDetailsField) => document.getElementById(wizardDetailsFieldId(name));

describe("DetailsStep invalid-field focus (L8)", () => {
  beforeEach(() => onFocusHandled.mockClear());

  it("does not move focus when nothing was requested", () => {
    render(step(null));

    expect(document.body).toHaveFocus();
    expect(onFocusHandled).not.toHaveBeenCalled();
  });

  it("passes the errors to Basic Info and focuses the requested field", () => {
    const { rerender } = render(step(null));

    rerender(step("location", { location: "Enter the event location." }));

    expect(field("location")).toHaveFocus();
    expect(field("location")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter the event location.")).toBeInTheDocument();
    expect(onFocusHandled).toHaveBeenCalledTimes(1);
  });

  it("focuses the field when it mounts with a request (returning from a later step)", () => {
    render(step("event_date", { event_date: "Choose the event date." }));

    expect(field("event_date")).toHaveFocus();
    expect(onFocusHandled).toHaveBeenCalledTimes(1);
  });

  it("switches back to Basic Info from another section before focusing", () => {
    const { rerender } = render(step(null));
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.getByText("overview editor")).toBeInTheDocument();
    expect(field("event_name")).toBeNull();

    rerender(step("event_name", { event_name: "Enter the event name." }));

    expect(screen.queryByText("overview editor")).not.toBeInTheDocument();
    expect(field("event_name")).toHaveFocus();
    expect(onFocusHandled).toHaveBeenCalledTimes(1);
  });

  it("leaves Preview to show and focus the field", () => {
    const { rerender } = render(step(null));
    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(field("slug")).toBeNull();

    rerender(step("slug", { slug: "Bad slug" }));

    expect(field("slug")).toHaveFocus();
    expect(onFocusHandled).toHaveBeenCalledTimes(1);
  });

  it("focuses again on a repeated request for the same field", () => {
    const { rerender } = render(step("location"));
    expect(field("location")).toHaveFocus();
    (field("location") as HTMLElement).blur();

    // The page clears the request once handled, then asks again.
    rerender(step(null));
    rerender(step("location"));

    expect(field("location")).toHaveFocus();
    expect(onFocusHandled).toHaveBeenCalledTimes(2);
  });
});
