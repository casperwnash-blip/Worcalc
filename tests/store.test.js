import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProfile, normalizeDayPlan, normalizeState } from '../public/src/core/store.js';

test('profile import normalizes currencies and clamps numeric values', () => {
  const profile = normalizeProfile({ currency: 'FAKE', salary: -50, workingDays: 99, hoursPerDay: 0, commuteHoursPerWeek: 900, displayName: '  Test\nUser  ' });
  assert.equal(profile.currency, 'USD');
  assert.equal(profile.salary, 0);
  assert.equal(profile.workingDays, 7);
  assert.equal(profile.hoursPerDay, 1);
  assert.equal(profile.commuteHoursPerWeek, 168);
  assert.equal(profile.displayName, 'Test User');
});

test('day plan import validates times, colors, IDs and collection size', () => {
  const plan = normalizeDayPlan([
    { id: 'x', label: 'Valid', start: '09:00', end: '17:30', color: '#112233' },
    { id: 'x', label: 'Invalid', start: '99:99', end: '7:00', color: 'red;background:url(javascript:alert(1))' },
    ...Array.from({ length: 50 }, (_, i) => ({ id: `id-${i}`, label: `Task ${i}`, start: '10:00', end: '11:00', color: '#abcdef' }))
  ]);
  assert.equal(plan.length, 40);
  assert.equal(plan[0].id, 'x');
  assert.notEqual(plan[1].id, 'x');
  assert.equal(plan[1].start, '09:00');
  assert.equal(plan[1].end, '10:00');
  assert.equal(plan[1].color, '#8a83f6');
});

test('state normalization discards malformed receipts and validates encrypted vault metadata', () => {
  const state = normalizeState({
    version: 3,
    receipts: [null, { id: 'r1', title: '<test>', summary: 'Summary', rows: [['Key', 'Value'], null] }],
    dayPlan: [],
    customCalculators: [{ id: 'c1', title: 'Tool', formula: 'x + 1', fields: [{ key: 'x', label: 'X', value: 1 }] }],
    cloud: { vaultId: 'bad', secret: 'not-a-key', revision: -1 }
  });
  assert.equal(state.receipts.length, 1);
  assert.equal(state.receipts[0].title, '<test>');
  assert.deepEqual(state.receipts[0].rows, [['Key', 'Value']]);
  assert.equal(state.dayPlan.length, 0);
  assert.equal(state.customCalculators.length, 1);
  assert.equal(state.cloud, null);
  assert.equal(state.decisionMap.optionA.label, 'Keep the current path');
  assert.equal(state.decisionMap.timeValue, 0);
});
