export const CATEGORIES = [
  { id: 'money', name: 'Money', icon: '◈', hint: 'Pay, borrowing, saving and spending' },
  { id: 'time', name: 'Time', icon: '◷', hint: 'Shifts, leave, dates and deadlines' },
  { id: 'work', name: 'Work & focus', icon: '⌁', hint: 'Meetings, delivery and productivity' },
  { id: 'study', name: 'Study', icon: '⌘', hint: 'Grades, GPA and exam planning' },
  { id: 'business', name: 'Business', icon: '↗', hint: 'Pricing, tax and conversions' }
];

const field = (key, label, value, type = 'number', extra = {}) => ({ key, label, value, type, ...extra });

export const CALCULATORS = [
  { id: 'salary', category: 'money', icon: '◈', name: 'Salary calculator', description: 'Translate pay across yearly, monthly, weekly, daily and hourly views.', featured: true, fields: [field('amount', 'Salary amount', 5000), field('period', 'Salary period', 'month', 'select', { options: [['year','Yearly'],['month','Monthly'],['week','Weekly']] }), field('days', 'Working days per week', 5), field('hours', 'Hours per day', 8)] },
  { id: 'overtime', category: 'money', icon: '↗', name: 'Overtime calculator', description: 'See regular pay, overtime pay and total earnings at your chosen multiplier.', fields: [field('wage','Hourly wage',20),field('regular','Regular hours',40),field('overtime','Overtime hours',6),field('multiplier','Overtime multiplier',1.5,'select',{options:[['1.25','1.25×'],['1.5','1.5×'],['2','2×'],['2.5','2.5×']]})] },
  { id: 'hourly-to-monthly', category: 'money', icon: '◷', name: 'Hourly to salary', description: 'Convert an hourly rate into daily, weekly, monthly and annual pay.', fields: [field('wage','Hourly wage',25),field('hours','Hours per day',8),field('days','Days per week',5),field('weeks','Weeks per year',52)] },
  { id: 'percentage', category: 'money', icon: '%', name: 'Percentage explorer', description: 'Calculate percentages, percentage changes, increases and decreases.', fields: [field('mode','Calculation','of','select',{options:[['of','X% of Y'],['what','X is what % of Y'],['change','Percentage change X → Y'],['increase','Increase Y by X%'],['decrease','Decrease Y by X%'],['difference','Percentage difference']] }),field('x','Value X',20),field('y','Value Y',150)] },
  { id: 'loan', category: 'money', icon: '⌂', name: 'Loan repayment', description: 'Estimate monthly repayment, total paid and interest for a fixed-rate loan.', fields: [field('principal','Loan amount',20000),field('rate','Annual interest rate (%)',6.5),field('years','Duration (years)',5)] },
  { id: 'savings', category: 'money', icon: '◉', name: 'Savings growth', description: 'Project a savings goal with recurring deposits and compound interest.', fields: [field('initial','Starting balance',1000),field('monthly','Monthly contribution',200),field('rate','Annual interest rate (%)',4),field('years','Years',10)] },
  { id: 'working-hours', category: 'time', icon: '◷', name: 'Working hours', description: 'Calculate a shift after breaks, including overnight shifts.', fields: [field('start','Start time','09:00','time'),field('end','End time','17:30','time'),field('break','Break (minutes)',30)] },
  { id: 'timesheet', category: 'time', icon: '▤', name: 'Timesheet analyzer', description: 'Paste sessions and calculate daily, weekly, regular and overtime totals.', fields: [field('limit','Regular hours per day',8),field('sessions','Sessions (one per line)', '2026-12-21,09:00,18:00,60\n2026-12-22,09:00,17:30,30', 'textarea', { help: 'Format: YYYY-MM-DD,start,end,break-minutes' })] },
  { id: 'leave-balance', category: 'time', icon: '⌑', name: 'Leave balance', description: 'Track your allowance, booked leave and remaining time off.', fields: [field('unit','Leave unit','days','select',{options:[['days','Days'],['hours','Hours'],['weeks','Weeks']]}),field('allowance','Annual allowance',25),field('used','Leave used',8),field('booked','Leave booked',0),field('hoursPerDay','Hours per day',8)] },
  { id: 'date-diff', category: 'time', icon: '▦', name: 'Date difference', description: 'Count calendar days, weeks, months and working days between dates.', fields: [field('from','From','2026-12-22','date'),field('to','To','2027-01-21','date'),field('weekend','Weekend','0,6','select',{options:[['0,6','Saturday + Sunday'],['5,6','Friday + Saturday'],['0','Sunday only'],['','No weekend days']]})] },
  { id: 'deadline', category: 'time', icon: '◴', name: 'Deadline countdown', description: 'Calculate the exact remaining time or how long a deadline is overdue.', fields: [field('deadline','Deadline','2026-12-23T17:00','datetime-local')] },
  { id: 'meeting-cost', category: 'work', icon: '◎', name: 'Meeting cost', description: 'Understand the salary cost, person-hours and repeated annual impact of meetings.', fields: [field('attendees','Attendees',8),field('hourly','Average hourly compensation',45),field('minutes','Duration (minutes)',60),field('extra','Additional cost',0),field('frequency','Occurrences per year',52)] },
  { id: 'project-estimator', category: 'work', icon: '⌁', name: 'Project estimator', description: 'Estimate delivery time with complexity and contingency buffers.', fields: [field('tasks','Number of tasks',10),field('hoursPerTask','Hours per task',4),field('complexity','Complexity factor',1,'select',{options:[['0.8','Simple · 0.8×'],['1','Standard · 1×'],['1.5','Complex · 1.5×'],['2','Very complex · 2×']]}),field('buffer','Contingency buffer (%)',15),field('productive','Productive hours per day',6)] },
  { id: 'productivity', category: 'work', icon: '✳', name: 'Focus ratio', description: 'Measure focus time, context-switching room and your weekly deep-work capacity.', fields: [field('focused','Focused hours',5),field('total','Total work hours',8)] },
  { id: 'gpa', category: 'study', icon: '⌘', name: 'GPA calculator', description: 'Calculate credit-weighted GPA from courses, grades and credit hours.', fields: [field('scale','Scale','4.0','select',{options:[['4.0','4.0 scale'],['4.3','4.3 scale']]}),field('courses','Courses','Mathematics,A-,4\nHistory,B+,3\nBiology,A,4','textarea',{help:'Format: course name, letter grade, credit hours'})] },
  { id: 'grade', category: 'study', icon: '▤', name: 'Grade calculator', description: 'Convert marks into a percentage and grade using your own boundaries.', fields: [field('score','Marks obtained',82),field('maximum','Maximum marks',100),field('a','A boundary (%)',90),field('b','B boundary (%)',80),field('c','C boundary (%)',70),field('d','D boundary (%)',60)] },
  { id: 'final-exam', category: 'study', icon: '⌖', name: 'Final exam target', description: 'Work backward from the final course grade you want to the exam score required.', fields: [field('current','Current course grade (%)',82),field('weight','Final exam weight (%)',30),field('target','Desired final grade (%)',90)] },
  { id: 'study-time', category: 'study', icon: '✧', name: 'Study time planner', description: 'Calculate available study hours and an even baseline per subject.', fields: [field('hours','Study hours per day',3),field('subjects','Number of subjects',4),field('exam','Exam date','2027-01-05','date')] },
  { id: 'profit-margin', category: 'business', icon: '↗', name: 'Profit & markup', description: 'Find profit, margin and markup from cost and selling price.', fields: [field('cost','Cost price',60),field('price','Selling price',100)] },
  { id: 'vat-tax', category: 'business', icon: '▱', name: 'VAT & tax', description: 'Add tax to a net price or extract it from a tax-inclusive total.', fields: [field('mode','Mode','add','select',{options:[['add','Add tax'],['remove','Remove included tax']]}),field('amount','Amount',100),field('rate','Tax rate (%)',14)] },
  { id: 'discount', category: 'business', icon: '◇', name: 'Discount calculator', description: 'Compare original price, savings and final amount after a discount.', fields: [field('price','Original price',80),field('discount','Discount (%)',25)] },
  { id: 'unit-converter', category: 'business', icon: '⇄', name: 'Unit converter', description: 'Convert length, weight, temperature, volume, speed and data storage.', fields: [field('category','Unit family','Length','select',{options:[['Length','Length'],['Weight','Weight'],['Temperature','Temperature'],['Volume','Volume'],['Speed','Speed'],['Data','Data']]}),field('value','Value',1),field('from','From unit','m','select',{options:[['m','Meter'],['km','Kilometer'],['mi','Mile'],['ft','Foot'],['cm','Centimeter']]}),field('to','To unit','km','select',{options:[['km','Kilometer'],['m','Meter'],['mi','Mile'],['ft','Foot'],['cm','Centimeter']]})] }
];

