import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event: MessageEvent<string>) => void;

class MockWorker {
  static instances: MockWorker[] = [];
  listeners: Record<string, Listener[]> = {};
  posted: string[] = [];
  constructor(public url: string) {
    MockWorker.instances.push(this);
  }
  addEventListener(type: string, fn: Listener) {
    (this.listeners[type] ??= []).push(fn);
  }
  removeEventListener(type: string, fn: Listener) {
    this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn);
  }
  postMessage(msg: string) {
    this.posted.push(msg);
    // simulate engine responses
    queueMicrotask(() => {
      if (msg === 'isready') this.emit('readyok');
    });
  }
  emit(data: string) {
    for (const fn of this.listeners.message ?? []) {
      fn({ data } as MessageEvent<string>);
    }
  }
  terminate() {}
}

vi.stubGlobal('Worker', MockWorker);

async function settle() {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
}

describe('engine', () => {
  beforeEach(() => {
    MockWorker.instances = [];
    vi.resetModules();
  });

  it('reports engine support in jsdom', async () => {
    const { engineSupported } = await import('../blind-chess/engine');
    expect(engineSupported()).toBe(true);
  });

  it('spins up the worker and resolves a bestmove', async () => {
    const { bestMove } = await import('../blind-chess/engine');
    const promise = bestMove(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      5
    );
    await settle();
    const worker = MockWorker.instances[0];
    expect(worker).toBeTruthy();
    expect(worker.posted.join(' ')).toContain('position fen');
    worker.emit('bestmove e2e4');
    await expect(promise).resolves.toBe('e2e4');
  });

  it('resolves null for terminal positions', async () => {
    const { bestMove } = await import('../blind-chess/engine');
    const promise = bestMove('8/8/8/8/8/8/8/K6k w - - 0 1', 3);
    await settle();
    MockWorker.instances[0].emit('bestmove (none)');
    await expect(promise).resolves.toBeNull();
  });

  it('serialises concurrent searches through one queue', async () => {
    const { bestMove } = await import('../blind-chess/engine');
    const p1 = bestMove('fen1', 1);
    const p2 = bestMove('fen2', 1);
    await settle();
    const worker = MockWorker.instances[0];
    worker.emit('bestmove a2a3');
    await settle();
    worker.emit('bestmove b2b3');
    await expect(p1).resolves.toBeTruthy();
    await expect(p2).resolves.toBeTruthy();
  });
});
