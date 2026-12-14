import { render, screen } from "@testing-library/react";
import { ProjectBoardContext } from "@/lib/types";
import ProjectBoard from "./ProjectBoard";

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));

// M12: the event gallery empty state must not tell non-submitting roles to submit.
const showEmptyGallery = (viewerRole?: string | null) =>
  render(
    <ProjectBoard
      isLoading={false}
      projectList={[]}
      projectBoardContext={ProjectBoardContext.EventGallery}
      viewerRole={viewerRole}
    />
  );

describe("ProjectBoard event gallery empty state", () => {
  it.each(["participant", null, undefined])(
    "keeps the participant copy and Submit action for viewerRole=%p",
    (viewerRole) => {
      showEmptyGallery(viewerRole);
      expect(screen.getByRole("heading", { name: "No project yet" })).toBeInTheDocument();
      expect(
        screen.getByText("Join the event to submit a project or create a project directly.")
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Submit a project" })).toHaveAttribute(
        "href",
        "/projects/submit"
      );
    }
  );

  it.each(["judge", "mentor", "organizer", "admin"])(
    "does not tell a %s to join or submit, and shows no Submit button",
    (viewerRole) => {
      showEmptyGallery(viewerRole);
      expect(
        screen.getByRole("heading", { name: "No projects have been submitted yet" })
      ).toBeInTheDocument();
      expect(screen.queryByText(/Join the event to submit/)).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /submit a project/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    }
  );

  it("leaves the My Projects empty state untouched by the viewer role", () => {
    render(
      <ProjectBoard
        isLoading={false}
        projectList={[]}
        projectBoardContext={ProjectBoardContext.MyProjects}
        viewerRole="judge"
      />
    );
    expect(screen.getByText("You are not currently part of any projects.")).toBeInTheDocument();
  });
});
