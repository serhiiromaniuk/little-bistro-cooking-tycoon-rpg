/** Scene coordinates are authored at this size, independent of the backing canvas. */
export const worldSize = { width: 960, height: 540 } as const;

export type FpsCap = 30 | 60;
export type Sharpness = 'high' | 'economy';
export type RenderProfile = { fps: FpsCap; size?: { width: number; height: number } };

export function canvasSize(viewport: { width: number; height: number }, sharpness: Sharpness) {
  const height = sharpness === 'high' ? 900 : 720;
  const aspect = Math.max(16 / 9, Math.min(20 / 9, viewport.width / viewport.height));
  return { width: Math.round(aspect * height), height };
}

const sizes = new Map([
  ['960x540', worldSize],
  ['1280x720', { width: 1280, height: 720 }],
]);

/** Only a known harness size or the 2x art trial fixes the backing resolution. */
export function renderProfile(search: string, fps: FpsCap = 60): RenderProfile {
  const query = new URLSearchParams(search);
  const size = sizes.get(query.get('size') ?? '') ?? (query.get('art') === '2x' ? { width: 1920, height: 1080 } : undefined);
  const override = query.get('fps');
  return { fps: override === '30' ? 30 : override === '60' ? 60 : fps, size };
}

/** Count intervals between actual draws, starting afresh after any interruption. */
export function slowFrames() {
  let start: number | undefined;
  let intervals = 0;
  let dropped = false;
  function reset() {
    start = undefined;
    intervals = 0;
  }
  return {
    reset,
    draw(now: number, cap: FpsCap, sharpness: Sharpness) {
      if (dropped || cap !== 60 || sharpness !== 'high') {
        reset();
        return false;
      }
      if (start === undefined) {
        start = now;
        return false;
      }
      intervals++;
      const elapsed = now - start;
      if (elapsed < 10_000) return false;
      dropped = intervals * 1000 < 45 * elapsed;
      reset();
      return dropped;
    },
  };
}
