import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate, profileMetrics, timePrice, jobMetrics, meetingMetrics,
  deadlinePlan, realityChain, convertUnit, minutesOfDay, formatHours,
  understandPrompt
} from '../public/src/core/math.js';

const run = (id, values, currency = 'USD') => calculate(id, values, { currency, now: new Date('2026-12-22T12:00:00Z').getTime() });

test('salary calculator annualizes monthly pay and derives hourly value', () => {
  const result = run('salary', { amount: 5000, period: 'month', days: 5, hours: 8 });
  assert.equal(result.ok, true);
  assert.match(result.headline, /per working hour/);
  assert.match(result.rows[0][1], /60,000/);
  assert.match(result.rows.at(-1)[1], /28\.85/);
});

test('overtime calculator applies multiplier only to overtime hours', () => {
  const result = run('overtime', { wage: 20, regular: 40, overtime: 6, multiplier: 1.5 });
  assert.equal(result.ok, true);
  assert.match(result.rows.find(([label]) => label === 'Total earnings')[1], /980/);
});

test('percentage calculator handles division by zero safely', () => {
  assert.equal(run('percentage', { mode: 'what', x: 10, y: 0 }).ok, false);
  assert.equal(run('percentage', { mode: 'of', x: 15, y: 200 }).rows[0][1], '30');
});

test('loan calculator handles zero interest as principal divided by months', () => {
  const result = run('loan', { principal: 1200, rate: 0, years: 1 });
  assert.equal(result.ok, true);
  assert.match(result.headline, /100/);
});

test('savings calculator without interest equals deposits', () => {
  const result = run('savings', { initial: 100, monthly: 50, rate: 0, years: 2 });
  assert.equal(result.ok, true);
  assert.match(result.headline, /1,300/);
});

test('working hours calculator handles overnight shifts and breaks', () => {
  const result = run('working-hours', { start: '22:00', end: '06:00', break: 30 });
  assert.equal(result.ok, true);
  assert.equal(result.rows.find(([label]) => label === 'Net hours (decimal)')[1], '7.5');
  assert.equal(result.rows.find(([label]) => label === 'Overnight shift')[1], 'Yes');
});

test('timesheet analyzer sums sessions and daily overtime', () => {
  const result = run('timesheet', { limit: 8, sessions: '2026-12-21,09:00,18:00,60\n2026-12-22,09:00,19:00,60' });
  assert.equal(result.ok, true);
  assert.equal(result.rows.find(([label]) => label === 'Total hours')[1], '17h');
  assert.equal(result.rows.find(([label]) => label === 'Overtime hours')[1], '1h');
});

test('leave balance converts hours and weeks into days', () => {
  const result = run('leave-balance', { unit: 'hours', allowance: 200, used: 40, booked: 8, hoursPerDay: 8 });
  assert.equal(result.ok, true);
  assert.equal(result.headline, '19 days remaining');
});

test('date difference uses exclusive end date and configurable weekends', () => {
  const result = run('date-diff', { from: '2026-12-21', to: '2026-12-28', weekend: '5,6' });
  assert.equal(result.ok, true);
  assert.equal(result.rows.find(([label]) => label === 'Working days')[1], 5);
});

test('meeting cost separates cash cost from person-hours', () => {
  const result = run('meeting-cost', { attendees: 8, hourly: 45, minutes: 60, extra: 0, frequency: 52 });
  assert.equal(result.ok, true);
  assert.match(result.headline, /360/);
  assert.equal(result.rows.find(([label]) => label === 'Person-hours used')[1], '8 h');
});

test('GPA calculator weights grades by credit hours', () => {
  const result = run('gpa', { scale: '4.0', courses: 'Math,A,4\nHistory,B,3' });
  assert.equal(result.ok, true);
  assert.match(result.headline, /3\.571/);
});

