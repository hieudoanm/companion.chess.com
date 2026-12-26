import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VersusMastersApp from '../VersusMastersApp';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('VersusMastersApp', () => {
  it('renders without crashing', () => {
    const { container } = render(<VersusMastersApp />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
