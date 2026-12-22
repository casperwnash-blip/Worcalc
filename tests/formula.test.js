import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateFormula, parseFormula, validateVariableDefinitions } from '../public/src/core/formula.js';

test('Formula Forge respects arithmetic precedence and parentheses', () => {
  assert.equal(evaluateFormula('2 + 3 * 4', {}), 14);
  assert.equal(evaluateFormula('(2 + 3) * 4', {}), 20);
  assert.equal(evaluateFormula('price / hourlyRate', { price: 250, hourlyRate: 30 }), 250 / 30);
});

test('Formula Forge supports unary signs and right-associative powers', () => {
  assert.equal(evaluateFormula('-2^2', {}), -4);
  assert.equal(evaluateFormula('2^3^2', {}), 512);
  assert.equal(evaluateFormula('-(5 + 3) * 2', {}), -16);
});

test('Formula Forge supports remainder and decimal/scientific notation', () => {
  assert.equal(evaluateFormula('10 % 4', {}), 2);
  assert.equal(evaluateFormula('1.5e2 + .5', {}), 150.5);
});

test('Formula Forge rejects unknown names and division by zero', () => {
  assert.throws(() => evaluateFormula('price / rate', { price: 10 }), /Unknown variable/);
  assert.throws(() => evaluateFormula('10 / (2 - 2)', {}), /Division by zero/);
});

test('Formula Forge rejects code, function calls and malformed syntax', () => {
  assert.throws(() => evaluateFormula('globalThis.alert(1)', {}), /Unexpected character|Unknown variable/);
  assert.throws(() => evaluateFormula('Math.max(1, 2)', {}), /Unexpected character|Unknown variable/);
  assert.throws(() => parseFormula('(2 + 3', []), /Expected “\)”/);
  assert.throws(() => evaluateFormula('2 ** 3', {}), /Unexpected (?:token|character)/);
});

test('variable definitions are constrained, unique and numeric', () => {
  assert.deepEqual(validateVariableDefinitions([
    { key: 'price', label: 'Price', value: '250' },
    { key: 'hourlyRate', label: 'Hourly rate', value: 30 }
  ]), [
    { key: 'price', label: 'Price', value: 250 },
    { key: 'hourlyRate', label: 'Hourly rate', value: 30 }
  ]);
  assert.throws(() => validateVariableDefinitions([{ key: '__proto__', label: 'Bad', value: 1 }]), /safe variable name/);
  assert.throws(() => validateVariableDefinitions([{ key: 'price', label: 'Price', value: 1 }, { key: 'price', label: 'Price again', value: 2 }]), /more than once/);
  assert.throws(() => validateVariableDefinitions([{ key: 'price', label: 'Price', value: 'nope' }]), /must be a number/);
  assert.throws(() => validateVariableDefinitions([]), /between 1 and 12/);
  assert.throws(() => validateVariableDefinitions([{ key: 'price', label: 'Price', value: '' }]), /Add a numeric default/);
});

test('Formula Forge refuses non-finite output and excessive formula size', () => {
  assert.throws(() => evaluateFormula('9^999', {}), /numeric range/);
  assert.throws(() => evaluateFormula('1'.repeat(401), {}), /characters/);
});
