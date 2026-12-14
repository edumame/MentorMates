import { render, screen } from "@testing-library/react";
import {
  PUBLIC_NAVBAR_OFFSET_CLASS,
  PublicNavbarOffset,
} from "./PublicNavbarOffset";
import { useLayoutConfig } from "./LayoutConfigProvider";
import { useAuth } from "@/features/user/authentication/auth/AuthContext";

jest.mock("./LayoutConfigProvider", () => ({
  useLayoutConfig: jest.fn(),
}));
jest.mock("@/features/user/authentication/auth/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockUseLayoutConfig = jest.mocked(useLayoutConfig);
const mockUseAuth = jest.mocked(useAuth);

function setup({
  isAuthenticated = false,
  isLoading = false,
  showNavbar = true,
} = {}) {
  mockUseLayoutConfig.mockReturnValue({
    showNavbar,
    showPadding: true,
    showEventHeader: true,
    showEventWrapper: true,
    showFooter: true,
  });
  mockUseAuth.mockReturnValue({
    session: null,
    isLoading,
    isAuthenticated,
  } as ReturnType<typeof useAuth>);

  render(
    <PublicNavbarOffset className="min-h-screen">
      <h1>Resources</h1>
    </PublicNavbarOffset>
  );
  return screen.getByRole("heading", { name: "Resources" }).parentElement!;
}

describe("PublicNavbarOffset", () => {
  it("offsets content below the fixed navbar for signed-out visitors", () => {
    const wrapper = setup();
    expect(wrapper).toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS, "min-h-screen");
  });

  it("keeps the offset while auth is loading, so the page does not jump", () => {
    expect(setup({ isLoading: true })).toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS);
  });

  it("adds no offset for signed-in visitors, who have no top navbar", () => {
    const wrapper = setup({ isAuthenticated: true });
    expect(wrapper).not.toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS);
    expect(wrapper).toHaveClass("min-h-screen");
  });

  it("adds no offset when the layout hides the navbar", () => {
    expect(setup({ showNavbar: false })).not.toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS);
  });
});
