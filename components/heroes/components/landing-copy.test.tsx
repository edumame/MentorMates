import fs from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import { EVENTS_HOSTED_LABEL, EVENTS_HOSTED_MIN } from "@/lib/config/site";
import { LandingHero } from "../LandingHero";
import { Impact } from "./Impact";
import { Work } from "./Work";

jest.mock("next/image", () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

// Featured fetches live events; it is irrelevant to the copy and CTA markup.
jest.mock("./Featured", () => ({ Featured: () => null }));

beforeAll(() => {
  class Observer {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.assign(window, {
    IntersectionObserver: Observer,
    ResizeObserver: Observer,
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  });
});

describe("landing event-count copy (audit L2)", () => {
  it("derives the label from the one shared figure", () => {
    expect(EVENTS_HOSTED_LABEL).toBe(`${EVENTS_HOSTED_MIN}+`);
  });

  it("quotes the shared figure in the How-it-works and Impact sections", () => {
    render(<Work />);
    expect(screen.getAllByText(new RegExp(`Browse ${EVENTS_HOSTED_MIN}\\+ events`)).length).toBeGreaterThan(0);

    const { container } = render(<Impact />);
    expect(container).toHaveTextContent(`hosted over ${EVENTS_HOSTED_MIN} events`);
    expect(screen.getByText("Events Hosted")).toBeInTheDocument();
  });

  it.each(["Work.tsx", "Impact.tsx"])("%s hard-codes no event count", (file) => {
    const source = fs.readFileSync(path.join(__dirname, file), "utf8");
    expect(source).not.toMatch(/\d+\+? events/i);
    expect(source).not.toMatch(/"\d+\+", label: "Events Hosted"/);
  });
});

describe("landing calls to action (audit L17)", () => {
  it.each([
    ["Work", <Work key="work" />, "/join"],
    ["Impact", <Impact key="impact" />, "/join"],
    ["LandingHero", <LandingHero key="hero" />, "/login"],
  ])("%s renders its CTA as a link without a nested button", (_name, element, href) => {
    const { container } = render(element);
    expect(container.querySelector("a button, button a")).toBeNull();
    expect(screen.getAllByRole("link", { name: /get started/i })[0]).toHaveAttribute("href", href);
  });
});
