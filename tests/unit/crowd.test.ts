import { expect, it } from 'vitest';
import { lookOf } from '../../src/content/looks';
import type { GuestTypeId } from '../../src/content/guests';
import { simulate, staffedRun } from './simulation';

it('shows all ordinary looks in thirty days and changes between neighbouring visits', () => {
  const types = ['student', 'grandma', 'office', 'couple', 'gourmet', 'freelancer'] as const;
  const scheduled = new Map<string, GuestTypeId>();
  const seen = new Map<string, GuestTypeId>();
  const { log } = simulate(7, 30, staffedRun, { at: state => {
    for (const guest of [...state.arrivals, ...state.guests]) scheduled.set(guest.id, guest.type);
    for (const guest of state.guests) seen.set(guest.id, guest.type);
  } });
  const visits = log.filter(event => event.type === 'GUEST_ARRIVED').map(event => ({ id: event.guestId, type: scheduled.get(event.guestId)! }));
  expect(visits.every(visit => visit.type)).toBe(true);
  const looks = new Set([...seen].filter(([, type]) => types.some(ordinary => ordinary === type)).map(([id, type]) => lookOf(type, id)));
  expect([...looks].sort()).toEqual(types.flatMap(type => [1, 2, 3, 4].map(n => `${type}-${n}`)).sort());
  let neighbours = 0;
  const byId = new Map(visits.map(visit => [visit.id, visit]));
  for (const visit of visits) {
    const match = /^g(\d+)-(\d+)$/.exec(visit.id)!;
    const next = byId.get(`g${match[1]}-${Number(match[2]) + 1}`);
    if (next?.type === visit.type && types.some(type => type === visit.type)) {
      neighbours++;
      expect(lookOf(visit.type, visit.id)).not.toBe(lookOf(next.type, next.id));
    }
  }
  expect(neighbours).toBeGreaterThan(0);
}, 120_000);
