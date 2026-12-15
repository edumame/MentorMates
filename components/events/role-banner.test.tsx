import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RoleBanner } from "./role-banner";
import { EventRole } from "@/lib/types";

test("keeps custom role capitalization in desktop and mobile banners", () => {
  render(<RoleBanner actualRole={EventRole.Participant} activeRole={EventRole.Participant}
    onRoleChange={jest.fn()} eventRoleLabels={{ participant: "AI Builder" }} />);
  expect(screen.getAllByText("You are participating in this event as a AI Builder")).toHaveLength(2);
});

test("keeps custom capitalization while previewing another role", () => {
  render(<RoleBanner actualRole={EventRole.Organizer} activeRole={EventRole.Judge}
    onRoleChange={jest.fn()} eventRoleLabels={{ judge: "Technical Reviewer" }} />);
  expect(screen.getAllByText("You are viewing this event as Technical Reviewer")).toHaveLength(2);
  expect(screen.getByText("View as Technical Reviewer")).toBeInTheDocument();
});

test("hides Cancel registration for organizers and admins (EVT-ORG-001)", () => {
  const { rerender } = render(<RoleBanner actualRole={EventRole.Organizer} activeRole={EventRole.Organizer}
    onRoleChange={jest.fn()} onCancelRegistration={jest.fn()} />);
  expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
  rerender(<RoleBanner actualRole={EventRole.Admin} activeRole={EventRole.Participant}
    onRoleChange={jest.fn()} onCancelRegistration={jest.fn()} />);
  expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
});

// L11: the action lives inside the role menu (destructive item) instead of
// sitting in the banner as a loud red link.
describe("Cancel registration placement (L11)", () => {
  const openDesktopRoleMenu = async (triggerName: RegExp) => {
    await userEvent.click(screen.getAllByRole("button", { name: triggerName })[0]);
  };

  it.each([
    ["participants", EventRole.Participant, /View as Participant/],
    ["judges", EventRole.Judge, /View as Judge/],
  ])("puts it in the role menu for %s, not in the banner", async (_name, role, triggerName) => {
    const onCancel = jest.fn();
    render(<RoleBanner actualRole={role} activeRole={role} onRoleChange={jest.fn()} onCancelRegistration={onCancel} />);

    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();

    await openDesktopRoleMenu(triggerName);
    await userEvent.click(await screen.findByRole("menuitem", { name: "Cancel registration" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("is also in the mobile role menu", async () => {
    const onCancel = jest.fn();
    render(<RoleBanner actualRole={EventRole.Participant} activeRole={EventRole.Participant}
      onRoleChange={jest.fn()} onCancelRegistration={onCancel} />);

    await userEvent.click(screen.getByRole("button", { name: /You are participating in this event/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Cancel registration" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("renders a quiet button when the viewer has no role menu (mentors)", async () => {
    const onCancel = jest.fn();
    render(<RoleBanner actualRole={EventRole.Mentor} activeRole={EventRole.Mentor}
      onRoleChange={jest.fn()} onCancelRegistration={onCancel} />);

    const button = screen.getByRole("button", { name: "Cancel registration" });
    expect(button).not.toHaveClass("underline");
    expect(button.className).not.toMatch(/d92d20|destructive|red/);

    await userEvent.click(button);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps the role menu free of the item when no cancel handler is given", async () => {
    render(<RoleBanner actualRole={EventRole.Participant} activeRole={EventRole.Participant} onRoleChange={jest.fn()} />);

    await openDesktopRoleMenu(/View as Participant/);

    expect(await screen.findByText("Switch Dashboard View")).toBeInTheDocument();
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
  });

  it("keeps organizers' role menu free of the item (EVT-ORG-001)", async () => {
    render(<RoleBanner actualRole={EventRole.Organizer} activeRole={EventRole.Organizer}
      onRoleChange={jest.fn()} onCancelRegistration={jest.fn()} />);

    await openDesktopRoleMenu(/View as Organizer/);

    expect(await screen.findByText("Switch Dashboard View")).toBeInTheDocument();
    expect(screen.queryByText("Cancel registration")).not.toBeInTheDocument();
  });
});
