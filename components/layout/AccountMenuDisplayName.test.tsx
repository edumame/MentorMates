import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthNavbarRight } from "@/components/layout/AuthNavbarRight";
import { SideNav } from "@/components/heroes/components/SideNav";
import { publishProfileDisplayName } from "@/features/user/profiles/account-display-name";

// M9: the account menus must show user_profiles.display_name (what the profile
// page edits), not the auth metadata name captured at sign-up.
const mockAuth = {
  getSession: jest.fn(() =>
    Promise.resolve({
      data: {
        session: {
          user: { id: "u1", email: "ada@example.com", user_metadata: { full_name: "Old Metadata Name" } },
        },
      },
    }),
  ),
  onAuthStateChange: jest.fn(() => ({
    data: { subscription: { unsubscribe: jest.fn() } },
  })),
};

jest.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@/lib/supabase", () => ({
  supabase: {
    get auth() {
      return mockAuth;
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { display_name: "Ada Profile" }, error: null }),
        }),
      }),
    }),
  },
}));
jest.mock("@/app/utils/supabase/client", () => ({
  createClient: () => ({ auth: mockAuth }),
}));
jest.mock("@/lib/hooks/use-admin", () => ({ useAdmin: () => false }));
jest.mock("@/features/user/authentication/redirect/RedirectProvider", () => ({
  useRedirect: () => ({
    clearReturnUrl: jest.fn(),
    setReturnUrlFromCurrentLocation: jest.fn(),
  }),
}));
jest.mock("@/components/layout/NotificationPopoverContent", () => ({
  useNotificationData: () => ({ needsProfileCompletion: false, hasNotifications: false }),
  NotificationPopoverContent: () => null,
}));
jest.mock("posthog-js", () => ({ reset: jest.fn() }));

beforeAll(() => {
  // Radix's popper uses browser APIs jsdom does not implement.
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = jest.fn();
});

it("SideNav account button shows the profile name and follows a save without a reload", async () => {
  render(<SideNav />);
  const button = await screen.findByRole("button", { name: "Account menu" });

  await waitFor(() => expect(button).toHaveTextContent("Ada Profile"));
  expect(button).not.toHaveTextContent("Old Metadata Name");

  act(() => publishProfileDisplayName("u1", "Ada Renamed"));
  expect(button).toHaveTextContent("Ada Renamed");
});

it.each([
  ["AuthNavbarRight", AuthNavbarRight],
  ["SideNav", SideNav],
])("%s account menu shows the profile name and follows a save", async (_name, Component) => {
  const user = userEvent.setup();
  render(<Component />);
  await user.click(await screen.findByRole("button", { name: "Account menu" }));
  const menu = await screen.findByRole("menu");

  await waitFor(() => expect(menu).toHaveTextContent("Ada Profile"));
  expect(menu).not.toHaveTextContent("Old Metadata Name");

  act(() => publishProfileDisplayName("u1", "Ada Renamed"));
  expect(menu).toHaveTextContent("Ada Renamed");
});

it("SideNav logo link is named by its destination (L17)", () => {
  render(<SideNav showLogoAtTop />);
  expect(screen.getByRole("link", { name: "MentorMates home" })).toHaveAttribute("href", "/");
});

it("SideNav renders no logo link unless asked to", () => {
  render(<SideNav />);
  expect(screen.queryByRole("link", { name: "MentorMates home" })).not.toBeInTheDocument();
});
