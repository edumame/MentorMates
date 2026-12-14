import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import type { EventSubmissionField, Project } from '@/lib/types';
import { toast } from '@/lib/hooks/use-toast';
import { NewProjectSubmissionFormSinglePage } from './NewProjectSubmissionFormSinglePage';
import DraftProjectSubmissionFormSinglePage from './DraftProjectSubmissionFormSinglePage';
import { PREVIEW_DESCRIPTION_PLACEHOLDER } from './components/ProjectPreviewCard';
import {
  LEGACY_PROJECT_NAME_PLACEHOLDER,
  PROJECT_DESCRIPTION_PLACEHOLDER,
  PROJECT_NAME_PLACEHOLDER,
} from './utils/submissionFieldPlaceholders';

const mockFlushSave = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/lib/supabase', () => {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'insert', 'update']) {
    query[method] = () => query;
  }
  query.maybeSingle = async () => ({ data: null, error: null });
  query.single = async () => ({ data: null, error: null });
  query.then = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
  return {
    supabase: {
      from: () => query,
      auth: { getSession: async () => ({ data: { session: null } }) },
    },
  };
});
jest.mock('@/lib/hooks/use-admin', () => ({ useAdmin: () => false }));
jest.mock('@/lib/hooks/use-toast', () => ({ toast: jest.fn() }));
// Exposes how many participants the form has loaded: the solo prompt only
// applies once they are in, so tests wait on this before publishing.
jest.mock('@/components/utils/UserSearchWithInvite', () => ({
  __esModule: true,
  default: ({ allTags }: { allTags: string[] }) => <div data-testid="participant-count">{allTags.length}</div>,
}));
jest.mock('@/components/events/event-card', () => ({ EventCard: () => null }));
jest.mock('@/components/projects/ProjectDescription', () => ({ ProjectDescription: () => null }));
jest.mock('@mui/icons-material', () => ({ TextFields: () => null }));
jest.mock('@/features/intake-forms/components/ParticipantIntakeDialog', () => ({ ParticipantIntakeDialog: () => null }));
jest.mock('@/features/projects/components/displays/cover-image-with-fallback', () => ({ CoverImageWithFallback: () => null }));
jest.mock('@/features/projects/components/displays/ProjectFieldEntriesSection', () => ({ ProjectFieldEntriesSection: () => null }));
jest.mock('@/features/projects/components/forms/hooks/useProjectSubmissionAutosave', () => ({
  useProjectSubmissionAutosave: () => ({ lastSaved: null, flushSave: mockFlushSave, isSaving: false }),
}));

const EVENT_ID = 'event-1';
// One registered participant who is not on the team: publishing asks "Submitting solo?".
const participants = [{ user_id: 'u2', display_name: 'Pat', email: 'pat@example.com' }];

const mockApi = (fields: EventSubmissionField[] = []) => {
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ fields, users: participants }),
  })) as unknown as typeof fetch;
};

const draftProject = (overrides: Partial<Project> = {}) =>
  ({
    id: 'project-1',
    event_id: EVENT_ID,
    teammates: [],
    submitted: false,
    created_at: '2026-03-04T12:00:00Z',
    ...overrides,
  }) as unknown as Project;

const forms = [
  ['New', () => <NewProjectSubmissionFormSinglePage userEmail="lead@example.com" leadName="Lead" eventId={EVENT_ID} />],
  ['Draft', (project: Project = draftProject()) => (
    <DraftProjectSubmissionFormSinglePage
      projectId="project-1"
      session={null as Session | null}
      canEdit
      project={project}
    />
  )],
] as const;

const nameInput = () => screen.findByLabelText('Project name') as Promise<HTMLInputElement>;
const descriptionInput = () => screen.getByLabelText('Project Description') as HTMLTextAreaElement;
const publish = async () => {
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Publish project' })[0]);
  });
};
const soloPrompt = () => screen.queryByText('Submitting solo?');
const waitForParticipants = () =>
  waitFor(() => expect(screen.getByTestId('participant-count')).toHaveTextContent(String(participants.length)));

beforeEach(() => {
  (toast as jest.Mock).mockClear();
  mockFlushSave.mockReset();
  // Stops the publish flow right after validation and the solo prompt.
  mockFlushSave.mockResolvedValue(false);
  mockApi();
});

