import { render, screen, fireEvent } from '@testing-library/react';
import { ProjectFeedbackSection } from './ProjectFeedbackSection';
jest.mock('@/features/projects/components/feedback/FeedbackDisplay', () => ({ __esModule: true, default: ({ projectId }: { projectId: string }) => <div>Feedback for {projectId}</div> }));
test('shared feedback copy, hierarchy and action render on both routes', () => {
  const onGiveFeedback=jest.fn(); render(<ProjectFeedbackSection projectId="fixture" onGiveFeedback={onGiveFeedback} />);
  expect(screen.getByText('Project Feedback')).toBeInTheDocument();
  expect(screen.getByText('Share Your Feedback')).toBeInTheDocument();
  expect(screen.getByText('Feedback for fixture')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Give Feedback'})); expect(onGiveFeedback).toHaveBeenCalledTimes(1);
});

test("lead and teammates see received feedback but no give-feedback call to action", () => {
  const onGiveFeedback = jest.fn();
  render(<ProjectFeedbackSection projectId="fixture" onGiveFeedback={onGiveFeedback} viewerIsTeamMember />);
  expect(screen.getByText("Project Feedback")).toBeInTheDocument();
  expect(screen.getByText("Feedback from mentors and judges will appear here.")).toBeInTheDocument();
  expect(screen.getByText("Feedback for fixture")).toBeInTheDocument();
  expect(screen.queryByText("Share Your Feedback")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Give Feedback" })).not.toBeInTheDocument();
});
test("non-members keep the viewer copy", () => {
  render(<ProjectFeedbackSection projectId="fixture" onGiveFeedback={jest.fn()} viewerIsTeamMember={false} />);
  expect(screen.getByText("See what mentors and peers have said about this project.")).toBeInTheDocument();
  expect(screen.queryByText("Feedback from mentors and judges will appear here.")).not.toBeInTheDocument();
});
