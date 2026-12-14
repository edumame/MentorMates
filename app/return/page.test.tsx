import { render, screen } from "@testing-library/react";
import Return from "./page";

const mockRetrieve = jest.fn();
jest.mock("@/lib/stripe/stripe", () => ({
  stripe: { checkout: { sessions: { retrieve: (...args: unknown[]) => mockRetrieve(...args) } } },
}));
jest.mock("next/navigation", () => ({ redirect: jest.fn() }));
jest.mock("./payment-status-watcher", () => ({
  PaymentStatusWatcher: ({ sessionId }: { sessionId: string }) => <div>watching {sessionId}</div>,
}));

const renderReturn = async (searchParams: Record<string, unknown>) =>
  render(await Return({ searchParams: Promise.resolve(searchParams) as never }));

beforeEach(() => {
  mockRetrieve.mockReset();
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe("/return", () => {
  it.each([
    ["no session id", {}],
    ["a blank session id", { session_id: "   " }],
    ["a repeated session id", { session_id: ["a", "b"] }],
  ])("shows a friendly message instead of crashing for %s", async (_name, searchParams) => {
    await renderReturn(searchParams);

    expect(screen.getByRole("heading", { name: "We couldn't find that payment" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse events" })).toHaveAttribute("href", "/events");
    expect(mockRetrieve).not.toHaveBeenCalled();
  });

  it("shows the same message when Stripe does not know the session", async () => {
    mockRetrieve.mockRejectedValue(new Error("No such checkout.session"));

    await renderReturn({ session_id: "cs_test_missing" });

    expect(screen.getByRole("heading", { name: "We couldn't find that payment" })).toBeInTheDocument();
  });

  it("hands a real session to the payment watcher", async () => {
    mockRetrieve.mockResolvedValue({ status: "complete", customer_details: { email: "a@example.test" }, metadata: {} });

    await renderReturn({ session_id: "cs_test_ok" });

    expect(screen.getByText("watching cs_test_ok")).toBeInTheDocument();
  });
});
