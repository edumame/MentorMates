import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { PasswordField } from "./PasswordField";

function Harness({ label = "Password" }: { label?: string }) {
  const [value, setValue] = useState("");
  return (
    <PasswordField
      id="pw"
      name="pw"
      label={label}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      autoComplete="new-password"
      describedBy="pw-hint"
    />
  );
}

describe("PasswordField", () => {
  it("hides the password by default and names the toggle", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("aria-describedby", "pw-hint");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(toggle).toHaveAttribute("aria-controls", "pw");
    // Must never submit the surrounding form.
    expect(toggle).toHaveAttribute("type", "button");
  });

  it("toggles visibility, keeps the typed value, and reports the pressed state", () => {
    render(<Harness />);
    const input = screen.getByLabelText("Password");
    fireEvent.change(input, { target: { value: "s3cret!" } });
    const toggle = screen.getByRole("button", { name: "Show password" });

    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "text");
    expect(input).toHaveValue("s3cret!");
    expect(toggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(toggle);
    expect(input).toHaveAttribute("type", "password");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
  });

  it("names the toggle after its own field so two fields stay distinguishable", () => {
    render(<Harness label="Confirm password" />);
    expect(screen.getByRole("button", { name: "Show confirm password" })).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("type", "password");
  });
});
