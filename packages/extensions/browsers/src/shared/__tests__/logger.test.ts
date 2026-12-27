// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { log, warn } from '../logger';

describe('logger', () => {
  it('prefixes log and warn output', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    log('hello');
    warn('careful');
    expect(logSpy).toHaveBeenCalledWith('[Chess.com Companion]', 'hello');
    expect(warnSpy).toHaveBeenCalledWith('[Chess.com Companion]', 'careful');
    logSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
