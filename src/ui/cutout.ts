import type { CSSProperties } from 'react';

/** A sheet of pictures for the page, as art/pack.py writes it. */
export interface PageSheet {
  frames: Record<string, { frame: { x: number; y: number; w: number; h: number } } | undefined>;
  meta: { size: { w: number; h: number } };
}

/** Where along the sheet a part of this length starts, as CSS counts it for a background. */
const share = (start: number, length: number, whole: number) => `${start / (whole - length) * 100}%`;

/** One frame of a sheet as a CSS background, at whatever size the box is. */
export function cutOut({ frames, meta: { size } }: PageSheet, picture: string, name: string): CSSProperties {
  const { x, y, w, h } = frames[name]!.frame;
  return {
    backgroundImage: `url("${picture}")`,
    backgroundSize: `${size.w / w * 100}% ${size.h / h * 100}%`,
    backgroundPosition: `${share(x, w, size.w)} ${share(y, h, size.h)}`,
  };
}
