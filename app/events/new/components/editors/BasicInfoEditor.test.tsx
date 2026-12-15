import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { INITIAL_WIZARD_EVENT, type WizardEventData } from "@/lib/types/wizard";
import {
  WIZARD_DETAILS_FIELD_ORDER,
  wizardDetailsErrorId,
  wizardDetailsFieldId,
  type WizardDetailsFieldErrors,
} from "@/lib/events/wizard-details-validation";
import { BasicInfoEditor } from "./BasicInfoEditor";

jest.mock("./CoverImageInput", () => ({ CoverImageInput: () => null }));

const renderEditor = (
  errors?: WizardDetailsFieldErrors,
  event: Partial<WizardEventData> = {},
) =>
  render(
    <BasicInfoEditor
      event={{ ...INITIAL_WIZARD_EVENT, ...event }}
      update={jest.fn()}
      errors={errors}
    />,
  );

const input = (field: (typeof WIZARD_DETAILS_FIELD_ORDER)[number]) =>
  document.getElementById(wizardDetailsFieldId(field)) as HTMLInputElement;

// Audit L8: wizard errors only appeared as a corner toast, required fields
// were unmarked and about ten inputs had no accessible label.
describe("BasicInfoEditor accessibility", () => {
  it("gives every control an accessible name", async () => {
    const { container } = renderEditor(undefined, { event_type: ["Hackathon"] });

    expect(screen.getByRole("textbox", { name: "Event title" })).toBe(input("event_name"));
    expect(screen.getByRole("textbox", { name: "Blurb" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "External link (optional)" })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Redirect visitors to external link" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "URL Slug" })).toBe(input("slug"));
    expect(screen.getByLabelText(/^Date/)).toBe(input("event_date"));
    expect(screen.getByLabelText("Opens")).toBe(input("submission_time_start"));
    expect(screen.getByLabelText("Closes")).toBe(input("submission_time_cutoff"));
    expect(screen.getByRole("group", { name: "Submission Window (optional)" })).toContainElement(
      input("submission_time_start"),
    );
    expect(screen.getByRole("spinbutton", { name: "Participant Cap" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Location" })).toBe(input("location"));
    expect(screen.getByRole("textbox", { name: "Event Type" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Hackathon" })).toBeInTheDocument();

    // Nothing on the section is left without a label.
    for (const control of container.querySelectorAll("input, textarea, select, [role='switch']")) {
      const labelled =
        control.hasAttribute("aria-label") ||
        control.hasAttribute("aria-labelledby") ||
        (control.id !== "" && container.querySelector(`label[for="${control.id}"]`) !== null);
      expect({ control: control.outerHTML.slice(0, 120), labelled }).toEqual(
        expect.objectContaining({ labelled: true }),
      );
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it("marks only the required fields as required, visibly and for assistive tech", () => {
    renderEditor();

    for (const field of ["event_name", "event_date", "location"] as const) {
      expect(input(field)).toHaveAttribute("aria-required", "true");
      expect(document.querySelector(`label[for="${input(field).id}"]`)).toHaveTextContent("*");
    }
    for (const field of ["slug", "submission_time_start", "submission_time_cutoff"] as const) {
      expect(input(field)).not.toHaveAttribute("aria-required");
      expect(document.querySelector(`label[for="${input(field).id}"]`)).not.toHaveTextContent("*");
    }
    expect(screen.getByText("Required")).toBeInTheDocument();
  });

  it("reports which location type is selected", () => {
    renderEditor(undefined, { location_type: "virtual", location: "Online" });

    const group = screen.getByRole("group", { name: "Location type" });
    expect(group).toContainElement(screen.getByRole("button", { name: "Virtual", pressed: true }));
    expect(group).toContainElement(screen.getByRole("button", { name: "In-person", pressed: false }));
  });
});

describe("BasicInfoEditor inline errors", () => {
  it("shows no error state before the step has been checked", () => {
    renderEditor();

    for (const field of WIZARD_DETAILS_FIELD_ORDER) {
      expect(input(field)).not.toHaveAttribute("aria-invalid");
      expect(document.getElementById(wizardDetailsErrorId(field))).toBeNull();
    }
  });

  it.each(WIZARD_DETAILS_FIELD_ORDER)("marks %s invalid and ties the message to it", (field) => {
    renderEditor({ [field]: `Problem with ${field}` });

    const message = screen.getByText(`Problem with ${field}`);
    expect(message).toHaveAttribute("id", wizardDetailsErrorId(field));
    expect(input(field)).toHaveAttribute("aria-invalid", "true");
    expect(input(field).getAttribute("aria-describedby")?.split(" ")).toContain(wizardDetailsErrorId(field));
    expect(input(field)).toHaveAccessibleDescription(expect.stringContaining(`Problem with ${field}`));

    // The other fields stay clean.
    for (const other of WIZARD_DETAILS_FIELD_ORDER.filter((f) => f !== field)) {
      expect(input(other)).not.toHaveAttribute("aria-invalid");
    }
  });

  it("shows several field errors at once", () => {
    renderEditor({ event_name: "Enter the event name.", location: "Enter the event location." });

    expect(screen.getByText("Enter the event name.")).toBeInTheDocument();
    expect(screen.getByText("Enter the event location.")).toBeInTheDocument();
    expect(input("event_date")).not.toHaveAttribute("aria-invalid");
  });

  it("only references descriptions that are on the page", async () => {
    const { container } = renderEditor(
      { event_date: "The event date is not a valid date.", slug: "Bad slug" },
      { event_date: "2020-01-01" },
    );

    for (const control of container.querySelectorAll("[aria-describedby]")) {
      for (const id of control.getAttribute("aria-describedby")!.split(" ")) {
        expect(document.getElementById(id)).not.toBeNull();
      }
    }
    // Error first, then the past-date warning.
    expect(input("event_date")).toHaveAccessibleDescription(
      /^The event date is not a valid date\. This date is in the past\./,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
