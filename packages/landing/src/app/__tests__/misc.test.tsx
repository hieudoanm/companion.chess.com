import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

describe('root layout', () => {
  it('renders', async () => {
    const mod = await import('../layout');
    const el = await mod.default({ children: null });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toBeTruthy();
  });
});

describe('not-found', () => {
  it('renders', async () => {
    const mod = await import('../not-found');
    const el = await mod.default();
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toBeTruthy();
  });
});

describe('loading', () => {
  it('renders', async () => {
    const mod = await import('../loading');
    const el = await mod.default();
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toBeTruthy();
  });
});

describe('error', () => {
  it('renders', async () => {
    const mod = await import('../error');
    const el = await mod.default({
      error: new Error('x'),
      reset: () => undefined,
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toBeTruthy();
  });
});

describe('global-error', () => {
  it('renders', async () => {
    const mod = await import('../global-error');
    const el = await mod.default({
      error: new Error('x'),
      reset: () => undefined,
    });
    const html = renderToStaticMarkup(el as ReactElement);
    expect(html).toBeTruthy();
  });
});
