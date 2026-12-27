import { cutOut } from './cutout';
import sheet from './art/portraits.json';
import picture from './art/portraits.webp?url&no-inline';

/** A face of the cast by its picture's name (`CAST` in art/people.py). The name always stands beside it. */
export function Portrait({ who }: { who: string }) {
  return <span className="portrait" data-portrait={who} aria-hidden="true" style={cutOut(sheet, picture, `portrait-${who}`)} />;
}
