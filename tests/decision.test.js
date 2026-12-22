import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDecisionMap, normalizeDecisionMap } from '../public/src/core/decision.js';

const blank = {
  optionA: { label: 'Stay', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
  optionB: { label: 'Change', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
  timeValue: 0
};

test('consequence map annualizes recurring cash and weekly time without mixing dimensions', () => {
  const result = calculateDecisionMap({
    ...blank,
    optionA: { ...blank.optionA, monthlyCash: 100, weeklyHours: -2 },
    optionB: { ...blank.optionB, oneTimeCash: -500, monthlyCash: 200, weeklyHours: 1 }
  });
  assert.equal(result.options[0].firstYearCash, 1200);
  assert.equal(result.options[0].firstYearHours, -104);
  assert.equal(result.options[1].firstYearCash, 1900);
  assert.equal(result.options[1].firstYearHours, 52);
  assert.equal(result.cashDelta, 700);
  assert.equal(result.hoursDelta, 156);
  assert.equal(result.relationship, 'b-both');
});

test('consequence map calculates a transparent break-even time value for opposing impacts', () => {
  const result = calculateDecisionMap({
    ...blank,
    optionB: { ...blank.optionB, oneTimeCash: -2000, weeklyHours: 4 },
    timeValue: 15
  });
  assert.equal(result.relationship, 'trade-off');
  assert.equal(result.breakEvenTimeValue, 2000 / 208);
  assert.equal(result.preferenceDelta, 1120);
});

test('consequence map does not invent a winner when both paths are equal', () => {
  const result = calculateDecisionMap(blank);
  assert.equal(result.relationship, 'similar');
  assert.equal(result.breakEvenTimeValue, null);
  assert.equal(result.hasImpact, false);
});

test('consequence map normalization sanitizes labels and clamps numeric inputs', () => {
  const normalized = normalizeDecisionMap({
    optionA: { label: '  Stay\n<now> ', oneTimeCash: 'not-a-number', monthlyCash: -1e20, weeklyHours: 300 },
    optionB: { label: '', oneTimeCash: 25, monthlyCash: 10, weeklyHours: -2 },
    timeValue: -20
  });
  assert.equal(normalized.optionA.label, 'Stay <now>');
  assert.equal(normalized.optionA.oneTimeCash, 0);
  assert.equal(normalized.optionA.monthlyCash, -1e8);
  assert.equal(normalized.optionA.weeklyHours, 168);
  assert.equal(normalized.optionB.label, 'Make the change');
  assert.equal(normalized.timeValue, 0);
});
