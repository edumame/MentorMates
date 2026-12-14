import { render, screen } from "@testing-library/react";
import { PREVIEW_DESCRIPTION_PLACEHOLDER, ProjectPreviewCard } from "./ProjectPreviewCard";
import { PROJECT_NAME_PLACEHOLDER } from "../utils/submissionFieldPlaceholders";

jest.mock("@/features/projects/components/displays/cover-image-with-fallback", () => ({
  CoverImageWithFallback: ({ src }: { src: string }) => <div data-testid="cover" data-src={src} />,
}));

const renderCard = (props: Partial<Parameters<typeof ProjectPreviewCard>[0]> = {}) =>
  render(
    <ProjectPreviewCard
      projectName=""
      projectDescription=""
      memberCount={1}
      statusLabel="Draft"
      {...props}
    />
  );

const card = () => screen.getByTestId("project-preview-card");
const avatars = () => card().querySelectorAll(".rounded-full.bg-gray-300");

describe("ProjectPreviewCard", () => {
  it("shows neutral placeholders and zero counts before anything is typed", () => {
    renderCard();
    expect(screen.getByRole("heading", { name: PROJECT_NAME_PLACEHOLDER })).toBeInTheDocument();
    expect(screen.getByText(PREVIEW_DESCRIPTION_PLACEHOLDER)).toBeInTheDocument();
    expect(screen.getByLabelText("0 likes")).toHaveTextContent(/^0$/);
    expect(screen.getByLabelText("0 comments")).toHaveTextContent(/^0$/);
    expect(card()).not.toHaveTextContent("Relief Map");
    expect(card()).not.toHaveTextContent(/raffle/i);
    expect(screen.queryByTestId("cover")).not.toBeInTheDocument();
  });

  it("treats whitespace-only input as empty", () => {
    renderCard({ projectName: "   ", projectDescription: "\n  " });
    expect(screen.getByRole("heading", { name: PROJECT_NAME_PLACEHOLDER })).toBeInTheDocument();
    expect(screen.getByText(PREVIEW_DESCRIPTION_PLACEHOLDER)).toBeInTheDocument();
  });

  it("shows the typed name, description, cover and status", () => {
    renderCard({
      projectName: "Tide Tracker",
      projectDescription: "Predicts local tides.",
      coverImageUrl: "https://cdn.example/cover.png",
      statusLabel: "Public",
    });
    expect(screen.getByRole("heading", { name: "Tide Tracker" })).toBeInTheDocument();
    expect(screen.getByText("Predicts local tides.")).toBeInTheDocument();
    expect(screen.getByTestId("cover")).toHaveAttribute("data-src", "https://cdn.example/cover.png");
    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(screen.queryByText(PROJECT_NAME_PLACEHOLDER)).not.toBeInTheDocument();
    expect(screen.queryByText(PREVIEW_DESCRIPTION_PLACEHOLDER)).not.toBeInTheDocument();
  });

  it("formats a date string or Date and hides the date when missing or invalid", () => {
    const { unmount } = renderCard({ date: "2026-03-04T12:00:00Z" });
    expect(card()).toHaveTextContent("Mar 4, 2026");
    unmount();

    const second = renderCard({ date: new Date(2026, 11, 14) });
    expect(card()).toHaveTextContent("Dec 14, 2026");
    second.unmount();

    for (const date of [null, undefined, "", "not a date"]) {
      const view = renderCard({ date });
      expect(card()).not.toHaveTextContent(/\d{4}/);
      expect(card()).not.toHaveTextContent("Invalid Date");
      view.unmount();
    }
  });

  it.each([
    [1, 1],
    [3, 3],
    [4, 4],
    [9, 4],
    [0, 0],
    [-2, 0],
  ])("draws %i member(s) as %i avatar(s), capped at four", (memberCount, expected) => {
    renderCard({ memberCount });
    expect(avatars()).toHaveLength(expected);
  });
});
