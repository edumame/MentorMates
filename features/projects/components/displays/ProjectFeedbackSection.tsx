import { MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import FeedbackDisplay from '@/features/projects/components/feedback/FeedbackDisplay';

export const PROJECT_FEEDBACK_VIEWER_COPY = "See what mentors and peers have said about this project.";
export const PROJECT_FEEDBACK_TEAM_COPY = "Feedback from mentors and judges will appear here.";

interface ProjectFeedbackSectionProps {
  projectId: string;
  onGiveFeedback: () => void;
  /**
   * The viewer is the project's lead or a teammate: they see the feedback
   * their project received, never a prompt to review their own work.
   */
  viewerIsTeamMember?: boolean;
}

/** Shared non-sensitive feedback presentation on public and authenticated details. */
export function ProjectFeedbackSection({ projectId, onGiveFeedback, viewerIsTeamMember = false }: ProjectFeedbackSectionProps) {
  return <div className="space-y-8">
    <Card><CardHeader>
      <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />Project Feedback</CardTitle>
      <p className="text-sm text-gray-600">{viewerIsTeamMember ? PROJECT_FEEDBACK_TEAM_COPY : PROJECT_FEEDBACK_VIEWER_COPY}</p>
    </CardHeader><CardContent><FeedbackDisplay projectId={projectId} showTitle={false} /></CardContent></Card>
    {!viewerIsTeamMember && <Card><CardHeader>
      <CardTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5" />Share Your Feedback</CardTitle>
      <p className="text-sm text-gray-600">Help this project improve by sharing your thoughts, suggestions, and ideas.</p>
    </CardHeader><CardContent>
      <Button onClick={onGiveFeedback} className="w-full bg-[#4B89EF] hover:bg-[#3F77D3] text-white"><MessageSquare className="mr-2 h-4 w-4" />Give Feedback</Button>
    </CardContent></Card>}
  </div>;
}
