import { act, fireEvent, render, screen } from '@testing-library/react';
import SubmitProjectPage from './page';

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockSearchParams = new URLSearchParams();
const mockUnsubscribe = jest.fn();
const mockGetSession = jest.fn();
const mockSetReturnUrl = jest.fn();
const mockFindExistingEventProjects = jest.fn();
const NO_EXISTING_PROJECTS = { resumableDraftId: null, latestContextusId: null };
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';
let mockAuthCallback: (_event: string, session: unknown) => void;
const session = { user: { id: 'test-user', email: 'qa@example.test', user_metadata: {} } };
jest.mock('next/navigation', () => ({ useSearchParams: () => mockSearchParams, useRouter: () => ({ push: mockPush, replace: mockReplace }) }));
jest.mock('@/features/user/authentication/redirect/RedirectProvider', () => ({ useRedirect: () => ({ setReturnUrlFromCurrentLocation: mockSetReturnUrl }) }));
jest.mock('@/lib/supabase', () => ({ supabase: {
  auth: { getSession: () => mockGetSession(), onAuthStateChange: (callback: typeof mockAuthCallback) => { mockAuthCallback = callback; return { data: { subscription: { unsubscribe: mockUnsubscribe } } }; } },
  from: () => ({ select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }) }),
} }));
jest.mock('@/features/projects/components/forms/NewProjectSubmissionFormSinglePage', () => ({ NewProjectSubmissionFormSinglePage: ({ onDraftSaved }: { onDraftSaved: (id: string) => void }) => <div>Project editor<button onClick={() => onDraftSaved('33333333-3333-4333-8333-333333333333')}>Simulate persisted draft</button></div> }));
jest.mock('@/components/layout/PageContainer', () => ({ PageContainer: ({ children }: {children: React.ReactNode}) => <div>{children}</div>, PageContent: ({ children }: {children: React.ReactNode}) => <div>{children}</div> }));
jest.mock('@/features/projects/components/forms/utils/resumableDraft', () => ({ findExistingEventProjects: (...args: unknown[]) => mockFindExistingEventProjects(...args) }));
jest.mock('@/lib/events/resolve-event-route', () => ({ resolveEventRouteId: async (_client: unknown, slugOrId: string) => `resolved-${slugOrId}` }));

