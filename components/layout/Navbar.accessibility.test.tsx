import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Navbar } from './Navbar';
import { AuthNavbar } from './AuthNavbar';
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => '/about' }));
jest.mock('@/features/user/authentication/redirect/RedirectProvider', () => ({ useRedirect: () => ({ clearReturnUrl: jest.fn(), setReturnUrl: jest.fn() }) }));
jest.mock('@/lib/supabase', () => ({ supabase: { auth: {
  getSession: async () => ({ data: { session: null }, error: null }),
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
} } }));
jest.mock('./AuthNavbarRight', () => ({ AuthNavbarRight: () => null }));
jest.mock('posthog-js', () => ({ reset: jest.fn() }));
test.each([['public', Navbar], ['authenticated', AuthNavbar]] as const)('%s mobile toggle exposes current expanded state and controlled region', async (_name, Component) => {
  render(<Component />);
  const toggle = screen.getByRole('button', { name: 'Toggle menu' });
  await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(document.getElementById(toggle.getAttribute('aria-controls')!)).not.toBeNull();
  fireEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
});
test.each([['public', Navbar], ['authenticated', AuthNavbar]] as const)('%s navbar logo links are named by their destination (L17)', (_name, Component) => {
  render(<Component />);
  const logoLinks = screen.getAllByRole('link', { name: 'MentorMates home' });
  expect(logoLinks.length).toBeGreaterThan(0);
  logoLinks.forEach((link) => expect(link).toHaveAttribute('href', '/'));
  // No link is left with only an image (or nothing) as its name.
  screen.getAllByRole('link').forEach((link) => expect(link).toHaveAccessibleName());
});
test('public navbar never nests a button inside a link or a link inside a button (L17)', async () => {
  const { container } = render(<Navbar />);
  await waitFor(() => expect(screen.getAllByRole('link', { name: 'Submit event' }).length).toBeGreaterThan(0));
  fireEvent.click(screen.getByRole('button', { name: 'Toggle menu' }));
  screen.getAllByRole('link', { name: 'Submit event' }).forEach((link) => expect(link).toHaveAttribute('href', '/events/submit'));
  expect(container.querySelectorAll('a button, button a')).toHaveLength(0);
});