test('final exam calculator identifies impossible targets', () => {
  const result = run('final-exam', { current: 70, weight: 20, target: 95 });
  assert.equal(result.ok, true);
  assert.match(result.headline, /not reachable/);
});

test('unit converter handles temperature and non-temperature families', () => {
  assert.equal(convertUnit('Temperature', 32, '°F', '°C'), 0);
  assert.equal(convertUnit('Length', 1, 'km', 'm'), 1000);
});

test('profile metrics account for commute in effective hourly value', () => {
  const profile = { salary: 5000, salaryPeriod: 'month', workingDays: 5, hoursPerDay: 8, commuteHoursPerWeek: 5 };
  const metrics = profileMetrics(profile);
  assert.equal(metrics.annualIncome, 60000);
  assert.equal(metrics.committedHoursPerWeek, 45);
  assert.equal(metrics.effectiveHourly, 60000 / (45 * 52));
});

test('time price translates purchase into working time', () => {
  const profile = { salary: 5000, salaryPeriod: 'month', workingDays: 5, hoursPerDay: 8, commuteHoursPerWeek: 5 };
  const result = timePrice(256.4102564103, profile, 'USD');
  assert.ok(Math.abs(result.hours - 10) < 0.000001);
});

test('job metrics includes annual recurring expenses and commute', () => {
  const metrics = jobMetrics({ salary: 5000, period: 'month', hours: 40, commute: 5, monthlyExpenses: 100 });
  assert.equal(metrics.annualSalary, 60000);
  assert.equal(metrics.annualExpenses, 1200);
  assert.equal(metrics.annualCommitment, 2340);
  assert.ok(metrics.effectiveHourly > 25);
});

test('deadline plan calculates daily pace and feasibility', () => {
  const plan = deadlinePlan({ tasks: 16, deadline: '2026-12-29T17:00:00', hoursPerDay: 4, daysPerWeek: 5, now: new Date('2026-12-22T12:00:00').getTime() });
  assert.equal(plan.totalHours, 16);
  assert.equal(plan.feasible, true);
  assert.ok(plan.requiredPerDay > 0);
});

test('meeting meter separates observed, planned and annualized costs', () => {
  const idle = meetingMetrics({ attendees: 4, hourly: 30, minutes: 30, elapsedSeconds: 0, frequency: 52 });
  assert.equal(idle.cost, 0);
  assert.equal(idle.personHours, 0);
  assert.equal(idle.plannedCost, 60);
  assert.equal(idle.annualCost, 3120);
  assert.equal(idle.costPerMinute, 2);

  const running = meetingMetrics({ attendees: 4, hourly: 30, minutes: 30, elapsedSeconds: 30, frequency: 52 });
  assert.equal(running.cost, 1);
  assert.equal(running.personHours, 1 / 30);
  assert.equal(running.plannedCost, 60);
  assert.equal(running.annualCost, 3120);

  const withDirectCost = meetingMetrics({ attendees: 4, hourly: 30, minutes: 30, elapsedSeconds: 30, extra: 10, frequency: 12 });
  assert.equal(withDirectCost.cost, 11);
  assert.equal(withDirectCost.plannedCost, 70);
  assert.equal(withDirectCost.annualCost, 840);
});

test('prompt understanding routes common natural-language intents', () => {
  assert.equal(understandPrompt('Compare two job offers').route, 'decisions');
  assert.equal(understandPrompt('How much time does a purchase worth 500 cost me?').route, 'timeprice');
  assert.equal(understandPrompt('I need to plan my study deadline').route, 'deadline-lab');
});

test('time utilities reject malformed times', () => {
  assert.ok(Number.isNaN(minutesOfDay('25:78')));
  assert.equal(formatHours(7.5), '7h 30m');
});

test('plain-language decision questions route to the Consequence Map while job offers keep their specialist path', () => {
  assert.equal(understandPrompt('Should I move or stay?').route, 'consequence-map');
  assert.equal(understandPrompt('Compare two job offers').route, 'decisions');
});
