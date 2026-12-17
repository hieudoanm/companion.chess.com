'use client';

/**
 * Minimal UCI wrapper around the Stockfish web worker shipped in
 * `public/stockfish/` (from the `stockfish.js` npm package).
 *
 * The worker is created lazily on first use and shared for the page's
 * lifetime. Requests are serialised through a promise chain — Stockfish
 * only searches one position at a time anyway.
 */

const ENGINE_DIR =
  process.env.NODE_ENV === 'production'
    ? '/companion.chess.com/stockfish'
    : '/stockfish';

const wasmSupported =
  typeof WebAssembly === 'object' &&
  WebAssembly.validate(
    Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00)
  );

let worker: Worker | undefined;
let readyPromise: Promise<void> | undefined;
let queue: Promise<unknown> = Promise.resolve();

interface PendingSearch {
  resolve: (move: string | null) => void;
}

let pending: PendingSearch | undefined;

const ensureReady = (): Promise<void> => {
  if (!readyPromise) {
    readyPromise = new Promise<void>((resolve) => {
      const w = getWorker();
      const onMessage = (event: MessageEvent<string>) => {
        if (String(event.data) === 'readyok') {
          w.removeEventListener('message', onMessage);
          resolve();
        }
      };
      w.addEventListener('message', onMessage);
      w.postMessage('isready');
    });
  }
  return readyPromise;
};

const getWorker = (): Worker => {
  if (worker) return worker;
  worker = new Worker(
    `${ENGINE_DIR}/${wasmSupported ? 'stockfish.wasm.js' : 'stockfish.js'}`
  );
  worker.addEventListener('message', (event: MessageEvent<string>) => {
    const line = String(event.data);
    if (line.startsWith('bestmove')) {
      const move = line.split(/\s+/)[1];
      pending?.resolve(move && move !== '(none)' ? move : null);
      pending = undefined;
    }
  });
  worker.postMessage('uci');
  return worker;
};

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
};

/**
 * Ask Stockfish for a move in UCI notation (`e2e4`, `e7e8q`). Resolves to
 * `null` when the position is terminal or the engine fails.
 */
export const bestMove = (fen: string, depth: number): Promise<string | null> =>
  enqueue(async () => {
    await ensureReady();
    return new Promise<string | null>((resolve) => {
      const w = getWorker();
      pending = { resolve };
      w.postMessage('stop');
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth}`);
    });
  });

/** Stockfish is a ~2 MB download — only spin it up when a game asks for it. */
export const engineSupported = (): boolean =>
  typeof window !== 'undefined' && typeof Worker !== 'undefined';
