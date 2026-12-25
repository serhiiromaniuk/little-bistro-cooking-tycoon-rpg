/** Scene coordinates are authored at this size; larger size profiles only zoom the camera. */
export const worldSize = { width: 960, height: 540 } as const;

export type FpsCap = 30 | 60;
export type RenderProfile = { fps: FpsCap; width: number; height: number };

export const defaultProfile: RenderProfile = { fps: 60, ...worldSize };

const sizes = new Map<string, { width: number; height: number }>([
  ['960x540', worldSize],
  ['1280x720', { width: 1280, height: 720 }],
]);

/** Read `?fps=` and `?size=`; anything outside the known profiles falls back to the default. */
export function renderProfile(search: string, fps: FpsCap = defaultProfile.fps): RenderProfile {
  const query = new URLSearchParams(search);
  const { width, height } = sizes.get(query.get('size') ?? '') ?? defaultProfile;
  const override = query.get('fps');
  return { fps: override === '30' ? 30 : override === '60' ? 60 : fps, width, height };
}
