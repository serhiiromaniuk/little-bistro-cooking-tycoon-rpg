declare const __HARNESS__: boolean;
declare const __BUILD_COMMIT__: string;

declare global {
  const __HARNESS__: boolean;
  interface Window {
    __bistro?: { commit: string; mode: string; renderer: 'webgl' | 'canvas' | null; games: number };
  }
}

if (__HARNESS__) {
  window.__bistro = { commit: __BUILD_COMMIT__, mode: import.meta.env.MODE, renderer: null, games: 0 };
}
