export interface FullscreenTarget { requestFullscreen?: () => Promise<void> }
export interface OrientationTarget { lock?: (orientation: 'landscape') => Promise<void> }

/**
 * Asks for fullscreen, then for a landscape lock. Call it directly in a tap handler:
 * `requestFullscreen` runs before the first await, while the user gesture still counts.
 * Never rejects; `false` means the game stays in the visible area.
 */
export async function enterFullscreen(
  element: FullscreenTarget = document.documentElement,
  orientation: OrientationTarget | undefined = screen.orientation as OrientationTarget | undefined,
): Promise<boolean> {
  try {
    if (!element.requestFullscreen) return false;
    await element.requestFullscreen();
    if (!orientation?.lock) return false;
    await orientation.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

/** Already opened from the Home Screen, so there is nothing to suggest. */
export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}
