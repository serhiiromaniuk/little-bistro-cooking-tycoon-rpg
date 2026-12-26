import { expect, test } from 'vitest';
import { findSkill } from '../../src/content/skills';
import { findByName, missingRoute } from '../../src/ui/SkillTab';

const fresh = { day: 2, wroteOff: false, breaks: 0, mastery: {} };
const ids = (nodes: readonly { id: string }[]) => nodes.map(node => node.id);

test('the route lists what is still missing, each step after what it stands on', () => {
  expect(ids(missingRoute(findSkill('J02')!, [], fresh))).toEqual(['F07', 'F09', 'F10', 'D03', 'D11', 'D12']);
  expect(ids(missingRoute(findSkill('J02')!, ['F07', 'D03', 'D11'], fresh))).toEqual(['F09', 'F10', 'D12']);
  expect(ids(missingRoute(findSkill('D08')!, [], fresh))).toEqual(['D01', 'D02', 'D06']);
  expect(missingRoute(findSkill('F07')!, [], fresh)).toEqual([]);
});

test('the search reads Ukrainian names in any case and apostrophe and finds no hidden skill', () => {
  expect(ids(findByName('  СІМЕЙНА спр', fresh))).toEqual(['J02']);
  expect(ids(findByName("п'ять", fresh))).toEqual(['D05']);
  expect(findByName('', fresh)).toEqual([]);
  expect(findByName('Акуратні', fresh)).toEqual([]);
  expect(ids(findByName('Акуратні', { ...fresh, wroteOff: true }))).toEqual(['F08']);
});
