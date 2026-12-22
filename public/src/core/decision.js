/**
 * Deterministic first-year consequence model.
 * Positive cash means more money retained/received; negative means an outflow.
 * Positive hours means time freed; negative means additional time committed.
 * The optional time value is a user-chosen preference, never an objective score.
 */
export const DEFAULT_DECISION_MAP = Object.freeze({
  optionA: { label: 'Keep the current path', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
  optionB: { label: 'Make the change', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
  timeValue: 0
});

const finite = (value) => {
  if (value === '' || value == null) return 0;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : NaN;
};

export function normalizeDecisionMap(value = {}) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const option = (candidate, fallback) => {
    const source = candidate && typeof candidate === 'object' && !Array.isArray(candidate) ? candidate : {};
    const number = (key, fallbackValue, min, max) => {
      const parsed = finite(source[key]);
      return Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : fallbackValue;
    };
    return {
      label: typeof source.label === 'string' ? source.label.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 64) || fallback.label : fallback.label,
      oneTimeCash: number('oneTimeCash', fallback.oneTimeCash, -1e9, 1e9),
      monthlyCash: number('monthlyCash', fallback.monthlyCash, -1e8, 1e8),
      weeklyHours: number('weeklyHours', fallback.weeklyHours, -168, 168)
    };
  };
  const timeValue = finite(input.timeValue);
  return {
    optionA: option(input.optionA, DEFAULT_DECISION_MAP.optionA),
    optionB: option(input.optionB, DEFAULT_DECISION_MAP.optionB),
    timeValue: Number.isFinite(timeValue) ? Math.max(0, Math.min(1e6, timeValue)) : 0
  };
}

export function calculateDecisionMap(value = {}) {
  const input = normalizeDecisionMap(value);
  const options = ['optionA', 'optionB'].map((key, index) => {
    const option = input[key];
    const firstYearCash = option.oneTimeCash + option.monthlyCash * 12;
    const firstYearHours = option.weeklyHours * 52;
    return {
      id: index === 0 ? 'A' : 'B',
      label: option.label,
      oneTimeCash: option.oneTimeCash,
      monthlyCash: option.monthlyCash,
      weeklyHours: option.weeklyHours,
      firstYearCash,
      firstYearHours,
      preferenceBalance: firstYearCash + firstYearHours * input.timeValue
    };
  });
  const [a, b] = options;
  const cashDelta = b.firstYearCash - a.firstYearCash;
  const hoursDelta = b.firstYearHours - a.firstYearHours;
  const preferenceDelta = b.preferenceBalance - a.preferenceBalance;
  const nearlyZero = (number) => Math.abs(number) < 0.005;
  const cashTie = nearlyZero(cashDelta);
  const hoursTie = nearlyZero(hoursDelta);
  let relationship = 'trade-off';
  if (cashTie && hoursTie) relationship = 'similar';
  else if (hoursTie) relationship = cashDelta > 0 ? 'b-cash' : 'a-cash';
  else if (cashTie) relationship = hoursDelta > 0 ? 'b-time' : 'a-time';
  else if (cashDelta > 0 && hoursDelta > 0) relationship = 'b-both';
  else if (cashDelta < 0 && hoursDelta < 0) relationship = 'a-both';

  const breakEvenTimeValue = !cashTie && !hoursTie && cashDelta * hoursDelta < 0
    ? Math.abs(cashDelta / hoursDelta)
    : null;

  return {
    options,
    cashDelta,
    hoursDelta,
    preferenceDelta,
    relationship,
    breakEvenTimeValue,
    timeValue: input.timeValue,
    hasImpact: options.some((option) => !nearlyZero(option.firstYearCash) || !nearlyZero(option.firstYearHours))
  };
}
