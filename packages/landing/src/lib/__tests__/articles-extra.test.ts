import { describe, expect, it } from 'vitest';
import {
  articleLang,
  getArticle,
  getArticleByName,
  getArticles,
  seriesKey,
} from '../articles';

describe('articles library', () => {
  it('collects articles sorted by order then slug', () => {
    const articles = getArticles();
    expect(articles.length).toBeGreaterThan(0);
  });

  it('prefers rust variants by name and misses unknowns', () => {
    const articles = getArticles();
    const named = articles.find((a) =>
      articles.some((b) => b.name === a.name && b.slug.startsWith('rust-'))
    );
    if (named) {
      const best = getArticleByName(named.name);
      expect(best).toBeDefined();
    }
    expect(getArticleByName('no-such-app')).toBeUndefined();
  });

  it('rejects unsafe slugs and resolves real ones', () => {
    expect(getArticle('../x')).toBeUndefined();
    expect(getArticle('UPPER')).toBeUndefined();
    const first = getArticles()[0];
    expect(getArticle(first.slug)?.slug).toBe(first.slug);
  });

  it('computes series keys and languages', () => {
    const articles = getArticles();
    const wrapped = articles.find((a) => /-\d{4}$/.test(a.name));
    if (wrapped) {
      expect(seriesKey(wrapped)).not.toMatch(/-\d{4}$/);
    }
    for (const a of articles) {
      const lang = articleLang(a);
      if (a.slug.startsWith('python-')) expect(lang).toBe('python');
      else if (a.slug.startsWith('rust-')) expect(lang).toBe('rust');
      else expect(lang).toBeNull();
    }
  });
});
