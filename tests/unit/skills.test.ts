import { describe, expect, it } from 'vitest';
import { findSkill, skills } from '../../src/content/skills';
import { isShown } from '../../src/core/skills';
import { validateSkills } from '../../scripts/validate-content';
import { dispatch } from '../../src/core/commands';
import { createPauseController } from '../../src/core/pause';
import { createGameState } from '../../src/core/state';
import { createSnapshot, readSnapshot } from '../../src/platform/snapshot';
import { stroke } from '../../src/core/tasks';
import { heatOf } from '../../src/core/heat';
import { greet, fullPatience, type Guest } from '../../src/core/guests';
import { pan } from './waiting';

const pause = createPauseController();
describe('skills', () => {
  it('checks duplicate IDs, missing prerequisites and cycles', () => {
    expect(validateSkills(skills)).toEqual([]);
    expect(validateSkills([...skills, skills[0]!])).not.toEqual([]);
    expect(validateSkills([{ ...skills[0]!, prerequisites: ['missing'] }])).not.toEqual([]);
    expect(validateSkills([{ ...skills[0]!, prerequisites: ['F03'] }, skills.find(skill => skill.id === 'F03')!])).not.toEqual([]);
  });
  it('refuses without changing state and spends once across a reload', () => {
    const state = createGameState(1);
    const attempt = (id: string, reason: string) => { const before = structuredClone(state); expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: id })).toMatchObject({ accepted: false, reason }); expect(state).toEqual(before); };
    attempt('D01', 'wrong-phase'); state.phase = 'night';
    attempt('missing', 'unknown-skill'); attempt('F03', 'skill-locked'); attempt('D01', 'not-enough-sp');
    state.growth['hero-2'].sp = 1;
    expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'D01' }).accepted).toBe(true);
    attempt('D01', 'already-owned');
    const saved = readSnapshot(createSnapshot(state, 1));
    expect(saved.ok).toBe(true);
    if (saved.ok) { expect(saved.snapshot.state.skills).toEqual(['D01']); expect(saved.snapshot.state.growth['hero-2'].sp).toBe(0); }
  });
  it('takes F02 after F01 and F04 after F03, and keeps them across a reload', () => {
    const state = createGameState(1);
    state.phase = 'night';
    state.growth['hero-1'].sp = 4;
    const learn = (skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
    expect(learn('F02')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    expect(learn('F01').accepted).toBe(true);
    expect(learn('F04')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    for (const id of ['F02', 'F03', 'F04']) expect(learn(id).accepted).toBe(true);
    const saved = readSnapshot(createSnapshot(state, 1));
    expect(saved.ok && saved.snapshot.state.skills).toEqual(['F01', 'F02', 'F03', 'F04']);
  });
  it('extends only the specified strokes, the ready window and a single greeting', () => {
    const state = createGameState(1), hero = state.characters[0]!;
    hero.task = { operationId: 'chop', targetId: 'cutting-board', stage: 'working', mode: 'manual', progress: 0, boosted: 0, boostTicks: 0, dishId: null };
    stroke(hero, state); expect(hero.task.boostTicks).toBe(6);
    state.skills.push('F01'); stroke(hero, state); expect(hero.task.boostTicks).toBe(7);
    hero.task.operationId = 'assemble'; hero.task.boostTicks = 0; stroke(hero, state); expect(hero.task.boostTicks).toBe(7);
    hero.task.operationId = 'wash'; hero.task.boostTicks = 0; stroke(hero, state); expect(hero.task.boostTicks).toBe(5);
    expect(heatOf(pan(0), 200).stage).toBe('overcooking');
    expect(heatOf(pan(0), 200, ['F03']).stage).toBe('ready');
    const guest = { id: 'g1-1', type: 'student', greeted: false, warned: false, patience: fullPatience('student', 1) } as Guest;
    const baseline = structuredClone(guest); greet(baseline, state); expect(baseline.patience).toBe(2700);
    state.skills.push('D03'); greet(guest, state); greet(guest, state); expect(guest.patience).toBe(2970);
  });
});

it('learns F05 for one skill point and retains it', () => {
  const state = createGameState(1);
  state.phase = 'night'; state.growth['hero-1'].sp = 1;
  const result = dispatch(state, createPauseController(), { type: 'ALLOCATE_SKILL', skillId: 'F05' });
  expect(result.accepted).toBe(true);
  expect(state.growth['hero-1'].sp).toBe(0);
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.skills).toContain('F05');
});

it('shows F06 after F05 on the map but refuses to learn or load it until built', () => {
  const state = createGameState(1);
  state.phase = 'night';
  state.skills = ['F05'];
  state.growth['hero-1'].sp = 1;
  const skill = findSkill('F06')!;
  expect(skill.prerequisites).toEqual(['F05']);
  expect(isShown(skill, state)).toBe(true);
  const before = structuredClone(state);
  expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'F06' })).toMatchObject({ accepted: false, reason: 'not-built-yet' });
  expect(state).toEqual(before);
  state.skills.push('F06');
  expect(readSnapshot(createSnapshot(state, 1)).ok).toBe(false);
});