export const FEATURE_TOOLS = [
  { id: 'consequence-map', title: 'Consequence Map', kicker: 'SEE THE TRADE-OFF', icon: '✧', description: 'Plot a choice across money and time, set your own exchange rate and see what would change your mind.' },
  { id: 'timeprice', title: 'Time Price Tag', kicker: 'THE REAL PRICE', icon: '◷', description: 'Translate any purchase into the working hours and days it represents.' },
  { id: 'decisions', title: 'What-If Studio', kicker: 'COMPARE POSSIBILITIES', icon: '⇄', description: 'Compare two job offers on income, time, commute and true effective pay.' },
  { id: 'workday', title: '24-Hour Reality', kicker: 'DESIGN YOUR DAY', icon: '◴', description: 'Reallocate a day and see the difference between committed and available time.' },
  { id: 'meeting', title: 'Meeting Cost Meter', kicker: 'LIVE COST', icon: '◎', description: 'Watch the cost of a meeting accumulate in real time.' },
  { id: 'deadline-lab', title: 'Deadline Architect', kicker: 'BUILD A RESCUE PLAN', icon: '⌖', description: 'Turn a due date and a workload into a realistic daily plan.' },
  { id: 'reality-chain', title: 'Reality Chain', kicker: 'CONNECT THE DOTS', icon: '⌁', description: 'Connect recurring work, money and time into one yearly picture.' },
  { id: 'custom', title: 'Formula Forge', kicker: 'MAKE YOUR OWN TOOL', icon: '✧', description: 'Build a reusable calculator from your own formula—without writing code.' }
];

