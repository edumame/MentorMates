import { render, screen } from "@testing-library/react";
import type { Project } from "@/lib/types";
import { VotableProjectCard } from "./votable-project-card";

jest.mock("./vote-button", () => ({ VoteButton: () => <button>Vote</button> }));

const project: Project = {
  id: "project-1", project_name: "Alpha", project_description: "Description",
  lead_name: "Project lead", lead_email: "", event_id: "event-1", track_ids: [],
  created_at: "2026-01-01T00:00:00Z", submitted: true, teammates: [],
};

const show = (project_description: string) =>
  render(
    <VotableProjectCard project={{ ...project, project_description }} hasVoted={false}
      toggleVoteAction={async () => true} canVote />
  );

describe("VotableProjectCard description snippet (audit M10)", () => {
  it("shows a Markdown description as plain text", () => {
    show("## Heading\n> A **bold** description with [link](https://example.com)\n\n- item");
    expect(screen.getByText("Heading A bold description with link item")).toBeInTheDocument();
    expect(screen.queryByText(/[#*>\]]|https:/)).not.toBeInTheDocument();
  });

  it.each(["", "  \n", "---", "<br/>"])("renders no snippet for the text-free description %p", (description) => {
    const { container } = show(description);
    expect(container.querySelector("p.line-clamp-2")).not.toBeInTheDocument();
  });
});
