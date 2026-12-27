import { cutOut } from './cutout';
import sheet from './art/hud.json';
import picture from './art/hud.webp?url&no-inline';

export function HudIcon({ of, id }: { of: 'status' | 'dish'; id: string }) {
  return <i className="icon" data-icon={`${of}-${id}`} aria-hidden="true" style={cutOut(sheet, picture, `${of}-${id}`)} />;
}

export function HudPortrait({ who }: { who: string }) {
  return <span className="portrait" data-portrait={who} aria-hidden="true" style={cutOut(sheet, picture, `portrait-${who}`)} />;
}
