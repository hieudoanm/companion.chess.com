import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import WrappedApp from '../WrappedApp';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('WrappedApp', () => {
  it('renders without crashing', () => {
    const { container } = render(<WrappedApp />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
