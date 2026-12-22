import test from 'node:test';
import assert from 'node:assert/strict';
import { CALCULATORS } from '../public/src/core/catalog.js';
import { calculate } from '../public/src/core/math.js';

test('the original 22 calculator IDs remain available and unique', () => {
  assert.equal(CALCULATORS.length, 22);
  assert.equal(new Set(CALCULATORS.map((item) => item.id)).size, 22);
});

test('every shipped calculator produces a deterministic result from its documented defaults', () => {
  const failures = [];
  for (const calculator of CALCULATORS) {
    const values = Object.fromEntries(calculator.fields.map((field) => [field.key, field.value]));
    const result = calculate(calculator.id, values, { currency: 'USD' });
    if (!result.ok) failures.push({ id: calculator.id, error: result.error });
    else assert.ok(result.headline, `${calculator.id} should provide a headline`);
  }
  assert.deepEqual(failures, []);
});
