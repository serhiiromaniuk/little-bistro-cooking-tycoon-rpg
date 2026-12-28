import { describe, expect, it } from 'vitest';
import { NAME_FADE_TICKS, NAME_TICKS } from '../../src/app/arrivals';
import { createSession } from '../../src/app/session';
import { createGameState, type GameState, type HeroId } from '../../src/core/state';
import { awaitEggs, awaitToast } from './waiting';

function play(change: (state: GameState) => void = () => {}) {
  const state = createGameState(1);
  state.story.learned.push('intro', 'first-evening', 'first-helper', 'first-week');
  state.phase = 'service';
  awaitEggs(state);
  change(state);
  const session = createSession(() => {}, { state });
  let now = 0;
  session.frame(now);
  const tick = (count = 1) => { for (let i = 0; i < count; i++) session.frame(now += 100); };
  const hero = (id: HeroId) => session.heroes().find(hero => hero.id === id)!;
  const arrive = (id: HeroId) => { for (let i = 0; i < 200 && hero(id).walk; i++) tick(); expect(hero(id).walk).toBeNull(); };
  return { session, tick, hero, arrive, named: () => session.placeName()?.targetId ?? null };
}

describe('the name of a reached place', () => {
  it('comes on arrival, fades at the end of its two seconds and does not come back to whoever stands there', () => {
    const { session, tick, arrive, named } = play();
    session.selectHero('hero-2');
    session.walkTo('cash-desk');
    expect(named()).toBeNull();
    arrive('hero-2');
    expect(session.placeName()).toEqual({ targetId: 'cash-desk', strength: 1 });
    tick(NAME_TICKS - NAME_FADE_TICKS);
    expect(session.placeName()!.strength).toBe(1);
    tick(NAME_FADE_TICKS - 1);
    expect(session.placeName()!.strength).toBeCloseTo(1 / NAME_FADE_TICKS);
    tick();
    expect(named()).toBeNull();
    session.walkTo('cash-desk');
    tick(5);
    expect(named()).toBeNull();
  });

  it('ends when the hero walks away or the other one is chosen, and none comes for the other one', () => {
    const { session, tick, arrive, named } = play();
    session.selectHero('hero-2');
    session.walkTo('cash-desk');
    arrive('hero-2');
    session.walkTo('pass');
    expect(named()).toBeNull();
    arrive('hero-2');
    expect(named()).toBe('pass');
    session.selectHero('hero-1');
    expect(named()).toBeNull();
    session.selectHero('hero-2');
    session.walkTo('cash-desk');
    session.selectHero('hero-1');
    arrive('hero-2');
    tick();
    expect(named()).toBeNull();
  });

  it('names each of the two places the products of one dish come from', () => {
    const { session, tick, hero } = play(state => { state.guests.length = state.orders.length = 0; awaitToast(state); });
    session.walkTo('dry-shelf');
    const seen: string[] = [];
    for (let i = 0; i < 200 && hero('hero-1').task; i++) {
      const id = session.placeName()?.targetId;
      if (id && seen.at(-1) !== id) seen.push(id);
      tick();
    }
    expect(seen).toEqual(['dry-shelf', 'fridge']);
  });
});

it('opens the zone of a place from the overview and orders nothing', () => {
  const { session, hero } = play();
  for (const [active, place, zone] of [['hero-2', 'stove', 'kitchen'], ['hero-1', 'table-1', 'dining'], ['hero-1', 'pass', 'kitchen'], ['hero-2', 'rack', 'dining']] as const) {
    session.selectHero(active);
    session.toggleOverview();
    session.openZone(place);
    expect([place, session.framing(), session.overview()]).toEqual([place, zone, false]);
    expect([hero('hero-1').walk, hero('hero-2').walk]).toEqual([null, null]);
  }
});
