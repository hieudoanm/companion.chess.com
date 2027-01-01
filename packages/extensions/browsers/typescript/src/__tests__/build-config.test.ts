import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const readPackageFile = (path: string): string =>
  readFileSync(resolve(process.cwd(), path), 'utf8');

const readManifest = (version: 'v2' | 'v3') =>
  JSON.parse(readPackageFile(`public/manifest/${version}/manifest.json`)) as {
    name?: string;
    version?: string;
    action?: unknown;
    browser_action?: unknown;
    permissions?: string[];
    host_permissions?: string[];
    browser_specific_settings?: { gecko?: { id?: string } };
  };

describe('build packaging configuration', () => {
  it('uses the Chess.com Companion product and artifact names', () => {
    const packageJson = JSON.parse(readPackageFile('package.json')) as {
      name?: string;
    };
    const makefile = readPackageFile('Makefile');

    expect(packageJson.name).toBe('@companion.chess.com/browser');
    expect(makefile).toContain('NAME = @companion.chess.com/browser');
    for (const version of ['v2', 'v3'] as const) {
      expect(readManifest(version).name).toBe('Chess.com Companion');
    }
  });

  it('keeps manifest names and versions synchronized', () => {
    const v2 = readManifest('v2');
    const v3 = readManifest('v3');

    expect(v2.name).toBe(v3.name);
    expect(v2.version).toBe(v3.version);
    expect(v2.browser_specific_settings?.gecko?.id).toBe(
      '@companion.chess.com/browser@hieudoanm.github.io'
    );
  });

  it('scopes Chess.com API access to api.chess.com', () => {
    expect(readManifest('v2').permissions).toContain('https://api.chess.com/*');
    expect(readManifest('v3').host_permissions).toContain(
      'https://api.chess.com/*'
    );
    expect(readManifest('v3').host_permissions).not.toContain('*://*/*');
  });

  it('does not package a toolbar popup', () => {
    const makefile = readPackageFile('Makefile');
    const viteConfig = readPackageFile('vite.config.mts');

    expect(v2PopupAction()).toBeUndefined();
    expect(v3PopupAction()).toBeUndefined();
    expect(makefile).not.toContain('popup.html');
    expect(viteConfig).not.toContain('popup.html');
  });
});

const v2PopupAction = (): unknown => readManifest('v2').browser_action;
const v3PopupAction = (): unknown => readManifest('v3').action;
