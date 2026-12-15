import { render, screen } from "@testing-library/react";
import { UserProjectSection } from "./user-project-section";

jest.mock("@/features/projects/components/displays/cover-image-with-fallback", () => ({
  CoverImageWithFallback: () => null,
}));

const project = {
  id: "p1",
  project_name: "Relief Map",
  project_description: null,
  cover_image_url: null,
  submitted: false,
  submitted_at: null,
  created_at: null,
};

describe("UserProjectSection (L5)", () => {
  it("shows a note without its own submit action when there is no project yet", () => {
    render(<UserProjectSection projects={[]} />);

    expect(screen.getByText("You haven't submitted a project yet")).toBeInTheDocument();
    // The header's "Submit Project" button is the only entry point.
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lists existing projects with edit and view links only", () => {
    render(<UserProjectSection projects={[project]} />);

    expect(screen.getByText("Your Project")).toBeInTheDocument();
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/projects/p1/edit",
      "/projects/p1",
    ]);
  });
});
