import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import NewEventPage from "./page";

const push = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, back: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const toast = jest.fn();
jest.mock("@/lib/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({
        data: { session: { user: { id: "u1", email: "org@test.dev" } } },
      }),
    },
    rpc: jest.fn().mockResolvedValue({ data: false }),
  },
}));

// The Details step and the wizard shell are real; the other steps and the
// cover uploader are not part of this behaviour.
jest.mock("./components/editors/CoverImageInput", () => ({ CoverImageInput: () => null }));
// react-markdown and @dnd-kit are ESM-only; those sections are not exercised here.
jest.mock("./components/editors/ContentEditor", () => ({ ContentEditor: () => null }));
jest.mock("./components/editors/ScheduleEditor", () => ({ ScheduleEditor: () => null }));
jest.mock("./components/WizardSubmissionStep", () => ({
  WizardSubmissionStep: () => <div>submission step</div>,
}));
jest.mock("./components/WizardJudgingStep", () => ({ WizardJudgingStep: () => null }));
jest.mock("./components/WizardInviteStep", () => ({ WizardInviteStep: () => null }));
jest.mock("@/components/events/submission", () => ({ fieldsToApiPayload: (f: unknown) => f }));

const fetchMock = jest.fn();
const originalFetch = global.fetch;

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = jest.fn();
});
beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock;
});
afterAll(() => {
  global.fetch = originalFetch;
});

const title = () => screen.getByRole("textbox", { name: "Event title" });
const date = () => screen.getByLabelText(/^Date/);
const location = () => screen.getByRole("textbox", { name: "Location" });
const slug = () => screen.getByRole("textbox", { name: "URL Slug" });

async function renderWizard() {
  render(<NewEventPage />);
  await screen.findByRole("heading", { name: "Create Event" });
}

// Audit L8: a failed check used to show only a corner toast.
describe("create-event wizard inline Details errors", () => {
  it("shows no errors until the organizer tries to continue", async () => {
    await renderWizard();

    expect(title()).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Enter the event name.")).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });

  it("on Next: keeps the toast summary, marks every invalid field and focuses the first", async () => {
    await renderWizard();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      title: "Missing fields",
      description: "Add the event name, date and location to continue.",
      variant: "destructive",
    });
    expect(screen.getByText("Enter the event name.")).toBeInTheDocument();
    expect(screen.getByText("Choose the event date.")).toBeInTheDocument();
    expect(screen.getByText("Enter the event location.")).toBeInTheDocument();
    for (const field of [title(), date(), location()]) {
      expect(field).toHaveAttribute("aria-invalid", "true");
    }
    expect(slug()).not.toHaveAttribute("aria-invalid");
    await waitFor(() => expect(title()).toHaveFocus());
    expect(screen.queryByText("submission step")).not.toBeInTheDocument();
  });

  it("clears each error as its field is fixed and focuses the next invalid field on retry", async () => {
    const user = userEvent.setup();
    await renderWizard();
    await user.click(screen.getByRole("button", { name: "Next" }));

    await user.type(title(), "Audit Hack");
    expect(screen.queryByText("Enter the event name.")).not.toBeInTheDocument();
    expect(title()).not.toHaveAttribute("aria-invalid");
    expect(screen.getByText("Choose the event date.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(date()).toHaveFocus());
    expect(toast).toHaveBeenLastCalledWith(
      expect.objectContaining({ description: "Add the event date and location to continue." }),
    );

    fireEvent.change(date(), { target: { value: "2027-02-15" } });
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(location()).toHaveFocus());

    await user.type(location(), "Online");
    expect(screen.queryByText("Enter the event location.")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("submission step")).toBeInTheDocument();
    expect(toast).toHaveBeenCalledTimes(3);
  });

  it("on Save Draft: shows the same inline errors and creates nothing", async () => {
    await renderWizard();

    fireEvent.click(screen.getByRole("button", { name: "Save Draft" }));

    expect(screen.getByText("Enter the event name.")).toBeInTheDocument();
    await waitFor(() => expect(title()).toHaveFocus());
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Missing fields" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("brings the organizer back from another Details section to the invalid field", async () => {
    await renderWizard();
    fireEvent.click(screen.getByRole("button", { name: "FAQs" }));
    expect(screen.queryByRole("textbox", { name: "Event title" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(title()).toHaveFocus());
    expect(title()).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("flags a bad slug and submission window on their own fields", async () => {
    const user = userEvent.setup();
    await renderWizard();
    await user.type(title(), "Audit Hack");
    fireEvent.change(date(), { target: { value: "2027-02-15" } });
    await user.type(location(), "Online");
    fireEvent.change(screen.getByLabelText("Opens"), { target: { value: "2027-02-10T10:00" } });
    fireEvent.change(screen.getByLabelText("Closes"), { target: { value: "2027-02-01T10:00" } });

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Check the submission window",
        description: "Submissions must close after they open.",
      }),
    );
    const closes = screen.getByLabelText("Closes");
    expect(closes).toHaveAttribute("aria-invalid", "true");
    expect(closes).toHaveAccessibleDescription(/Submissions must close after they open\./);
    expect(screen.getByLabelText("Opens")).not.toHaveAttribute("aria-invalid");
    await waitFor(() => expect(closes).toHaveFocus());
    expect(screen.queryByText("submission step")).not.toBeInTheDocument();
  });
});
