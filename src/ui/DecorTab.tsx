import { useState } from 'react';
import type { Session } from '../app/session';
import { floorColours, wallColours, type Colour } from '../content/decor';
import { items } from '../content/items';
import { money } from '../content/money';
import { MAX_ATMOSPHERE } from '../content/reviews';
import { validName } from '../core/lab';
import { atmosphereParts } from '../core/reviews';
import { ItemRow, ownedFirst } from './ShopTab';
import type { NightData } from './NightScreen';

function Colours({ label, colours, chosen, pick, disabled }: { label: string; colours: readonly Colour[]; chosen: string; pick: (id: string) => void; disabled: boolean }) {
  return <div className="decor-colours" role="group" aria-label={label}>
    <span>{label}</span>
    {colours.map(({ id, name, shades }) => <button key={id} type="button" aria-pressed={chosen === id} disabled={disabled} onClick={() => pick(id)}>
      <span className="decor-swatch" style={{ background: `linear-gradient(135deg, ${shades[0]} 50%, ${shades[1]} 50%)` }} />{name}
    </button>)}
  </div>;
}

/** The base, what each category's pieces give and where it stops, and the sum (GDD §9). */
function Atmosphere({ owned }: { owned: readonly string[] }) {
  const { base, categories, total } = atmosphereParts(owned);
  return <table className="decor-atmosphere" aria-label="Атмосфера залу">
    <tbody>
      <tr><th scope="row">Порожня зала</th><td /><td>{base}</td></tr>
      {categories.map(({ id, name, cap, pieces, counted }) => <tr key={id}>
        <th scope="row">{name}</th>
        <td>{pieces.length ? pieces.map(piece => `${piece.name} +${piece.atmosphere}`).join(', ') : 'нічого'}</td>
        <td>+{counted} з {cap}</td>
      </tr>)}
    </tbody>
    <tfoot><tr><th scope="row">Атмосфера</th><td /><td>{total} з {MAX_ATMOSPHERE}</td></tr></tfoot>
  </table>;
}

export function DecorTab({ data, cash, session, hinted = null }: { data: NightData; cash: number; session?: Session | undefined; hinted?: string | null }) {
  const [name, setName] = useState(data.bistro.name);
  const typed = name.trim();
  const { floor, wall } = data.bistro;
  const decorations = items.filter(item => item.category);
  return <div className="night-panel decor-tab"><h3>Декор</h3>
    {session ? <>
      <form className="decor-name" onSubmit={event => { event.preventDefault(); if (validName(typed)) { setName(typed); session.nameBistro(typed); } }}>
        <label>Назва бістро <input maxLength={24} value={name} onChange={event => setName(event.target.value)} /></label>
        <button type="submit" disabled={data.pending || !validName(typed) || typed === data.bistro.name}>Назвати</button>
      </form>
      <p>{validName(typed) ? `На вивісці: «${data.bistro.name}»` : 'Назва має бути українською та не довшою за 24 символи.'}</p>
      <Colours label="Підлога" colours={floorColours} chosen={floor} disabled={data.pending} pick={id => session.paintHall(id, wall)} />
      <Colours label="Стіни" colours={wallColours} chosen={wall} disabled={data.pending} pick={id => session.paintHall(floor, id)} />
    </> : <>
      <p>На вивісці: «{data.bistro.name}»</p>
      <p>Підлога: {floorColours.find(({ id }) => id === floor)!.name} · Стіни: {wallColours.find(({ id }) => id === wall)!.name}</p>
    </>}
    <h3>Атмосфера залу</h3>
    <p>У кожної прикраси своє місце в залі. Прикраси одного виду разом дають не більше за його стелю.</p>
    <Atmosphere owned={data.items} />
    <h3>Прикраси</h3>
    {data.resaleMinor > 0 && <p role="status">Продано обладнання сьогодні: +{money(data.resaleMinor)}</p>}
    {(session ? decorations : ownedFirst(decorations, data.items)).map(item => <ItemRow key={item.id} item={item} data={data} cash={cash} session={session} hinted={hinted} />)}
  </div>;
}
