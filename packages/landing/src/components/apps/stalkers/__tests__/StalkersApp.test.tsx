import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StalkersApp from '../StalkersApp';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('StalkersApp', () => {
  it('renders without crashing', () => {
    const { container } = render(<StalkersApp />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
