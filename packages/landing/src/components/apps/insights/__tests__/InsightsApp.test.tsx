import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import InsightsApp from '../InsightsApp';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('InsightsApp', () => {
  it('renders without crashing', () => {
    const { container } = render(<InsightsApp />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
