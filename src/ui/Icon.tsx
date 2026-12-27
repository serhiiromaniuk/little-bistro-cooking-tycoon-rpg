import { cutOut } from './cutout';
import sheet from './art/icons.json';
import picture from './art/icons.webp?url&no-inline';

/** The picture of an ingredient, item or dish by its content ID. Its name always stands beside it. */
export function Icon({ of, id }: { of: 'ingredient' | 'item' | 'dish'; id: string }) {
  // Not a span: rows and tickets style their text spans.
  return <i className="icon" data-icon={`${of}-${id}`} aria-hidden="true" style={cutOut(sheet, picture, `${of}-${id}`)} />;
}
