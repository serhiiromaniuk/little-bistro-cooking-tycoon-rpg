import sheet from './art/portraits.json';
import picture from './art/portraits.webp?url&no-inline';

type Frames = Record<string, { frame: { x: number; y: number; w: number; h: number } } | undefined>;
const frames: Frames = sheet.frames;

/** Where along the sheet a part of this length starts, as CSS counts it for a background. */
const share = (start: number, length: number, whole: number) => `${start / (whole - length) * 100}%`;

/** A face of the cast by its picture's name (`CAST` in art/people.py). The name always stands beside it. */
export function Portrait({ who }: { who: string }) {
  const { x, y, w, h } = frames[`portrait-${who}`]!.frame;
  const { size } = sheet.meta;
  return <span className="portrait" data-portrait={who} aria-hidden="true" style={{
    backgroundImage: `url("${picture}")`,
    backgroundSize: `${size.w / w * 100}% ${size.h / h * 100}%`,
    backgroundPosition: `${share(x, w, size.w)} ${share(y, h, size.h)}`,
  }} />;
}
