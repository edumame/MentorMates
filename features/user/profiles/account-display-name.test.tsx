import { act, render, screen, waitFor } from "@testing-library/react";
import {
  publishProfileDisplayName,
  resolveAccountDisplayName,
  useAccountDisplayName,
  type AccountNameUser,
} from "./account-display-name";

const mockMaybeSingle = jest.fn();
const mockEq = jest.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = jest.fn(() => ({ eq: mockEq }));
const mockFrom = jest.fn(() => ({ select: mockSelect }));
jest.mock("@/lib/supabase", () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...(args as [])) },
}));

const user: AccountNameUser = {
  id: "u1",
  email: "ada@example.com",
  user_metadata: { full_name: "Old Metadata Name" },
};

function Name({ account }: { account: AccountNameUser | null }) {
  return <p data-testid="name">{useAccountDisplayName(account)}</p>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockMaybeSingle.mockResolvedValue({ data: { display_name: "Ada Profile" }, error: null });
});

describe("resolveAccountDisplayName", () => {
  it.each([
    ["the profile name first", "Ada Profile", user, "Ada Profile"],
    ["metadata full_name when the profile has no name", null, user, "Old Metadata Name"],
    ["metadata full_name when the profile name is blank", "   ", user, "Old Metadata Name"],
    ["metadata name when full_name is missing", null, { email: "a@b.c", user_metadata: { name: "Meta" } }, "Meta"],
    ["the email local part last", undefined, { email: "ada@example.com", user_metadata: {} }, "ada"],
    ["the email local part when metadata is not a string", null, { email: "ada@example.com", user_metadata: { full_name: 42 } }, "ada"],
    ["an empty string when nothing is known", null, null, ""],
  ])("uses %s", (_label, profileDisplayName, account, expected) => {
    expect(resolveAccountDisplayName({ profileDisplayName, user: account })).toBe(expected);
  });

  it("trims the chosen name", () => {
    expect(resolveAccountDisplayName({ profileDisplayName: "  Ada  ", user })).toBe("Ada");
  });
});

describe("useAccountDisplayName", () => {
  it("shows the profile's display name instead of stale auth metadata", async () => {
    render(<Name account={user} />);
    // Before the profile row arrives the metadata fallback is shown.
    expect(screen.getByTestId("name")).toHaveTextContent("Old Metadata Name");
    await waitFor(() => expect(screen.getByTestId("name")).toHaveTextContent("Ada Profile"));
    expect(mockFrom).toHaveBeenCalledWith("user_profiles");
    expect(mockSelect).toHaveBeenCalledWith("display_name");
    expect(mockEq).toHaveBeenCalledWith("uid", "u1");
  });

  it("updates immediately when a new name is saved, without refetching", async () => {
    render(<Name account={user} />);
    await waitFor(() => expect(screen.getByTestId("name")).toHaveTextContent("Ada Profile"));

    act(() => publishProfileDisplayName("u1", "Ada Renamed"));

    expect(screen.getByTestId("name")).toHaveTextContent("Ada Renamed");
    expect(mockFrom).toHaveBeenCalledTimes(1);
  });

  it("keeps a name saved while the initial read is still in flight", async () => {
    let resolveRead: (value: unknown) => void = () => {};
    mockMaybeSingle.mockReturnValue(new Promise((resolve) => { resolveRead = resolve; }));
    render(<Name account={user} />);

    act(() => publishProfileDisplayName("u1", "Ada Renamed"));
    await act(async () => {
      resolveRead({ data: { display_name: "Ada Profile" }, error: null });
    });

    expect(screen.getByTestId("name")).toHaveTextContent("Ada Renamed");
  });

  it("ignores another user's rename and blank names", async () => {
    render(<Name account={user} />);
    await waitFor(() => expect(screen.getByTestId("name")).toHaveTextContent("Ada Profile"));

    act(() => {
      publishProfileDisplayName("someone-else", "Mallory");
      publishProfileDisplayName("u1", "   ");
      publishProfileDisplayName("", "Nobody");
    });

    expect(screen.getByTestId("name")).toHaveTextContent("Ada Profile");
  });

  it.each([
    ["the query returns an error", () => mockMaybeSingle.mockResolvedValue({ data: null, error: { message: "denied" } })],
    ["the query throws", () => mockMaybeSingle.mockRejectedValue(new Error("offline"))],
    ["the profile row is missing", () => mockMaybeSingle.mockResolvedValue({ data: null, error: null })],
  ])("falls back to auth metadata when %s", async (_label, arrange) => {
    arrange();
    render(<Name account={user} />);
    await waitFor(() => expect(mockMaybeSingle).toHaveBeenCalled());
    expect(screen.getByTestId("name")).toHaveTextContent("Old Metadata Name");
  });

  it("does not query or leak a name when signed out, and never shows the previous account's name", async () => {
    const { rerender } = render(<Name account={user} />);
    await waitFor(() => expect(screen.getByTestId("name")).toHaveTextContent("Ada Profile"));

    rerender(<Name account={null} />);
    expect(screen.getByTestId("name")).toHaveTextContent("");

    mockMaybeSingle.mockReturnValue(new Promise(() => {}));
    rerender(<Name account={{ id: "u2", email: "bob@example.com", user_metadata: {} }} />);
    expect(screen.getByTestId("name")).toHaveTextContent("bob");
    expect(screen.getByTestId("name")).not.toHaveTextContent("Ada");
  });
});