describe.each(forms)('%s form publish validation order (M3)', (_name, renderForm) => {
  it('reports the missing project name once and does not ask about teammates', async () => {
    render(renderForm());
    await nameInput();
    await waitForParticipants();
    await publish();

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      title: 'Invalid Project Name',
      description: 'Project name must be at least 2 characters long.',
      variant: 'destructive',
    });
    expect(soloPrompt()).not.toBeInTheDocument();
    expect(mockFlushSave).not.toHaveBeenCalled();
  });

  it('treats a whitespace-only or one-character name as missing', async () => {
    render(renderForm());
    fireEvent.change(await nameInput(), { target: { value: '  a ' } });
    await waitForParticipants();
    await publish();

    expect(toast).toHaveBeenCalledTimes(1);
    expect((toast as jest.Mock).mock.calls[0][0].title).toBe('Invalid Project Name');
    expect(soloPrompt()).not.toBeInTheDocument();
  });

  it('reports a missing required field before asking about teammates', async () => {
    render(renderForm());
    fireEvent.change(await nameInput(), { target: { value: 'Relief Map' } });
    await waitForParticipants();
    await publish();

    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({
      title: 'Missing required answer',
      description: 'Please answer "Project Description" before publishing.',
      variant: 'destructive',
    });
    expect(soloPrompt()).not.toBeInTheDocument();
    expect(mockFlushSave).not.toHaveBeenCalled();
  });

  it('keeps the link check ahead of the teammate prompt', async () => {
    render(renderForm());
    fireEvent.change(await nameInput(), { target: { value: 'Relief Map' } });
    fireEvent.change(descriptionInput(), { target: { value: 'Maps relief routes.' } });
    fireEvent.change(screen.getByLabelText('Project URL (Optional)'), { target: { value: 'javascript:alert(1)' } });
    await waitForParticipants();
    await publish();

    expect(toast).toHaveBeenCalledTimes(1);
    expect((toast as jest.Mock).mock.calls[0][0].title).toBe('Check your links');
    expect(soloPrompt()).not.toBeInTheDocument();
  });

  it('asks about teammates only once the form is valid, then continues on "Submit solo"', async () => {
    render(renderForm());
    fireEvent.change(await nameInput(), { target: { value: 'Relief Map' } });
    fireEvent.change(descriptionInput(), { target: { value: 'Maps relief routes.' } });
    await waitForParticipants();
    await publish();
    expect(soloPrompt()).toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
    expect(mockFlushSave).not.toHaveBeenCalled();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit solo' }));
    });
    expect(mockFlushSave).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('does not mount its own toaster (the app root already has one)', async () => {
    const { container } = render(renderForm());
    await nameInput();
    expect(container.querySelector('[role="region"][aria-label^="Notifications"]')).toBeNull();
  });
});

describe.each(forms)('%s form preview card (M4)', (_name, renderForm) => {
  const card = () => screen.getByTestId('project-preview-card');

  it('shows a neutral empty state instead of sample content', async () => {
    render(renderForm());
    await nameInput();

    expect(card()).toHaveTextContent(PROJECT_NAME_PLACEHOLDER);
    expect(card()).toHaveTextContent(PREVIEW_DESCRIPTION_PLACEHOLDER);
    expect(card()).toHaveTextContent('Draft');
    expect(screen.getByLabelText('0 likes')).toHaveTextContent('0');
    expect(screen.getByLabelText('0 comments')).toHaveTextContent('0');
    expect(card()).not.toHaveTextContent('Relief Map');
    expect(card()).not.toHaveTextContent(/raffle/i);
    expect(card()).not.toHaveTextContent('36');
    expect(card()).not.toHaveTextContent('11 Jan 2025');
  });

  it('mirrors what is typed', async () => {
    render(renderForm());
    fireEvent.change(await nameInput(), { target: { value: 'Tide Tracker' } });
    fireEvent.change(descriptionInput(), { target: { value: 'Predicts local tides.' } });

    expect(card()).toHaveTextContent('Tide Tracker');
    expect(card()).toHaveTextContent('Predicts local tides.');
    expect(card()).not.toHaveTextContent(PROJECT_NAME_PLACEHOLDER);
    expect(card()).not.toHaveTextContent(PREVIEW_DESCRIPTION_PLACEHOLDER);
  });

  it('puts the form before the preview so mobile shows the fields first', async () => {
    render(renderForm());
    const input = await nameInput();
    const layout = screen.getByTestId('submission-form-layout');

    // wrap-reverse is what used to lift the preview above the form on mobile.
    expect(layout.className).not.toContain('flex-wrap-reverse');
    expect(layout.className.split(/\s+/)).toContain('flex-wrap');
    expect(layout).toContainElement(input);
    expect(layout).toContainElement(card());
    expect(
      input.compareDocumentPosition(card()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});

describe('Draft form preview card details', () => {
  const renderDraft = forms[1][1];

  it('shows the project creation date and published visibility instead of fixed sample values', async () => {
    render(renderDraft(draftProject({ submitted: true, is_private: true } as Partial<Project>)));
    await nameInput();
    const card = screen.getByTestId('project-preview-card');
    expect(card).toHaveTextContent('Mar 4, 2026');
    expect(card).toHaveTextContent('Private');
    expect(card).not.toHaveTextContent('Draft');
  });
});

describe.each(forms)('%s form field placeholders (M5)', (_name, renderForm) => {
  const field = (key: string, label: string, field_type: string, placeholder: string | null, sort_order: number) =>
    ({ id: `f-${key}`, key, label, field_type, placeholder, sort_order, event_id: EVENT_ID, required: true, is_active: true }) as EventSubmissionField;

  it('uses a name placeholder for the name and a description placeholder for the description', async () => {
    render(renderForm());
    expect(await nameInput()).toHaveAttribute('placeholder', PROJECT_NAME_PLACEHOLDER);
    expect(descriptionInput()).toHaveAttribute('placeholder', PROJECT_DESCRIPTION_PLACEHOLDER);
    expect(screen.queryByPlaceholderText(LEGACY_PROJECT_NAME_PLACEHOLDER)).not.toBeInTheDocument();
  });

  it('replaces the legacy name placeholder stored on existing events and fills a missing description one', async () => {
    const fields = [
      field('project_name', 'Project name', 'short_text', LEGACY_PROJECT_NAME_PLACEHOLDER, 0),
      field('project_description', 'Project Description', 'long_text', null, 1),
    ];
    mockApi(fields);
    render(
      _name === 'New'
        ? renderForm()
        : forms[1][1](draftProject({ has_submission_field_config: true, submission_fields: fields } as Partial<Project>))
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Project name')).toHaveAttribute('placeholder', PROJECT_NAME_PLACEHOLDER)
    );
    expect(descriptionInput()).toHaveAttribute('placeholder', PROJECT_DESCRIPTION_PLACEHOLDER);
    expect(screen.queryByPlaceholderText(LEGACY_PROJECT_NAME_PLACEHOLDER)).not.toBeInTheDocument();
  });
});
