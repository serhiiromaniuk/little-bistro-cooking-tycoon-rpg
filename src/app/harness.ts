declare const __HARNESS__: boolean;
declare const __BUILD_COMMIT__: string;

declare global {
  interface Window {
    __bistro?: { commit: string; mode: string };
  }
}

if (__HARNESS__) {
  window.__bistro = { commit: __BUILD_COMMIT__, mode: import.meta.env.MODE };
}
