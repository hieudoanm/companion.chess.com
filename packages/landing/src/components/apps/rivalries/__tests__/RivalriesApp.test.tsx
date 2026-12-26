import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RivalriesApp from '../RivalriesApp';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('RivalriesApp', () => {
  it('renders without crashing', () => {
    const { container } = render(<RivalriesApp />);
    expect(container.innerHTML.length).toBeGreaterThan(0);
  });
});
