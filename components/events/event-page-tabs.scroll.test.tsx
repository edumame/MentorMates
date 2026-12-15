import { fireEvent, render, screen } from "@testing-library/react";
import { EventPageTabs, getRevealScrollLeft, getScrollEdges } from "./event-page-tabs";

let mockPathname = "/events/event/overview";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock("./ActiveRoleContext", () => ({ useActiveRole: () => ({ activeRole: "participant" }) }));

describe("getScrollEdges", () => {
  it.each([
    ["content fits", { scrollLeft: 0, scrollWidth: 300, clientWidth: 300 }, { start: false, end: false }],
    ["content is narrower than the box", { scrollLeft: 0, scrollWidth: 200, clientWidth: 300 }, { start: false, end: false }],
    ["sub-pixel overflow only", { scrollLeft: 0, scrollWidth: 300.6, clientWidth: 300 }, { start: false, end: false }],
    ["at the start", { scrollLeft: 0, scrollWidth: 600, clientWidth: 300 }, { start: false, end: true }],
    ["in the middle", { scrollLeft: 120, scrollWidth: 600, clientWidth: 300 }, { start: true, end: true }],
    ["at the end", { scrollLeft: 300, scrollWidth: 600, clientWidth: 300 }, { start: true, end: false }],
    ["a fraction short of the end", { scrollLeft: 299.5, scrollWidth: 600, clientWidth: 300 }, { start: true, end: false }],
  ])("%s", (_name, metrics, expected) => {
    expect(getScrollEdges(metrics)).toEqual(expected);
  });
});

describe("getRevealScrollLeft", () => {
  const container = { containerLeft: 16, containerWidth: 300 };

  it("leaves the row alone when the item is fully visible", () => {
    expect(getRevealScrollLeft({ ...container, scrollLeft: 0, itemLeft: 16, itemWidth: 80 })).toBeNull();
    expect(getRevealScrollLeft({ ...container, scrollLeft: 40, itemLeft: 236, itemWidth: 80 })).toBeNull();
  });

  it("centres an item cut off on the right", () => {
    // item spans 296..376, box ends at 316 -> centre it: 0 + 280 - 110
    expect(getRevealScrollLeft({ ...container, scrollLeft: 0, itemLeft: 296, itemWidth: 80 })).toBe(170);
  });

  it("centres an item hidden on the left, never scrolling past the start", () => {
    expect(getRevealScrollLeft({ ...container, scrollLeft: 200, itemLeft: -60, itemWidth: 80 })).toBe(14);
    expect(getRevealScrollLeft({ ...container, scrollLeft: 30, itemLeft: -10, itemWidth: 80 })).toBe(0);
  });
});

describe("EventPageTabs scroll affordance (L13)", () => {
  type Metrics = { scrollWidth: number; clientWidth: number };
  let metrics: Metrics;
  const realRect = HTMLElement.prototype.getBoundingClientRect;
  let activeTabRect: { left: number; width: number };

  const rect = (left: number, width: number) =>
    ({ left, width, right: left + width, top: 0, bottom: 40, height: 40, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;

  beforeEach(() => {
    mockPathname = "/events/event/overview";
    metrics = { scrollWidth: 300, clientWidth: 300 };
    activeTabRect = { left: 16, width: 80 };
    jest.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockImplementation(() => metrics.scrollWidth);
    jest.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => metrics.clientWidth);
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      if (this.getAttribute("aria-current") === "page") return rect(activeTabRect.left, activeTabRect.width);
      return rect(16, metrics.clientWidth);
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    HTMLElement.prototype.getBoundingClientRect = realRect;
  });

  const fades = () => ({
    start: screen.queryByTestId("event-tabs-fade-start"),
    end: screen.queryByTestId("event-tabs-fade-end"),
  });

  it("renders no fade when every tab fits (desktop)", () => {
    render(<EventPageTabs eventId="event" />);
    expect(fades()).toEqual({ start: null, end: null });
  });

  it("fades only the side that hides tabs, and follows scrolling", () => {
    metrics = { scrollWidth: 600, clientWidth: 300 };
    render(<EventPageTabs eventId="event" />);
    const scroller = screen.getByTestId("event-tabs-scroller");

    expect(fades().start).toBeNull();
    expect(fades().end).toBeInTheDocument();
    expect(fades().end).toHaveAttribute("aria-hidden", "true");
    expect(fades().end).toHaveClass("pointer-events-none");

    scroller.scrollLeft = 150;
    fireEvent.scroll(scroller);
    expect(fades().start).toBeInTheDocument();
    expect(fades().end).toBeInTheDocument();

    scroller.scrollLeft = 300;
    fireEvent.scroll(scroller);
    expect(fades().start).toBeInTheDocument();
    expect(fades().end).toBeNull();
  });

  it("re-evaluates the fades when the viewport is resized", () => {
    render(<EventPageTabs eventId="event" />);
    expect(fades().end).toBeNull();

    metrics = { scrollWidth: 600, clientWidth: 300 };
    fireEvent(window, new Event("resize"));
    expect(fades().end).toBeInTheDocument();

    metrics = { scrollWidth: 600, clientWidth: 900 };
    fireEvent(window, new Event("resize"));
    expect(fades()).toEqual({ start: null, end: null });
  });

  it("marks the active tab and scrolls it into view when it is off-screen", () => {
    mockPathname = "/events/event/faqs";
    metrics = { scrollWidth: 600, clientWidth: 300 };
    activeTabRect = { left: 500, width: 60 };
    render(<EventPageTabs eventId="event" />);

    expect(screen.getByRole("link", { name: "FAQs" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current");
    // 0 + (500 - 16) - (300 - 60) / 2
    expect(screen.getByTestId("event-tabs-scroller").scrollLeft).toBe(364);
    expect(fades().start).toBeInTheDocument();
  });

  it("does not move the row when the active tab is already visible", () => {
    metrics = { scrollWidth: 600, clientWidth: 300 };
    render(<EventPageTabs eventId="event" />);
    expect(screen.getByTestId("event-tabs-scroller").scrollLeft).toBe(0);
  });

  it("scrolls to the newly active tab after navigation", () => {
    metrics = { scrollWidth: 600, clientWidth: 300 };
    const { rerender } = render(<EventPageTabs eventId="event" />);
    expect(screen.getByTestId("event-tabs-scroller").scrollLeft).toBe(0);

    mockPathname = "/events/event/voting";
    activeTabRect = { left: 420, width: 70 };
    rerender(<EventPageTabs eventId="event" />);

    expect(screen.getByRole("link", { name: "Voting" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByTestId("event-tabs-scroller").scrollLeft).toBe(289);
  });
});
