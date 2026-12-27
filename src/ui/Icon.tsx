import { cutOut } from './cutout';
import sheet from './art/icons.json';
import picture from './art/icons.webp?url&no-inline';

/** The picture of an ingredient, item, dish, skill or section by its ID, or of what a hero is doing. Words
 * always stand beside it or name its control. */
export function Icon({ of, id }: { of: 'ingredient' | 'item' | 'dish' | 'skill' | 'status' | 'section'; id: string }) {
  // Not a span: rows and tickets style their text spans.
  return <i className="icon" data-icon={`${of}-${id}`} aria-hidden="true" style={cutOut(sheet, picture, `${of}-${id}`)} />;
}
