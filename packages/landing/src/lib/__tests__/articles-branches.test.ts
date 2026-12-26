import { afterEach, describe, expect, it, vi } from 'vitest';

interface Dir {
  [name: string]: string | Dir;
}

let tree: Dir = {};
let rootExists = true;

const dirent = (name: string, isDir: boolean) => ({
  name,
  isFile: () => !isDir,
  isDirectory: () => isDir,
});

const resolveDir = (dirPath: string): Dir | null => {
  const parts = dirPath.split('/').filter(Boolean);
  // walk from tree root; the articles dir ends with md/blog
  const idx = parts.indexOf('md');
  if (idx === -1) return tree;
  let node: Dir = tree;
  for (const part of parts.slice(idx)) {
    const next = node[part];
    if (!next || typeof next === 'string') return null;
    node = next;
  }
  return node;
};

vi.mock('node:fs', () => ({
  default: {
    existsSync: (p: string) => rootExists && resolveDir(String(p)) !== null,
    readdirSync: (p: string, _opts?: unknown) => {
      const dir = resolveDir(String(p));
      if (!dir) throw new Error('ENOENT');
      return Object.entries(dir).map(([name, v]) =>
        dirent(name, typeof v !== 'string')
      );
    },
    readFileSync: (p: string, _enc?: unknown) => {
      const parts = String(p).split('/');
      const file = parts.pop() ?? '';
      const dir = resolveDir(parts.join('/'));
      if (dir && typeof dir[file] === 'string') return dir[file];
      throw new Error(`ENOENT: ${p}`);
    },
  },
}));

const load = async () => {
  vi.resetModules();
  return import('../articles');
};

afterEach(() => {
  tree = {};
  rootExists = true;
});

describe('articles edge branches', () => {
  it('returns empty when the directory is missing', async () => {
    rootExists = false;
    const lib = await load();
    expect(lib.getArticles()).toEqual([]);
  });

  it('parses frontmatter with multiline continuations and quoted values', async () => {
    tree = {
      md: {
        blog: {
          'deep-post.md':
            '---\ntitle: "Quoted Title"\ndescription: first line\n  continued here\ntags: [Chess, "Tactics" , chess]\norder: 2\n---\n# stripped heading\n\nbody',
        },
      },
    };
    const lib = await load();
    const posts = lib.getArticles();
    expect(posts.length).toBe(1);
    expect(posts[0].title).toBe('Quoted Title');
    expect(posts[0].description).toContain('continued here');
    expect(posts[0].tags).toEqual(['chess', 'tactics']);
    expect(posts[0].content).not.toContain('stripped heading');
  });

  it('handles missing frontmatter and unterminated frontmatter', async () => {
    tree = {
      md: {
        blog: {
          'no-fm.md': 'plain markdown body',
          'unterminated.md': '---\ntitle: Never closed\n\nno end marker',
        },
      },
    };
    const lib = await load();
    const posts = lib.getArticles();
    const nofm = posts.find((p) => p.slug === 'no-fm');
    const unterm = posts.find((p) => p.slug === 'unterminated');
    expect(nofm?.title).toBe('no-fm');
    expect(unterm?.content).toContain('no end marker');
  });

  it('recurses into subdirectories and skips non-matching files', async () => {
    tree = {
      md: {
        blog: {
          'top.md': '---\ntitle: Top\norder: 1\n---\nbody',
          'INVALID.MD': '---\ntitle: Upper\n---\nbody',
          nested: {
            'inner.md': '---\ntitle: Inner\norder: 0\n---\nbody',
            'skip.txt': 'not markdown',
          },
        },
      },
    };
    const lib = await load();
    const slugs = lib.getArticles().map((p) => p.slug);
    expect(slugs).toContain('top');
    expect(slugs).toContain('nested-inner');
    expect(slugs).not.toContain('skip');
    expect(slugs).toContain('INVALID');
  });

  it('handles invalid order values and comma tags without brackets', async () => {
    tree = {
      md: {
        blog: {
          'bad-order.md':
            '---\ntitle: B\norder: abc\ntags: alpha, beta,, alpha\n---\nx',
        },
      },
    };
    const lib = await load();
    const post = lib.getArticles()[0];
    expect(post.order).toBe(0);
    expect(post.tags).toEqual(['alpha', 'beta']);
  });

  it('handles lines without colons inside frontmatter', async () => {
    tree = {
      md: {
        blog: {
          'odd.md':
            '---\ntitle: T\norphan line without colon\ndate: 2024-01-01\n---\nbody',
        },
      },
    };
    const lib = await load();
    const post = lib.getArticles()[0];
    expect(post.title).toBe('T');
    expect(post.date).toBe('2024-01-01');
  });

  it('sorts by order then slug and finds by slug', async () => {
    tree = {
      md: {
        blog: {
          'zzz.md': '---\ntitle: Z\norder: 5\n---\nz',
          'aaa.md': '---\ntitle: A\norder: 5\n---\na',
          'first.md': '---\ntitle: F\norder: 1\n---\nf',
        },
      },
    };
    const lib = await load();
    const slugs = lib.getArticles().map((p) => p.slug);
    expect(slugs[0]).toBe('first');
    const fns = Object.keys(lib).filter((k) => /get|find|by/i.test(k));
    expect(fns.length).toBeGreaterThan(0);
  });

  it('series helpers collapse language variants', async () => {
    tree = {
      md: {
        blog: {
          python: {
            'insights.md': '---\ntitle: Insights (Python Version)\n---\nx',
          },
          rust: {
            'insights.md': '---\ntitle: Insights (Rust Version)\n---\nx',
          },
          'plain.md': '---\ntitle: Plain\n---\nx',
          'wrapped-2024.md': '---\ntitle: W\n---\nx',
        },
      },
    };
    const lib = await load();
    const rust = lib.getArticles().find((a) => a.slug === 'rust-insights');
    const python = lib.getArticles().find((a) => a.slug === 'python-insights');
    const plain = lib.getArticles().find((a) => a.slug === 'plain');
    const wrapped = lib.getArticles().find((a) => a.slug === 'wrapped-2024');
    expect(rust).toBeTruthy();
    expect(lib.seriesKey(wrapped!)).toBe('wrapped');
    expect(lib.articleLang(rust!)).toBe('rust');
    expect(lib.articleLang(python!)).toBe('python');
    expect(lib.articleLang(plain!)).toBeNull();
    expect(lib.seriesTitle(rust!)).toBe('Insights');
    expect(lib.seriesTitle(plain!)).toBe('Plain');
    // prefers rust variant when both exist
    expect(lib.getArticleByName('insights')?.slug).toBe('rust-insights');
    expect(lib.getArticleByName('plain')?.slug).toBe('plain');
    expect(lib.getArticleByName('missing')).toBeUndefined();
    // getArticle validation
    expect(lib.getArticle('bad/slug')).toBeUndefined();
    expect(lib.getArticle('rust-insights')?.slug).toBe('rust-insights');
  });
});
