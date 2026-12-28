import type { FpsCap, Sharpness } from '../scene/profile';

export type GraphicsSettings = { fps: FpsCap; sharpness: Sharpness; motion: 'system' | 'reduce' | 'full'; opaque: boolean; largeText: boolean };
const key = 'little-bistro-graphics';
const defaults: GraphicsSettings = { fps: 60, sharpness: 'high', motion: 'system', opaque: false, largeText: false };
function read(): GraphicsSettings {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return {
      fps: value?.fps === 30 ? 30 : 60,
      sharpness: value?.sharpness === 'economy' ? 'economy' : 'high',
      motion: value?.motion === 'reduce' || value?.motion === 'full' ? value.motion : 'system',
      opaque: value?.opaque === true,
      largeText: value?.largeText === true,
    };
  } catch { return { ...defaults }; }
}
let current = read();
const listeners = new Set<() => void>();
export const graphics = {
  get: () => current,
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  set(update: Partial<GraphicsSettings>) {
    current = { ...current, ...update };
    try { localStorage.setItem(key, JSON.stringify(current)); } catch { /* Preferences still work for this visit. */ }
    listeners.forEach(listener => listener());
  },
  reducedMotion: () => current.motion === 'reduce' || (current.motion === 'system' && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
};
