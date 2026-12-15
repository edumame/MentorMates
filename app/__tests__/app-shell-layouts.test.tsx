import { render, screen } from "@testing-library/react";
import AdminLayout from "@/app/admin/layout";
import CheckoutLayout from "@/app/checkout/layout";
import ClaimTicketLayout from "@/app/claim-ticket/layout";
import SelectRolePage from "@/app/select-role/page";
import { PUBLIC_NAVBAR_OFFSET_CLASS } from "@/components/layout/PublicNavbarOffset";

const redirect = jest.fn();
jest.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => redirect(...args),
}));

jest.mock("@/components/layout/SidebarLayout", () => ({
  SidebarLayout: ({
    children,
    showLogoInSidebar,
  }: {
    children: React.ReactNode;
    showLogoInSidebar?: boolean;
  }) => (
    <div data-testid="sidebar-layout" data-logo={String(Boolean(showLogoInSidebar))}>
      {children}
    </div>
  ),
}));

let isAuthenticated = false;
jest.mock("@/features/user/authentication/auth/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated }),
}));
jest.mock("@/components/layout/LayoutConfigProvider", () => ({
  useLayoutConfig: () => ({ showNavbar: true }),
}));

// Audit L14/L15: these pages used to render bare, without the navigation
// shell every other signed-in page has.
describe("app shell on previously bare routes", () => {
  beforeEach(() => {
    isAuthenticated = false;
    redirect.mockClear();
  });

  describe.each([
    ["/admin", AdminLayout],
    ["/checkout", CheckoutLayout],
    ["/claim-ticket", ClaimTicketLayout],
  ])("%s", (_route, Layout) => {
    it("renders the page inside the sidebar shell", () => {
      render(<Layout><p>page content</p></Layout>);

      const shell = screen.getByTestId("sidebar-layout");
      expect(shell).toContainElement(screen.getByText("page content"));
      expect(shell).toHaveAttribute("data-logo", "true");
    });
  });

  // Signed-out visitors can open these two; the public Navbar is fixed, so
  // the page must start below it.
  describe.each([
    ["/checkout", CheckoutLayout],
    ["/claim-ticket", ClaimTicketLayout],
  ])("%s for signed-out visitors", (_route, Layout) => {
    it("offsets the page below the fixed public navbar", () => {
      render(<Layout><p>page content</p></Layout>);
      expect(screen.getByText("page content").parentElement).toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS);
    });

    it("adds no offset once signed in (the sidebar replaces the navbar)", () => {
      isAuthenticated = true;
      render(<Layout><p>page content</p></Layout>);
      expect(screen.getByText("page content").parentElement).not.toHaveClass(PUBLIC_NAVBAR_OFFSET_CLASS);
    });
  });

  it("retires /select-role by sending visitors to the events list", () => {
    SelectRolePage();
    expect(redirect).toHaveBeenCalledTimes(1);
    expect(redirect).toHaveBeenCalledWith("/events");
  });
});