export const DEFAULT_PROFILE = {
  displayName: '', currency: 'USD', salary: 0, salaryPeriod: 'month', workingDays: 5,
  hoursPerDay: 8, commuteHoursPerWeek: 0, taxNote: 'Gross compensation unless otherwise stated'
};

export const DEFAULT_STATE = {
  version: 3,
  profile: { ...DEFAULT_PROFILE },
  decisionMap: {
    optionA: { label: 'Keep the current path', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
    optionB: { label: 'Make the change', oneTimeCash: 0, monthlyCash: 0, weeklyHours: 0 },
    timeValue: 0
  },
  preferences: { theme: 'dark', compact: false },
  favorites: ['salary', 'meeting-cost', 'gpa'],
  receipts: [],
  dayPlan: [
    { id: 'sleep', label: 'Sleep & recovery', start: '23:00', end: '07:00', color: '#8a83f6' },
    { id: 'morning', label: 'Morning routine', start: '07:00', end: '08:00', color: '#62b5cb' },
    { id: 'work', label: 'Work', start: '09:00', end: '17:00', color: '#aa8af0' },
    { id: 'commute', label: 'Commute', start: '08:00', end: '09:00', color: '#dc9c6b' },
    { id: 'evening', label: 'Personal time', start: '17:00', end: '23:00', color: '#4fa98d' }
  ],
  goals: [],
  chains: [],
  customCalculators: [],
  cloud: null
};
