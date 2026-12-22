export const round = (value, digits = 2) => {
  const scale = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * scale) / scale;
};

export const finite = (value, fallback = 0) => {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const minutesOfDay = (value) => {
  if (!/^\d{2}:\d{2}$/.test(String(value ?? ''))) return NaN;
  const [hours, minutes] = String(value).split(':').map(Number);
  if (hours > 23 || minutes > 59) return NaN;
  return hours * 60 + minutes;
};

export const formatHours = (decimalHours) => {
  const totalMinutes = Math.round(Math.max(0, decimalHours) * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h${m ? ` ${m}m` : ''}`;
};

export const formatMoney = (value, currency = 'USD', locale = undefined) => {
  const amount = finite(value);
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

export const annualizeSalary = (amount, period) => {
  const value = finite(amount);
  return value * ({ year: 1, month: 12, week: 52 }[period] || 12);
};

export function profileMetrics(profile) {
  const annualIncome = annualizeSalary(profile.salary, profile.salaryPeriod);
  const workHours = finite(profile.workingDays, 5) * finite(profile.hoursPerDay, 8);
  const commute = finite(profile.commuteHoursPerWeek);
  const committedHours = workHours + commute;
  const paidHours = Math.max(0, workHours * 52);
  const committedHoursYear = Math.max(0, committedHours * 52);
  return {
    annualIncome,
    workHoursPerWeek: workHours,
    commuteHoursPerWeek: commute,
    committedHoursPerWeek: committedHours,
    paidHoursPerYear: paidHours,
    committedHoursPerYear: committedHoursYear,
    grossHourly: paidHours > 0 ? annualIncome / paidHours : 0,
    effectiveHourly: committedHoursYear > 0 ? annualIncome / committedHoursYear : 0,
    annualCommuteHours: commute * 52
  };
}

const success = (headline, rows, note = '', formula = '') => ({ ok: true, headline, rows, note, formula });
const failure = (message) => ({ ok: false, error: message });
const nonnegative = (...values) => values.every((value) => finite(value) >= 0);

const UNITS = {
  Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, ft: 0.3048, in: 0.0254 },
  Weight: { kg: 1, g: 0.001, mg: 0.000001, lb: 0.45359237, oz: 0.028349523125, tonne: 1000 },
  Volume: { L: 1, mL: 0.001, m3: 1000, gal: 3.785411784, cup: 0.2365882365, tbsp: 0.0147867648 },
  Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  Data: { B: 1, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 }
};

export function convertUnit(category, value, from, to) {
  const x = finite(value);
  if (category === 'Temperature') {
    const celsius = from === '°C' ? x : from === '°F' ? (x - 32) * 5 / 9 : x - 273.15;
    return to === '°C' ? celsius : to === '°F' ? celsius * 9 / 5 + 32 : celsius + 273.15;
  }
  const units = UNITS[category];
  if (!units || !(from in units) || !(to in units)) throw new Error('Choose a valid pair of units from the same unit family.');
  return x * units[from] / units[to];
}

function parseRows(text) {
  return String(text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => line.split(',').map((part) => part.trim()));
}

function gradePoints(grade, scale) {
  const map4 = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': 0.7, F: 0 };
  const map43 = { ...map4, 'A+': 4.3 };
  return (scale === '4.3' ? map43 : map4)[String(grade).toUpperCase()] ?? null;
}

export function calculate(id, v, context = {}) {
  const money = (value) => formatMoney(value, context.currency || 'USD');
  const f = (value, digits = 2) => Number.isFinite(Number(value)) ? Number(value).toLocaleString(undefined, { maximumFractionDigits: digits }) : '—';
  const x = (key) => finite(v[key]);

  try {
    switch (id) {
      case 'salary': {
        const amount = x('amount'); const days = x('days'); const hours = x('hours');
        if (amount < 0 || days <= 0 || days > 7 || hours <= 0 || hours > 24) return failure('Use a non-negative salary, 1–7 working days and 1–24 hours per day.');
        const annual = annualizeSalary(amount, v.period);
        const weekly = annual / 52;
        const daily = weekly / days;
        return success(money(daily / hours) + ' per working hour', [['Annual gross', money(annual)], ['Monthly average', money(annual / 12)], ['Weekly average', money(weekly)], ['Daily average', money(daily)], ['Hourly gross', money(daily / hours)]], 'Uses 52 weeks per year. Gross pay is not take-home pay.', 'Hourly gross = annualized salary ÷ 52 ÷ working days ÷ hours per day.');
      }
      case 'overtime': {
        const wage = x('wage'); const regular = x('regular'); const overtime = x('overtime'); const mult = finite(v.multiplier, 1.5);
        if (!nonnegative(wage, regular, overtime) || mult < 1 || mult > 5) return failure('Enter non-negative pay and hours, and an overtime multiplier from 1× to 5×.');
        const regularPay = wage * regular; const overtimeRate = wage * mult; const overtimePay = overtimeRate * overtime; const total = regularPay + overtimePay;
        return success(money(total) + ' total earnings', [['Regular pay', money(regularPay)], ['Overtime rate', `${money(overtimeRate)}/h`], ['Overtime pay', money(overtimePay)], ['Total earnings', money(total)], ['Total hours', f(regular + overtime) + ' h']], 'Illustrative gross-pay calculation. Actual overtime rules depend on contract and jurisdiction.', 'Total = wage × regular hours + wage × multiplier × overtime hours.');
      }
      case 'hourly-to-monthly': {
        const wage = x('wage'); const hours = x('hours'); const days = x('days'); const weeks = x('weeks');
        if (wage < 0 || hours <= 0 || hours > 24 || days <= 0 || days > 7 || weeks <= 0 || weeks > 53) return failure('Enter a non-negative wage, 1–24 hours/day, 1–7 days/week and up to 53 weeks/year.');
        const daily = wage * hours; const weekly = daily * days; const annual = weekly * weeks;
        return success(money(annual / 12) + ' per month (average)', [['Daily', money(daily)], ['Weekly', money(weekly)], ['Monthly average', money(annual / 12)], ['Annual', money(annual)]], 'Assumes the entered number of paid weeks per year.', 'Annual = hourly wage × hours/day × days/week × weeks/year.');
      }
      case 'percentage': {
        const a = x('x'); const b = x('y'); let result; let title;
        if (v.mode === 'of') { result = a / 100 * b; title = `${f(a)}% of ${f(b)} = ${f(result, 4)}`; }
        else if (v.mode === 'what') { if (b === 0) return failure('Value Y cannot be zero.'); result = a / b * 100; title = `${f(a)} is ${f(result, 4)}% of ${f(b)}`; }
        else if (v.mode === 'change') { if (a === 0) return failure('Starting value X cannot be zero.'); result = (b - a) / Math.abs(a) * 100; title = `${result >= 0 ? 'Increase' : 'Decrease'} of ${f(Math.abs(result), 4)}%`; }
        else if (v.mode === 'increase') { result = b * (1 + a / 100); title = `${f(b)} increased by ${f(a)}% = ${f(result, 4)}`; }
        else if (v.mode === 'decrease') { result = b * (1 - a / 100); title = `${f(b)} decreased by ${f(a)}% = ${f(result, 4)}`; }
        else { if (a + b === 0) return failure('The two values cannot sum to zero.'); result = Math.abs(a - b) / (Math.abs(a + b) / 2) * 100; title = `${f(result, 4)}% difference`; }
        return success(title, [['Result', f(result, 6)]], 'Percentage change uses the absolute starting value as its denominator.', 'The formula depends on the selected percentage operation.');
      }
      case 'loan': {
        const p = x('principal'); const annualRate = x('rate'); const months = Math.round(x('years') * 12);
        if (p <= 0 || annualRate < 0 || annualRate > 1000 || months <= 0 || months > 1200) return failure('Enter a positive loan amount, duration up to 100 years and a non-negative annual rate.');
        const r = annualRate / 1200; const payment = r === 0 ? p / months : p * r / (1 - (1 + r) ** -months); const total = payment * months;
        return success(money(payment) + ' estimated monthly payment', [['Total repaid', money(total)], ['Total interest', money(total - p)], ['Number of payments', months]], 'Fixed nominal rate, equal monthly payments, monthly compounding, no fees or insurance. This is an estimate, not a lender quote.', 'Payment = P × r ÷ (1 − (1 + r)^−n).');
      }
      case 'savings': {
        const initial = x('initial'); const monthly = x('monthly'); const annualRate = x('rate'); const months = Math.round(x('years') * 12);
        if (initial < 0 || monthly < 0 || annualRate < 0 || annualRate > 1000 || months <= 0 || months > 1200) return failure('Use non-negative balances and rates, and a duration between 1 month and 100 years.');
        const r = annualRate / 1200; const growth = (1 + r) ** months; const future = initial * growth + (r === 0 ? monthly * months : monthly * (growth - 1) / r); const deposits = initial + monthly * months;
        return success(money(future) + ' projected balance', [['Your deposits', money(deposits)], ['Estimated growth', money(future - deposits)], ['Months invested', months]], 'Monthly compounding with contributions at the end of each month. Returns are hypothetical and not guaranteed.', 'Future value = initial × (1+r)^n + contribution × (((1+r)^n−1) ÷ r).');
      }
      case 'working-hours': {
        const start = minutesOfDay(v.start); const end = minutesOfDay(v.end); const rest = x('break');
        if (!Number.isFinite(start) || !Number.isFinite(end) || rest < 0) return failure('Enter valid start and end times and a non-negative break.');
        const gross = (end - start + 1440) % 1440; const net = gross - rest;
        if (net < 0) return failure('The break cannot be longer than the shift.');
        return success(formatHours(net / 60) + ' worked', [['Gross shift', formatHours(gross / 60)], ['Break', `${f(rest, 0)} min`], ['Net hours (decimal)', f(net / 60, 3)], ['Overnight shift', end <= start ? 'Yes' : 'No']], 'A same-time start and end is treated as a zero-length shift, not a 24-hour shift.', 'Net time = (end − start, with midnight rollover) − break.');
      }
      case 'timesheet': {
        const rows = parseRows(v.sessions); const limit = x('limit');
        if (limit < 0 || limit > 24) return failure('Daily regular-hour threshold must be between 0 and 24.');
        const byDay = new Map(); let entries = 0;
        for (const row of rows) {
          const [date, startText, endText, breakText = '0'] = row;
          const start = minutesOfDay(startText); const end = minutesOfDay(endText); const pause = finite(breakText);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || !Number.isFinite(start) || !Number.isFinite(end) || pause < 0) continue;
          const mins = (end - start + 1440) % 1440 - pause;
          if (mins < 0) continue;
          byDay.set(date, (byDay.get(date) || 0) + mins); entries++;
        }
        if (!entries) return failure('Add at least one valid session: YYYY-MM-DD,start,end,break-minutes.');
        let total = 0; let overtime = 0; const daily = [];
        for (const [date, mins] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) { const ot = Math.max(0, mins - limit * 60); total += mins; overtime += ot; daily.push([date, `${formatHours(mins / 60)}${ot ? ` · ${formatHours(ot / 60)} OT` : ''}`]); }
        return success(formatHours(total / 60) + ' logged', [['Entries', entries], ['Total hours', formatHours(total / 60)], ['Regular hours', formatHours((total - overtime) / 60)], ['Overtime hours', formatHours(overtime / 60)], ...daily], 'Overtime is calculated per calendar day above your chosen threshold. Weekly rules, holidays and jurisdictional policies may differ.', 'Daily overtime = max(0, daily minutes − regular threshold).');
      }
      case 'leave-balance': {
        const hoursPerDay = x('hoursPerDay'); if (hoursPerDay <= 0) return failure('Hours per working day must be above zero.');
        const factor = v.unit === 'hours' ? 1 / hoursPerDay : v.unit === 'weeks' ? 5 : 1;
        const allowance = x('allowance') * factor; const used = x('used') * factor; const booked = x('booked') * factor; const remaining = allowance - used - booked;
        if (!nonnegative(x('allowance'), x('used'), x('booked'))) return failure('Leave values cannot be negative.');
        return success(f(remaining) + ' days remaining', [['Allowance', `${f(allowance)} days`], ['Used', `${f(used)} days`], ['Booked', `${f(booked)} days`], ['Remaining hours', `${f(remaining * hoursPerDay)} h`], ['Allowance committed', allowance ? `${f((used + booked) / allowance * 100)}%` : '—']], remaining < 0 ? 'The total used and booked leave exceeds the allowance.' : 'One working week is treated as five days.', 'Remaining = allowance − used − booked, converted to days.');
      }
      case 'date-diff': {
        if (!v.from || !v.to) return failure('Choose both dates.');
        const from = new Date(`${v.from}T00:00:00Z`); const to = new Date(`${v.to}T00:00:00Z`);
        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return failure('Choose valid dates.');
        const [a, b] = from <= to ? [from, to] : [to, from]; const days = Math.round((b - a) / 86400000); const weekends = String(v.weekend ?? '0,6').split(',').filter(Boolean).map(Number);
        let working = 0; for (let i = 0; i < days; i++) { const d = new Date(a.getTime() + i * 86400000); if (!weekends.includes(d.getUTCDay())) working++; }
        let years = b.getUTCFullYear() - a.getUTCFullYear(); let months = b.getUTCMonth() - a.getUTCMonth(); let restDays = b.getUTCDate() - a.getUTCDate();
        if (restDays < 0) { months--; restDays += new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), 0)).getUTCDate(); }
        if (months < 0) { years--; months += 12; }
        return success(`${days.toLocaleString()} calendar days`, [['Weeks + days', `${Math.floor(days / 7)} weeks ${days % 7} days`], ['Calendar span', `${years} years, ${months} months, ${restDays} days`], ['Working days', working], ['Weekend days', days - working]], 'The end date is not counted. Dates are reordered automatically if entered backwards.', 'Calendar-day difference; working days exclude the selected weekend weekdays.');
      }
      case 'deadline': {
        const date = new Date(v.deadline); if (Number.isNaN(date.getTime())) return failure('Choose a valid deadline date and time.');
        const ms = date.getTime() - (context.now || Date.now()); const overdue = ms < 0; const abs = Math.abs(ms); const days = Math.floor(abs / 86400000); const hours = Math.floor(abs % 86400000 / 3600000); const mins = Math.floor(abs % 3600000 / 60000); const secs = Math.floor(abs % 60000 / 1000);
        return success(`${overdue ? 'Overdue by' : 'Time remaining'} ${days}d ${hours}h ${mins}m`, [['Deadline', date.toLocaleString()], ['Days', days], ['Hours', hours], ['Minutes', mins], ['Seconds', secs]], overdue ? 'This deadline has passed.' : 'Countdown uses the browser clock and local time zone.', 'Remaining time = deadline timestamp − current timestamp.');
      }
      case 'meeting-cost': {
        const attendees = x('attendees'); const hourly = x('hourly'); const minutes = x('minutes'); const extra = x('extra'); const frequency = x('frequency');
        if (attendees <= 0 || minutes <= 0 || !nonnegative(hourly, extra, frequency)) return failure('Use at least one attendee, a positive duration and non-negative costs.');
        const cost = attendees * hourly * minutes / 60 + extra; const personHours = attendees * minutes / 60;
        return success(money(cost) + ' per meeting', [['Cost per attendee', money(cost / attendees)], ['Cost per minute', money(cost / minutes)], ['Person-hours used', `${f(personHours)} h`], ['Annual cost at this frequency', money(cost * frequency)]], 'Uses the average hourly compensation you enter. Benefits and overheads are excluded unless included in that rate.', 'Meeting cost = attendees × hourly compensation × duration + extras.');
      }
      case 'project-estimator': {
        const tasks = x('tasks'); const hours = x('hoursPerTask'); const complexity = finite(v.complexity, 1); const buffer = x('buffer'); const productive = x('productive');
        if (tasks <= 0 || hours <= 0 || productive <= 0 || productive > 24 || buffer < 0 || buffer > 500) return failure('Use positive tasks, task hours and productive hours/day; buffer must be 0–500%.');
        const base = tasks * hours; const adjusted = base * complexity; const total = adjusted * (1 + buffer / 100);
        return success(`${f(total)} hours · ${Math.ceil(total / productive)} working days`, [['Base estimate', `${f(base)} h`], ['After complexity', `${f(adjusted)} h`], ['With buffer', `${f(total)} h`], ['Working days', f(total / productive)], ['Five-day weeks', f(total / productive / 5)]], 'Estimates are planning inputs, not delivery guarantees. Use actual task history to improve future estimates.', 'Total = tasks × hours/task × complexity × (1 + buffer%).');
      }
      case 'productivity': {
        const focused = x('focused'); const total = x('total');
        if (total <= 0 || focused < 0 || focused > total) return failure('Focused hours must be between zero and total working hours.');
        const ratio = focused / total * 100; const free = total - focused;
        return success(f(ratio, 1) + '% focus ratio', [['Focused time', `${f(focused)} h`], ['Other work / switching', `${f(free)} h`], ['Weekly focus capacity (5 days)', `${f(focused * 5)} h`]], ratio < 40 ? 'Consider protecting one uninterrupted work block and batching messages.' : ratio < 65 ? 'There may be room to protect more deep-work time without removing necessary collaboration.' : ratio < 85 ? 'A substantial share of the day is focused. Protect recovery and context-switching breaks.' : 'Very high focus estimates can hide invisible coordination and recovery needs.', 'Focus ratio = focused hours ÷ total working hours × 100.');
      }
      case 'gpa': {
        const rows = parseRows(v.courses); if (!rows.length) return failure('Add courses as: course name, letter grade, credit hours.');
        let points = 0; let credits = 0; const detail = [];
        for (const row of rows) { const [name = 'Course', grade = '', creditText = ''] = row; const credit = finite(creditText); const gp = gradePoints(grade, v.scale); if (gp === null || credit <= 0) continue; points += gp * credit; credits += credit; detail.push([`${name} · ${grade.toUpperCase()}`, `${gp.toFixed(2)} × ${credit} credits`]); }
        if (credits <= 0) return failure('No valid courses found. Check letter grades and positive credit hours.');
        const gpa = points / credits; return success(`${gpa.toFixed(3)} GPA`, [['Credits counted', credits], ['Quality points', f(points, 3)], ['Weighted GPA', gpa.toFixed(3)], ...detail], 'Uses a common 4.0 or 4.3 grade-point mapping. Institutions may define different grade scales and rounding.', 'GPA = Σ(grade points × credits) ÷ Σ(credits).');
      }
      case 'grade': {
        const score = x('score'); const max = x('maximum'); const boundaries = [x('a'), x('b'), x('c'), x('d')];
        if (max <= 0 || score < 0 || boundaries.some((b, i) => b < 0 || b > 100 || (i > 0 && b > boundaries[i - 1]))) return failure('Use a positive maximum mark and descending grade boundaries from 0–100%.');
        const pct = score / max * 100; const letter = pct >= boundaries[0] ? 'A' : pct >= boundaries[1] ? 'B' : pct >= boundaries[2] ? 'C' : pct >= boundaries[3] ? 'D' : 'F';
        return success(`${f(pct, 2)}% · Grade ${letter}`, [['Marks', `${f(score)} / ${f(max)}`], ['Percentage', `${f(pct, 3)}%`], ['Letter grade', letter]], 'Uses the custom boundaries entered. Some grading systems include plus/minus bands.', 'Percentage = marks obtained ÷ maximum marks × 100.');
      }
      case 'final-exam': {
        const current = x('current'); const weight = x('weight') / 100; const target = x('target');
        if (weight <= 0 || weight > 1 || current < 0 || current > 100 || target < 0 || target > 100) return failure('Current and target grades must be 0–100%; final exam weight must be greater than 0 and at most 100%.');
        const needed = (target - current * (1 - weight)) / weight; const best = current * (1 - weight) + 100 * weight;
        return success(needed > 100 ? 'Target is not reachable with a 100% final' : needed <= 0 ? 'Target is already secured' : `${f(needed, 2)}% needed on the final`, [['Best possible course grade', `${f(best, 2)}%`], ['Required final score', `${f(needed, 2)}%`], ['Current weighted contribution', `${f(current * (1 - weight), 2)} points`], ['Final exam contribution', `${f(weight * 100)}% of course`]], needed > 100 ? 'Even a perfect final exam would not reach the requested target.' : 'Check your syllabus for rounding, dropped assessments and minimum-exam requirements.', 'Required final = (target − current × (1 − exam weight)) ÷ exam weight.');
      }
      case 'study-time': {
        const hours = x('hours'); const subjects = Math.round(x('subjects'));
        if (!v.exam || hours <= 0 || subjects <= 0 || subjects > 50) return failure('Choose an exam date, positive daily hours and 1–50 subjects.');
        const today = new Date(); today.setHours(0, 0, 0, 0); const exam = new Date(`${v.exam}T00:00:00`); const days = Math.ceil((exam - today) / 86400000);
        if (days <= 0) return failure('The exam date must be in the future.');
        const total = days * hours; return success(`${f(total)} planned study hours`, [['Days available', days], ['Hours per subject (even split)', `${f(total / subjects)} h`], ['Daily minutes per subject', `${f(hours * 60 / subjects, 0)} min`], ['Focus blocks (25 min)', Math.floor(total * 60 / 25)]], 'An equal split is a baseline, not a personalized priority model. Give more time to high-risk and low-confidence topics.', 'Available study time = calendar days × study hours/day.');
      }
      case 'profit-margin': {
        const cost = x('cost'); const price = x('price'); if (cost < 0 || price <= 0) return failure('Cost cannot be negative and selling price must be positive.');
        const profit = price - cost; return success(`${f(profit / price * 100)}% profit margin`, [['Profit per unit', money(profit)], ['Margin', `${f(profit / price * 100)}%`], ['Markup on cost', cost > 0 ? `${f(profit / cost * 100)}%` : '—'], ['Break-even price', money(cost)]], 'Excludes tax, transaction fees, overhead and other costs not included in the cost input.', 'Margin = (selling price − cost) ÷ selling price. Markup = profit ÷ cost.');
      }
      case 'vat-tax': {
        const amount = x('amount'); const rate = x('rate'); if (amount < 0 || rate < 0 || rate > 1000) return failure('Amount and tax rate must be non-negative; rate must not exceed 1,000%.');
        const net = v.mode === 'add' ? amount : amount / (1 + rate / 100); const gross = v.mode === 'add' ? amount * (1 + rate / 100) : amount;
        return success(v.mode === 'add' ? `Total ${money(gross)}` : `Net price ${money(net)}`, [['Net (before tax)', money(net)], ['Tax amount', money(gross - net)], ['Gross (with tax)', money(gross)]], 'This is arithmetic only, not tax advice. Check the applicable tax base, exemptions and local rules.', 'Gross = net × (1 + tax rate).');
      }
      case 'discount': {
        const price = x('price'); const discount = x('discount'); if (price < 0 || discount < 0 || discount > 100) return failure('Price must be non-negative and discount must be between 0% and 100%.');
        const saved = price * discount / 100; return success(`Pay ${money(price - saved)}`, [['Original price', money(price)], ['You save', money(saved)], ['Final price', money(price - saved)], ['Discount', `${f(discount)}%`]], 'The displayed saving excludes delivery, taxes and other fees.', 'Final price = original price × (1 − discount%).');
      }
      case 'unit-converter': {
        const converted = convertUnit(v.category, x('value'), v.from, v.to);
        return success(`${f(x('value'), 6)} ${v.from} = ${f(converted, 6)} ${v.to}`, [['Converted value', `${f(converted, 8)} ${v.to}`]], v.category === 'Data' ? 'Uses decimal units (1 kB = 1,000 bytes) and binary IEC units where marked KiB/MiB/GiB.' : 'Uses standard conversion constants.', 'Output = input × source unit factor ÷ target unit factor.');
      }
      default: return failure('This calculator is not available.');
    }
  } catch (error) {
    return failure(error instanceof Error ? error.message : 'Unable to calculate these inputs.');
  }
}

export function timePrice(price, profile, currency) {
  const metrics = profileMetrics(profile); const amount = finite(price); const rate = metrics.effectiveHourly;
  if (amount < 0) throw new Error('Purchase price cannot be negative.');
  if (rate <= 0) throw new Error('Add your salary and work schedule to your profile first.');
  const hours = amount / rate;
  return { price: amount, hours, workdays: hours / Math.max(1, finite(profile.hoursPerDay, 8)), workweeks: hours / Math.max(1, metrics.committedHoursPerWeek), currency, effectiveRate: rate };
}

export function jobMetrics(job) {
  const salary = annualizeSalary(finite(job.salary), job.period);
  const weeklyWork = Math.max(0, finite(job.hours)) + Math.max(0, finite(job.commute));
  const annualCommitment = weeklyWork * 52;
  const annualExpenses = Math.max(0, finite(job.monthlyExpenses)) * 12;
  const netOfEnteredCosts = salary - annualExpenses;
  return { annualSalary: salary, annualExpenses, netOfEnteredCosts, weeklyCommitment: weeklyWork, annualCommitment, effectiveHourly: annualCommitment > 0 ? netOfEnteredCosts / annualCommitment : 0, commuteHours: Math.max(0, finite(job.commute)) * 52 };
}

export function dayMetrics(tasks) {
  const segments = tasks.map((task) => {
    const start = minutesOfDay(task.start); const end = minutesOfDay(task.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return { ...task, minutes: 0, valid: false };
    const minutes = (end - start + 1440) % 1440;
    return { ...task, minutes, valid: minutes > 0 };
  });
  const allocated = segments.reduce((sum, task) => sum + (task.valid ? task.minutes : 0), 0);
  return { segments, allocated, free: 1440 - allocated, overbooked: allocated > 1440, percent: allocated / 1440 * 100 };
}

export function meetingMetrics({ attendees, hourly, minutes, elapsedSeconds = 0, extra = 0, frequency = 1 }) {
  const people = Math.max(0, finite(attendees));
  const rate = Math.max(0, finite(hourly));
  const plannedMinutes = Math.max(0, finite(minutes));
  const elapsedMinutes = Math.max(0, finite(elapsedSeconds)) / 60;
  const directCost = Math.max(0, finite(extra));
  const costPerMinute = people * rate / 60;
  const plannedCost = costPerMinute * plannedMinutes + directCost;
  const cost = costPerMinute * elapsedMinutes + (elapsedMinutes > 0 ? directCost : 0);
  const annualCost = plannedCost * Math.max(0, finite(frequency));
  return {
    cost, plannedCost, personHours: people * elapsedMinutes / 60,
    costPerMinute, annualCost, elapsedMinutes, plannedMinutes
  };
}

export function deadlinePlan({ tasks, deadline, hoursPerDay, daysPerWeek = 5, now = Date.now() }) {
  const due = new Date(deadline).getTime();
  if (!Number.isFinite(due) || due <= now) throw new Error('Choose a deadline in the future.');
  const totalHours = Math.max(0, finite(tasks)); const dailyCapacity = Math.max(0, finite(hoursPerDay));
  if (dailyCapacity <= 0 || totalHours <= 0) throw new Error('Add a workload and available hours per day.');
  const calendarDays = Math.max(1, Math.ceil((due - now) / 86400000));
  const workdays = Math.max(1, Math.ceil(calendarDays * Math.min(7, Math.max(1, finite(daysPerWeek))) / 7));
  const requiredPerDay = totalHours / workdays; const capacity = workdays * dailyCapacity;
  return { totalHours, calendarDays, workdays, requiredPerDay, dailyCapacity, capacity, bufferHours: capacity - totalHours, feasible: capacity >= totalHours, utilization: totalHours / capacity * 100 };
}

export function realityChain(profile, extras = {}) {
  const p = profileMetrics(profile); const purchase = Math.max(0, finite(extras.purchase)); const meetingMinutes = Math.max(0, finite(extras.meetingMinutes)); const weeklyMeetings = Math.max(0, finite(extras.weeklyMeetings));
  const meetingCostYear = weeklyMeetings * meetingMinutes / 60 * p.grossHourly * Math.max(0, finite(extras.attendees, 1)) * 52;
  const meetingHoursYear = weeklyMeetings * meetingMinutes / 60 * Math.max(0, finite(extras.attendees, 1)) * 52;
  const purchaseHours = p.effectiveHourly > 0 ? purchase / p.effectiveHourly : 0;
  return { ...p, purchase, purchaseHours, meetingCostYear, meetingHoursYear, annualCommuteHours: p.annualCommuteHours, availableNonworkHours: Math.max(0, 168 - p.committedHoursPerWeek - 7 * 8) * 52 };
}

export function understandPrompt(text) {
  const q = String(text || '').trim(); const lower = q.toLowerCase();
  const amountMatch = q.match(/(?:\$|€|£)\s*([\d,]+(?:\.\d+)?)/) || q.match(/([\d,]+(?:\.\d+)?)\s*(?:egp|usd|eur|gbp|dollars?|pounds?)/i) || q.match(/(?:worth|cost|price|buy|purchase)[^\d]{0,24}([\d,]+(?:\.\d+)?)/i);
  const amount = amountMatch ? finite(amountMatch[1]) : null;
  if (/job|offer|career|compare.*salary|two salaries/.test(lower)) return { route: 'decisions', amount, intent: 'job-comparison' };
  if (/should i|which option|which path|trade.?off|decision|worth it|choose between|compare.*(time|money|option)|consequence/.test(lower)) return { route: 'consequence-map', amount, intent: 'decision-consequences' };
  if (/meeting|standup|conference call/.test(lower)) return { route: 'meeting', amount, intent: 'meeting-cost' };
  if (/exam|deadline|study plan|study schedule|finish studying|rescue plan/.test(lower)) return { route: 'deadline-lab', amount, intent: 'deadline-plan' };
  if (/24.?hour|plan my day|organize.*day|daily schedule|time budget/.test(lower)) return { route: 'workday', amount, intent: 'day-planning' };
  if (/purchase|buy|price|worth|cost.*hour|hour.*cost/.test(lower)) return { route: 'timeprice', amount, intent: 'time-price' };
  if (/salary|wage|pay per hour/.test(lower)) return { route: 'calc/salary', amount, intent: 'salary' };
  if (/loan|mortgage|repayment/.test(lower)) return { route: 'calc/loan', amount, intent: 'loan' };
  if (/saving|save.*goal/.test(lower)) return { route: 'calc/savings', amount, intent: 'savings' };
  if (/gpa|grade point/.test(lower)) return { route: 'calc/gpa', amount, intent: 'gpa' };
  if (/tax|vat/.test(lower)) return { route: 'calc/vat-tax', amount, intent: 'tax' };
  if (/discount|sale price/.test(lower)) return { route: 'calc/discount', amount, intent: 'discount' };
  const terms = lower.split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  let best = null; let bestScore = 0;
  for (const item of CALCULATORS) {
    const tokens = `${item.name} ${item.description} ${item.category}`.toLowerCase();
    const score = terms.reduce((sum, word) => sum + (tokens.includes(word) ? (item.name.toLowerCase().includes(word) ? 3 : 1) : 0), 0);
    if (score > bestScore) { best = item; bestScore = score; }
  }
  return best && bestScore > 0 ? { route: `calc/${best.id}`, amount, intent: best.id } : { route: 'tools', amount, intent: 'explore' };
}
