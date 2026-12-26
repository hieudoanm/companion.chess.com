import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AppHeader, formatGeneratedAt } from '../header';

const base = {
  subtitle: 'sub',
  generatedAt: '2024-05-01T12:30:00Z',
  scriptUrls: [{ label: 'Python', href: 'https://x' }],
};

describe('AppHeader', () => {
  it('renders avatar and linked name when present', () => {
    render(
      <AppHeader
        {...base}
        fallbackName="FB"
        player={
          {
            name: 'Hikaru',
            avatar: 'https://a/x.png',
            url: 'https://chess.com/member/x',
          } as never
        }
      />
    );
    expect(document.querySelector('img')).toBeTruthy();
    expect(
      screen.getByText('Hikaru').closest('a')?.getAttribute('href')
    ).toContain('chess.com');
  });

  it('renders fallback name without avatar or url', () => {
    render(
      <AppHeader {...base} fallbackName="Fallback" player={{} as never} />
    );
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText('Fallback')).toBeTruthy();
  });

  it('renders without script urls', () => {
    render(
      <AppHeader
        {...base}
        scriptUrls={[]}
        fallbackName="FB"
        player={{ name: 'N' } as never}
      />
    );
    expect(screen.queryByText('Python notebook')).toBeNull();
  });
});

describe('formatGeneratedAt', () => {
  it('formats iso in utc', () => {
    expect(formatGeneratedAt('2024-05-01T12:30:00Z')).toContain('2024');
    expect(formatGeneratedAt('2024-05-01T12:30:00Z')).toContain('UTC');
  });
});
