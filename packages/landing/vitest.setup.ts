import '@testing-library/jest-dom/vitest';

if (!('IntersectionObserver' in globalThis)) {
  class IO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as Record<string, unknown>).IntersectionObserver = IO;
}
if (!('ResizeObserver' in globalThis)) {
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  (globalThis as Record<string, unknown>).ResizeObserver = RO;
}
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    onchange: null,
    dispatchEvent: () => false,
  })) as never;
}

// jsdom does not implement the SVG*Element subclasses; html-to-image checks
// `instanceof SVGImageElement` while cloning, so the constructor must exist.
if (!('SVGImageElement' in globalThis)) {
  (globalThis as Record<string, unknown>).SVGImageElement =
    class SVGImageElement {};
}
