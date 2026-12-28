import { useState } from 'react';
import type { Session } from '../app/session';
import { findDish, tagNames } from '../content/dishes';
import { downloadFile } from './exportJson';
import { useDishOf } from './familyBook';
import { ingredients } from '../content/ingredients';
import { variants } from '../content/variants';
import { knownDishes } from '../core/items';
import { labQuote } from '../core/lab';
import { money } from '../content/money';
import type { NightData } from './NightScreen';

const ingredientName = (id: string) => ingredients.find(i => i.id === id)!.name;
const stationNames = { take: 'продукти', chop: 'дошка', mix: 'стільниця', assemble: 'стільниця', heat: 'плита', plate: 'стільниця' };
/** UTF-8 marked as such, or some phones read the Ukrainian text as something else. */
const BOM = '\uFEFF';
export function LabTab({ data, session }: { data: NightData; session?: Session | undefined }) {
  const dishOf = useDishOf();
  const choices = variants.filter(v => knownDishes({ ...data, phase: 'night' }).some(d => d.id === v.base));
  const [id, setId] = useState(choices[0]?.id ?? '');
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const chosen = choices.find(v => v.id === id);
  const cost = chosen ? labQuote(data, chosen.id) : null;
  const latest = data.lab.latest;
  const result = latest && variants.find(v => v.id === latest.variantId);
  const saved = result && data.lab.book.find(e => e.variantId === result.id);
  return <section aria-label="Сімейна лабораторія">
    <h3>Сімейна лабораторія</h3><p>Лев готує одну пробу із запасів. Її вартість іде у списання.</p>
    {session ? <>
    <label>Заміна <select value={id} onChange={e => setId(e.target.value)}>{choices.map(v => <option key={v.id} value={v.id}>{findDish(v.base)!.name}: {ingredientName(v.removes)} → {ingredientName(v.adds)}</option>)}</select></label>
    {chosen && <p>Вартість проби: {cost === null ? 'бракує продуктів' : money(cost)} · станції: {[...new Set(findDish(chosen.base)!.steps.map(step => stationNames[step]))].join(', ')}</p>}
    <button type="button" disabled={!chosen || cost === null || data.pending} onClick={e => { if (e.detail <= 1) { session.tryVariant(id, data.lab.sequence); setName(''); setError(false); } }}>Лев пробує</button>
    </> : !latest && data.lab.book.length === 0 && <p>Проб ще не було.</p>}
    {result && latest && <div><h4>Остання проба: {result.quality === 'good' ? 'вдалася' : 'не вдалася'}</h4><p>{findDish(result.base)!.name}: {ingredientName(result.removes)} → {ingredientName(result.adds)}. {result.note}</p><p>Якість: {result.quality === 'good' ? 'вдала' : 'невдала'} · собівартість {money(latest.costMinor)} · {result.tags.map(t => tagNames[t]).join(', ')} · станції: {[...new Set(findDish(result.base)!.steps.map(step => stationNames[step]))].join(', ')}</p>
      {saved ? <p>Міра записала: {saved.name}</p> : session && result.quality === 'good' && <div><label>Назва від Міри <input maxLength={24} value={name} onChange={e => { setName(e.target.value); setError(false); }} /></label><button type="button" disabled={data.pending} onClick={e => { if (e.detail <= 1) { session.nameVariant(latest.sequence, name); setError(true); } }}>Записати</button>{error && <p>Назва має бути українською, унікальною та не довшою за 24 символи.</p>}</div>}
    </div>}
    {data.lab.book.length > 0 && <><h4>Сімейна книга</h4><ul>{data.lab.book.map(({ variantId }) => { const { base, removes, adds } = variants.find(v => v.id === variantId)!; return <li key={variantId}>{dishOf(variantId)!.name} · {findDish(base)!.name.toLowerCase()}: {ingredientName(removes).toLowerCase()} → {ingredientName(adds).toLowerCase()}{data.menu.includes(variantId) ? ' · у меню' : ''}</li>; })}</ul>
      <p>Страви з книги додає до меню вкладка «Меню». Вони лишаються, навіть якщо продати книгу з основним рецептом.</p>
      {session && <button type="button" disabled={data.pending} onClick={e => { if (e.detail <= 1) downloadFile(BOM + session.familyBookText(), 'Сімейна книга.txt', 'text/plain;charset=utf-8'); }}>Міра: зберегти книгу у файл</button>}</>}
  </section>;
}