it('requires F14 to buy the dishwasher without charging a locked purchase', async () => {
  const { buyItem } = await import('../../src/core/items');
  const { createGameState } = await import('../../src/core/state');
  const state = createGameState(0);
  state.phase = 'night';
  state.cashMinor = 300_000;
  state.ledger.openingMinor = 300_000;
  const before = structuredClone(state);
  expect(buyItem(state, 'dishwasher')).toBe('skill-locked');
  expect(state).toEqual(before);
  state.skills.push('F05', 'F14');
  expect(buyItem(state, 'dishwasher')).toEqual([{ type: 'ITEM_BOUGHT', itemId: 'dishwasher', priceMinor: 240_000 }]);
  expect(state.cashMinor).toBe(60_000);
});

it('requires D01 for D02 and spends the point only once across reload', () => {
  const state = createGameState(1); state.phase = 'night'; state.growth['hero-2'].sp = 2;
  const learn = (skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
  expect(learn('D02')).toMatchObject({ accepted: false, reason: 'skill-locked' });
  expect(learn('D01').accepted).toBe(true);
  expect(learn('D02').accepted).toBe(true);
  expect(learn('D02')).toMatchObject({ accepted: false, reason: 'already-owned' });
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.growth['hero-2'].sp).toBe(0);
  expect(saved.ok && saved.snapshot.state.skills).toEqual(['D01', 'D02']);
});

it('takes D04 only after D03 and keeps it across a reload', () => {
  const state = createGameState(1); state.phase = 'night'; state.growth['hero-2'].sp = 2;
  const learn = (skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
  expect(learn('D04')).toMatchObject({ accepted: false, reason: 'skill-locked' });
  expect(learn('D03').accepted).toBe(true);
  expect(learn('D04').accepted).toBe(true);
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.skills).toEqual(['D03', 'D04']);
});

it('takes D06 with no prerequisite and keeps it across a reload', () => {
  const state = createGameState(1); state.phase = 'night'; state.growth['hero-2'].sp = 1;
  expect(dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId: 'D06' }).accepted).toBe(true);
  expect(state.growth['hero-2'].sp).toBe(0);
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.skills).toEqual(['D06']);
});

it('takes D07 only after D06 and keeps it across a reload', () => {
  const state = createGameState(1); state.phase = 'night'; state.growth['hero-2'].sp = 2;
  const learn = (skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
  expect(learn('D07')).toMatchObject({ accepted: false, reason: 'skill-locked' });
  expect(learn('D06').accepted).toBe(true);
  expect(learn('D07').accepted).toBe(true);
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.skills).toEqual(['D06', 'D07']);
});

it('takes D11 only after D03 and keeps it across a reload', () => {
  const state = createGameState(1); state.phase = 'night'; state.growth['hero-2'].sp = 2;
  const learn = (skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
  expect(learn('D11')).toMatchObject({ accepted: false, reason: 'skill-locked' });
  expect(learn('D03').accepted).toBe(true);
  expect(learn('D11').accepted).toBe(true);
  const saved = readSnapshot(createSnapshot(state, 1));
  expect(saved.ok && saved.snapshot.state.skills).toEqual(['D03', 'D11']);
});

describe('hidden skills', () => {
  const atNight = (day: number) => {
    const state = createGameState(1);
    Object.assign(state, { day, phase: 'night' });
    for (const growth of Object.values(state.growth)) Object.assign(growth, { level: 2, sp: 1 });
    return state;
  };
  const learn = (state: ReturnType<typeof atNight>, skillId: string) => dispatch(state, pause, { type: 'ALLOCATE_SKILL', skillId });
  const loads = (state: ReturnType<typeof atNight>) => readSnapshot(createSnapshot(state, 1)).ok;

  it('keeps F08 off the map and locked until the first write-off', () => {
    const state = atNight(2);
    state.skills = ['F07'];
    state.wroteOff = false;
    expect(isShown(findSkill('F08')!, state)).toBe(false);
    expect(learn(state, 'F08')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.wroteOff = true;
    expect(isShown(findSkill('F08')!, state)).toBe(true);
    expect(learn(state, 'F08')).toMatchObject({ accepted: true });
    expect(loads(state)).toBe(true);
    state.wroteOff = false;
    expect(loads(state)).toBe(false);
  });

  it('shows D09 from Day 8, and nobody can have it before its modifications exist', () => {
    const state = atNight(7);
    expect(isShown(findSkill('D09')!, state)).toBe(false);
    expect(learn(state, 'D09')).toMatchObject({ accepted: false, reason: 'skill-locked' });
    state.day = 8;
    expect(isShown(findSkill('D09')!, state)).toBe(true);
    const before = structuredClone(state);
    expect(learn(state, 'D09')).toMatchObject({ accepted: false, reason: 'not-built-yet' });
    expect(state).toEqual(before);
    expect(loads(state)).toBe(true);
    state.skills = ['D09'];
    expect(loads(state)).toBe(false);
  });
});
