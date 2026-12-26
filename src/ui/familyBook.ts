import { createContext, useContext } from 'react';
import { dishOf, type LabBookEntry } from '../core/lab';

/** This game's family book, for every screen that names a dish. */
export const FamilyBook = createContext<readonly LabBookEntry[]>([]);

export function useDishOf() {
  const book = useContext(FamilyBook);
  return (id: string) => dishOf(book, id);
}