describe('project submission authentication gate', () => {
  beforeEach(() => { jest.clearAllMocks(); mockSearchParams = new URLSearchParams(); window.history.replaceState(null, "", "/projects/submit"); mockGetSession.mockResolvedValue({ data: { session: null } }); mockFindExistingEventProjects.mockResolvedValue(NO_EXISTING_PROJECTS); });
  it('never exposes the editor before authentication resolves and preserves the complete return URL', async () => {
    let finish!: (value: unknown) => void;
    mockGetSession.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    mockSetReturnUrl.mockReturnValue('/projects/submit?eventId=qa-event&source=invite#details');
    render(<SubmitProjectPage />);
    expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
    await act(async () => { finish({ data: { session: null } }); });
    expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to continue' }));
    expect(mockPush).toHaveBeenCalledWith('/login?returnUrl=%2Fprojects%2Fsubmit%3FeventId%3Dqa-event%26source%3Dinvite%23details');
  });
  it('retains the editor but disables it when a session expires and unsubscribes on unmount', async () => {
    mockGetSession.mockResolvedValue({ data: { session } });
    const { unmount } = render(<SubmitProjectPage />);
    expect(await screen.findByText('Project editor')).toBeVisible();
    await act(async () => { mockAuthCallback('SIGNED_OUT', null); });
    expect(screen.getByText('Project editor').closest('fieldset')).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('changes are not being saved');
    expect(screen.getByRole('link', { name: /Sign in again/ })).toHaveAttribute('target', '_blank');
    unmount();
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });
  it('does not restore a stale session after a sign-out event wins the initial lookup race', async () => {
    let finish!: (value: unknown) => void;
    mockGetSession.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<SubmitProjectPage />);
    await act(async () => { mockAuthCallback('SIGNED_OUT', null); finish({ data: { session } }); });
    expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in to continue' })).toBeVisible();
  });
  it('resumes a saved draft from the entry URL after authentication instead of showing a blank creation form', async () => {
    mockSearchParams = new URLSearchParams('draftId=33333333-3333-4333-8333-333333333333');
    mockGetSession.mockResolvedValue({ data: { session } });
    await act(async () => { render(<SubmitProjectPage />); });
    expect(mockReplace).toHaveBeenCalledWith('/projects/33333333-3333-4333-8333-333333333333/edit');
    expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
  });

  it('records saved identity without remounting the editor or dropping URL context', async () => {
    mockGetSession.mockResolvedValue({ data: { session } });
    window.history.replaceState(null, '', '/projects/submit?source=invite#details');
    const { rerender } = render(<SubmitProjectPage />);
    await screen.findByText('Project editor');
    fireEvent.click(screen.getByRole('button', { name: 'Simulate persisted draft' }));
    expect(window.location.search).toBe('?source=invite&draftId=33333333-3333-4333-8333-333333333333');
    expect(window.location.hash).toBe('#details');
    mockSearchParams = new URLSearchParams(window.location.search);
    rerender(<SubmitProjectPage />);
    expect(screen.getByText('Project editor')).toBeVisible();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('does not rewrite another route when a pending save finishes after navigation', async () => {
    mockGetSession.mockResolvedValue({ data: { session } });
    render(<SubmitProjectPage />);
    await screen.findByText('Project editor');
    window.history.replaceState(null, '', '/projects?event=other');
    fireEvent.click(screen.getByRole('button', { name: 'Simulate persisted draft' }));
    expect(window.location.pathname + window.location.search).toBe('/projects?event=other');
  });

  describe('resuming an existing draft instead of starting a duplicate', () => {
    it('sends the user to their existing draft for the event', async () => {
      mockSearchParams = new URLSearchParams('eventId=qa-event');
      mockGetSession.mockResolvedValue({ data: { session } });
      mockFindExistingEventProjects.mockResolvedValue({ resumableDraftId: DRAFT_ID, latestContextusId: null });
      await act(async () => { render(<SubmitProjectPage />); });
      expect(mockFindExistingEventProjects).toHaveBeenCalledWith(expect.anything(), 'resolved-qa-event');
      expect(mockReplace).toHaveBeenCalledWith(`/projects/${DRAFT_ID}/edit`);
      expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
    });

    it('keeps the blank editor hidden until the draft lookup settles', async () => {
      let finish!: (value: unknown) => void;
      mockSearchParams = new URLSearchParams('eventId=qa-event');
      mockGetSession.mockResolvedValue({ data: { session } });
      mockFindExistingEventProjects.mockReturnValue(new Promise(resolve => { finish = resolve; }));
      await act(async () => { render(<SubmitProjectPage />); });
      expect(screen.queryByText('Project editor')).not.toBeInTheDocument();
      await act(async () => { finish(NO_EXISTING_PROJECTS); });
      expect(screen.getByText('Project editor')).toBeVisible();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('shows a blank editor when the user has no draft (only submitted projects or none)', async () => {
      mockSearchParams = new URLSearchParams('eventId=qa-event');
      mockGetSession.mockResolvedValue({ data: { session } });
      mockFindExistingEventProjects.mockResolvedValue({ resumableDraftId: null, latestContextusId: 'ctx-1' });
      render(<SubmitProjectPage />);
      expect(await screen.findByText('Project editor')).toBeVisible();
      expect(screen.getByText('ctx-1')).toBeVisible();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('looks for an event-less draft when no event is given', async () => {
      mockGetSession.mockResolvedValue({ data: { session } });
      mockFindExistingEventProjects.mockResolvedValue({ resumableDraftId: DRAFT_ID, latestContextusId: null });
      await act(async () => { render(<SubmitProjectPage />); });
      expect(mockFindExistingEventProjects).toHaveBeenCalledWith(expect.anything(), null);
      expect(mockReplace).toHaveBeenCalledWith(`/projects/${DRAFT_ID}/edit`);
    });

    it('does not look up drafts when the entry URL already names one, or before sign-in', async () => {
      mockSearchParams = new URLSearchParams('draftId=33333333-3333-4333-8333-333333333333');
      mockGetSession.mockResolvedValue({ data: { session } });
      const first = render(<SubmitProjectPage />);
      await act(async () => {});
      expect(mockFindExistingEventProjects).not.toHaveBeenCalled();
      first.unmount();

      mockSearchParams = new URLSearchParams('eventId=qa-event');
      mockGetSession.mockResolvedValue({ data: { session: null } });
      render(<SubmitProjectPage />);
      await act(async () => {});
      expect(mockFindExistingEventProjects).not.toHaveBeenCalled();
    });

    it('looks up once: the draft this editor creates never pulls the user away after signing back in', async () => {
      mockSearchParams = new URLSearchParams('eventId=qa-event');
      mockGetSession.mockResolvedValue({ data: { session } });
      render(<SubmitProjectPage />);
      await screen.findByText('Project editor');
      expect(mockFindExistingEventProjects).toHaveBeenCalledTimes(1);

      mockFindExistingEventProjects.mockResolvedValue({ resumableDraftId: DRAFT_ID, latestContextusId: null });
      await act(async () => { mockAuthCallback('SIGNED_OUT', null); });
      await act(async () => { mockAuthCallback('SIGNED_IN', session); });
      await act(async () => { mockAuthCallback('TOKEN_REFRESHED', { ...session }); });

      expect(mockFindExistingEventProjects).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
      expect(screen.getByText('Project editor')).toBeVisible();
    });
  });

});
