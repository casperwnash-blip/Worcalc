import { CALCULATORS, CATEGORIES, FEATURE_TOOLS, DEFAULT_PROFILE } from './core/catalog.js';
import { loadState, saveState, exportFile, downloadBackup, importBackupFile, resetState } from './core/store.js';
import { calculate, formatMoney, profileMetrics, timePrice, jobMetrics, dayMetrics, meetingMetrics, deadlinePlan, realityChain, understandPrompt, finite } from './core/math.js';
import { evaluateFormula, validateVariableDefinitions } from './core/formula.js';
import { calculateDecisionMap, DEFAULT_DECISION_MAP, normalizeDecisionMap } from './core/decision.js';
import { createCloudVault, pushCloudVault, pullCloudVault, deleteCloudVault, exportRecoveryKey, importRecoveryKeyFile, createPublicShare, getPublicShare, askCloudAI } from './core/sync.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const app = $('#app');
let state = loadState();
let apiConfig = { features: { encryptedCloudVault: false, publicReceiptLinks: false, aiAssistant: false } };
let currentRoute = 'home';
let activeCategory = 'all';
let toolQuery = '';
let calculatorDrafts = {};
let customEditingId = null;
let customCalculatorDrafts = {};
let timePriceDraft = null;
let meeting = { running: false, elapsed: 0, startedAt: null, interval: null };
let toastTimer = null;
let isRendering = false;
let assistantOpen = true;
let assistantBusy = false;
let assistantMessages = [{ role: 'assistant', content: 'Hi! I’m your WorkCalc assistant. Tell me what you want to understand, and we can work through it together.' }];

const money = (value) => formatMoney(value, state.profile.currency || 'USD');
const num = (value, fallback = 0) => finite(value, fallback);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const attr = esc;
const todayISO = () => {
  const date = new Date(); date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};
const addDaysISO = (days) => { const d = new Date(); d.setDate(d.getDate() + days); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const timeLabel = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const selected = (value, target) => String(value) === String(target) ? 'selected' : '';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const NAV = [
  { id: 'home', icon: '⌂', label: 'Today' },
  { id: 'consequence-map', icon: '✧', label: 'Consequence Map' },
  { id: 'tools', icon: '▦', label: 'Calculator workbench', count: '22' },
  { id: 'custom', icon: '✧', label: 'Formula Forge' },
  { id: 'decisions', icon: '⇄', label: 'What-If Studio' },
  { id: 'reality-chain', icon: '⌁', label: 'Reality Chain' },
  { id: 'workday', icon: '◷', label: '24-Hour Reality' },
  { id: 'meeting', icon: '◎', label: 'Meeting Cost Meter' },
  { id: 'deadline-lab', icon: '⌖', label: 'Deadline Architect' },
  { id: 'receipts', icon: '▤', label: 'Decision receipts', count: () => state.receipts.length || '' },
  { id: 'profile', icon: '◉', label: 'Your baseline' }
];
const MOBILE_NAV = ['home', 'consequence-map', 'tools', 'workday', 'receipts'];

function getRoute() {
  const hash = location.hash.replace(/^#\/?/, '');
  const valid = new Set([...NAV.map((n) => n.id), 'timeprice', 'about']);
  if (hash.startsWith('calc/') || hash.startsWith('custom/')) return hash;
  return valid.has(hash) ? hash : 'home';
}
function go(route) {
  const hash = `#${route === 'home' ? '' : route}`;
  if (location.hash === hash || (route === 'home' && !location.hash)) { currentRoute = route; render(); return; }
  location.hash = hash;
}
function updateTheme() {
  document.documentElement.dataset.theme = state.preferences.theme === 'light' ? 'light' : 'dark';
}
function persist() {
  if (!saveState(state)) toast('Storage is full or unavailable. Export a backup before continuing.');
  updateTheme();
}
function toast(message) {
  const region = $('#toast-region'); if (!region) return;
  region.innerHTML = `<div class="toast">${esc(message)}</div>`;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { region.innerHTML = ''; }, 3300);
}
function getCalculator(id) { return CALCULATORS.find((calculator) => calculator.id === id); }
function currentCurrencyOptions() {
  return ['USD','EGP','EUR','GBP','AED','SAR','CAD','AUD','JPY','INR','NGN','BRL'].map((code) => `<option value="${code}" ${selected(state.profile.currency, code)}>${code}</option>`).join('');
}
function navButton(item, isMobile = false) {
  const active = currentRoute === item.id || (currentRoute.startsWith('calc/') && item.id === 'tools') || (currentRoute.startsWith('custom/') && item.id === 'custom');
  const count = typeof item.count === 'function' ? item.count() : item.count;
  const mobileLabels = { home: 'Today', 'consequence-map': 'Map', tools: 'Tools', workday: 'Day', receipts: 'Saved' };
  const label = isMobile ? (mobileLabels[item.id] || item.label) : item.label;
  return `<button class="nav-item ${active ? 'active' : ''}" data-route="${attr(item.id)}" aria-label="${attr(item.label)}" title="${attr(item.label)}" ${active ? 'aria-current="page"' : ''}><span class="nav-icon">${item.icon}</span><span>${esc(label)}</span>${count ? `<span class="nav-count">${esc(count)}</span>` : ''}</button>`;
}
function renderAssistantChat() {
  const messages = assistantMessages.slice(-12).map((message) =>
    `<div style="align-self:${message.role === 'user' ? 'flex-end' : 'flex-start'};max-width:90%;padding:10px 12px;border-radius:14px;background:${message.role === 'user' ? 'var(--accent, #6657e8)' : 'var(--surface-2, #202638)'};color:${message.role === 'user' ? '#fff' : 'var(--text, #f4f5fb)'};white-space:pre-wrap;overflow-wrap:anywhere">${esc(message.content)}</div>`
  ).join('');
  if (!assistantOpen) return `<button type="button" data-action="assistant-toggle" aria-label="Open WorkCalc assistant" style="position:fixed;right:18px;bottom:82px;z-index:1000;border:0;border-radius:999px;padding:14px 18px;background:#6657e8;color:white;box-shadow:0 8px 30px #0005;font-weight:700">✦ Ask WorkCalc</button>`;
  return `<section aria-label="WorkCalc chat assistant" style="position:fixed;right:16px;bottom:78px;z-index:1000;width:min(370px,calc(100vw - 28px));height:min(490px,calc(100dvh - 110px));display:flex;flex-direction:column;background:var(--panel, #151b2b);color:var(--text, #f4f5fb);border:1px solid var(--border, #343b50);border-radius:18px;box-shadow:0 18px 55px #0008;overflow:hidden">
    <header style="display:flex;align-items:center;justify-content:space-between;padding:13px 15px;border-bottom:1px solid var(--border, #343b50)"><div><strong>✦ WorkCalc assistant</strong><div style="font-size:11px;opacity:.7">Ask · clarify · decide</div></div><button type="button" data-action="assistant-toggle" aria-label="Minimize assistant" style="background:transparent;border:0;color:inherit;font-size:22px;padding:2px 8px">−</button></header>
    <div id="assistant-chat-messages" role="log" aria-live="polite" style="flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:9px;padding:13px">${messages}${assistantBusy ? '<div style="font-size:12px;opacity:.7">WorkCalc is thinking…</div>' : ''}</div>
    <form id="assistant-chat-form" style="display:flex;gap:8px;padding:11px;border-top:1px solid var(--border, #343b50)"><input id="assistant-chat-input" aria-label="Message WorkCalc assistant" autocomplete="off" placeholder="Ask a follow-up…" style="flex:1;min-width:0;border-radius:12px;padding:11px;background:var(--surface, #202638);color:inherit;border:1px solid var(--border, #343b50)"><button class="button button-primary" type="submit" ${assistantBusy ? 'disabled' : ''}>Send</button></form>
  </section>`;
}

function shell(content) {
  const compactName = state.profile.displayName ? esc(state.profile.displayName.split(/\s+/)[0]) : 'Profile';
  return `<div class="app-shell">
    <header class="topbar">
      <button class="brand button-quiet" data-route="home" aria-label="WorkCalc home"><span class="brand-mark">W</span><span><span class="brand-name">WORKCALC</span><span class="brand-sub">Personal reality engine</span></span></button>
      <div class="topbar-center"><span class="topbar-kicker">CALCULATE &nbsp;/&nbsp; SIMULATE &nbsp;/&nbsp; DECIDE</span></div>
      <div class="top-actions">
        <select class="select-compact" id="global-currency" aria-label="Display currency">${currentCurrencyOptions()}</select>
        <button class="icon-button" id="theme-toggle" aria-label="Toggle color theme" title="Toggle theme">${state.preferences.theme === 'dark' ? '☼' : '☾'}</button>
        <button class="profile-button" data-route="profile"><span class="avatar">${compactName.slice(0,1).toUpperCase()}</span><span>${compactName}</span></button>
      </div>
    </header>
    <div class="layout">
      <aside class="sidebar" aria-label="Main navigation">
        <div class="side-label">Your workspace</div><nav class="nav-list">${NAV.slice(0,6).map((item) => navButton(item)).join('')}</nav>
        <div class="side-label" style="margin-top:14px">Your day</div><nav class="nav-list">${NAV.slice(6,9).map((item) => navButton(item)).join('')}</nav>
        <div class="side-label" style="margin-top:14px">Your records</div><nav class="nav-list">${NAV.slice(9).map((item) => navButton(item)).join('')}</nav>
        <div class="side-spacer"></div>
        <div class="privacy-card"><span class="privacy-dot"></span><strong>Private by default</strong><p>Your calculations stay in this browser unless you deliberately enable encrypted sync or publish a receipt.</p></div>
        <button class="nav-item" data-route="about" style="margin-top:8px"><span class="nav-icon">✳</span><span>Product principles</span></button>
      </aside>
      <main class="main" id="main" tabindex="-1">${content}</main>
    </div>
    ${renderAssistantChat()}
    <nav class="mobile-bottom" aria-label="Mobile navigation">${MOBILE_NAV.map((id) => navButton(NAV.find((item) => item.id === id), true)).join('')}</nav>
  </div>`;
}
function pageHeader(kicker, title, description, action = '') {
  return `<header class="page-header"><div><span class="eyebrow">${esc(kicker)}</span><h1>${title}</h1><p class="page-description">${esc(description)}</p></div>${action ? `<div>${action}</div>` : ''}</header>`;
}
function featureCard(feature) {
  return `<button class="feature-card" data-route="${attr(feature.id)}" style="text-align:left;color:inherit"><span class="feature-icon">${feature.icon}</span><span class="feature-kicker">${esc(feature.kicker)}</span><h3>${esc(feature.title)}</h3><p>${esc(feature.description)}</p><span class="feature-link">Open experience ↗</span></button>`;
}
function statCard(label, value, foot, extra = '') {
  return `<article class="stat-card"><div class="stat-label">${esc(label)}</div><div class="stat-value">${value}</div><div class="stat-foot">${esc(foot || '')}</div>${extra}</article>`;
}
function toolCard(calculator) {
  const isFav = state.favorites.includes(calculator.id);
  const category = CATEGORIES.find((item) => item.id === calculator.category)?.name || calculator.category;
  return `<article class="tool-card">
    <div class="tool-card-top"><span class="tool-glyph">${calculator.icon}</span><button class="favorite-button ${isFav ? 'active' : ''}" data-action="favorite" data-id="${attr(calculator.id)}" aria-label="${isFav ? 'Remove from' : 'Add to'} favorites">${isFav ? '★' : '☆'}</button></div>
    <button class="button-quiet" data-route="calc/${attr(calculator.id)}" style="margin:0;padding:0;text-align:left;display:block;color:inherit"><h3>${esc(calculator.name)}</h3><p>${esc(calculator.description)}</p></button>
    <div class="tool-card-foot"><span>${esc(category)}</span><span>Open ↗</span></div>
  </article>`;
}
function recentReceipts(limit = 3) {
  return [...state.receipts].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}
function renderDashboard() {
  const p = profileMetrics(state.profile);
  const hasProfile = state.profile.salary > 0 && state.profile.workingDays > 0 && state.profile.hoursPerDay > 0;
  const greet = state.profile.displayName ? `Welcome back, ${esc(state.profile.displayName.split(/\s+/)[0])}.` : 'Your next decision starts here.';
  const favorites = CALCULATORS.filter((item) => state.favorites.includes(item.id)).slice(0,4);
  const recent = recentReceipts(3);
  return `<section class="hero-panel">
    <div class="hero-content">
      <span class="eyebrow">THE PERSONAL REALITY ENGINE</span>
      <h1>${greet}<br><span class="gradient-text">Make every number mean something.</span></h1>
      <p>Money is one measure. Time is another. WorkCalc connects both—so you can see the trade-offs behind jobs, purchases, schedules, study plans and everyday decisions.</p>
      <form class="prompt-composer" id="ask-form"><input id="ask-input" autocomplete="off" placeholder="Ask: What does a 12,000 purchase cost in work hours?" aria-label="Describe what you want to understand"><button class="button button-primary" type="submit">Explore ↗</button></form>
      <div class="prompt-foot"><span>Local routing · Exact arithmetic stays deterministic</span><label class="ai-opt-in"><input type="checkbox" id="ai-consent" ${state.preferences.useCloudAI ? 'checked' : ''} ${apiConfig.features.aiAssistant ? '' : 'disabled'}> Use cloud AI for my questions</label></div>
      <p class="ai-status" role="status">${apiConfig.features.aiAssistant ? 'Cloud AI is available. Questions are sent only while this option is enabled.' : 'Cloud AI is not connected in this deployment. Local question routing is still available.'}</p>
      <div class="prompt-chips"><button class="prompt-chip" data-prompt="How many work hours is a purchase worth 250?">⌛ Price in work hours</button><button class="prompt-chip" data-prompt="Compare two job offers">⇄ Compare job offers</button><button class="prompt-chip" data-prompt="Help me organize my 24 hour day">◷ Plan my day</button></div>
      <button class="hero-map-cta" data-route="consequence-map"><span class="hero-map-glyph">✧</span><span><strong>Build a Consequence Map</strong><small>See the money-and-time shape of a decision before you make it.</small></span><span class="hero-map-arrow">↗</span></button>
    </div>
    <div class="hero-orbit" aria-hidden="true"><div class="orbit-center"><span style="font-size:8px;color:#aeb7d1;letter-spacing:.13em">MONEY · TIME</span><b>WORKCALC</b><span>One connected view</span></div><span class="orbit-node one">◈</span><span class="orbit-node two">◷</span><span class="orbit-node three">⌁</span><span class="orbit-node four">✧</span></div>
  </section>
  <section class="section grid grid-4">
    ${statCard('Effective hourly value', hasProfile ? money(p.effectiveHourly) : '—', hasProfile ? 'After commute time, before tax and personal expenses' : 'Set your baseline to unlock time-based insights')}
    ${statCard('Time committed / week', hasProfile ? `${p.committedHoursPerWeek.toFixed(1)}h` : '—', 'Work hours plus commute time')}
    ${statCard('Annual commute time', hasProfile ? `${p.annualCommuteHours.toFixed(0)}h` : '—', 'A year of repeated journeys, made visible')}
    ${statCard('Saved decision receipts', state.receipts.length, 'Your own calculation trail')}
  </section>
  <section class="section"><div class="section-heading"><div><span class="eyebrow">SIGNATURE EXPERIENCES</span><h2>Move from answers to understanding.</h2><p>Connected tools for questions that don't fit inside one calculator.</p></div><span class="badge info">WorkCalc 3.2</span></div><div class="grid grid-3">${FEATURE_TOOLS.map(featureCard).join('')}</div></section>
  <section class="section grid grid-main">
    <div><div class="section-heading"><div><span class="eyebrow">YOUR WORKBENCH</span><h2>Precision tools, ready.</h2><p>Twenty-two focused calculators. One consistent set of assumptions.</p></div><button class="button button-secondary button-small" data-route="tools">All 22 tools ↗</button></div><div class="grid grid-2">${(favorites.length ? favorites : CALCULATORS.slice(0,4)).map(toolCard).join('')}</div></div>
    <div class="card"><div class="card-title-row"><div><span class="eyebrow">YOUR DECISION TRAIL</span><h3>Recently saved</h3><p>Useful results, kept together.</p></div><button class="button button-quiet button-small" data-route="receipts">View all ↗</button></div>${recent.length ? recent.map((r) => `<div class="receipt" style="margin-bottom:8px"><div class="receipt-head"><h3>${esc(r.title)}</h3><span class="receipt-date">${esc(new Date(r.createdAt).toLocaleDateString())}</span></div><p>${esc(r.summary)}</p></div>`).join('') : `<div class="empty-state"><strong>No receipts yet.</strong>Save a result to start your decision trail.</div>`}</div>
  </section>
  <footer class="footer"><span>WORKCALC · Calculate / Simulate / Decide</span><span>Browser-first by design · No account required</span><button class="button button-quiet button-small" data-route="about">How it works</button></footer>`;
}

function renderTools() {
  const q = toolQuery.trim().toLowerCase();
  const filtered = CALCULATORS.filter((item) => (activeCategory === 'all' || item.category === activeCategory) && (!q || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(q)));
  const customMatches = activeCategory === 'all' ? state.customCalculators.filter((item) => !q || `${item.title} ${item.description} ${item.formula}`.toLowerCase().includes(q)) : [];
  return `${pageHeader('THE WORKBENCH', 'Find the number.<br><span class="gradient-text">Understand what it means.</span>', 'Twenty-two ready-made calculators, plus a personal toolbox you can extend with your own formulas.')}
    <div class="section" style="margin-top:0"><div class="section-heading"><div><h2>All calculators <span class="muted">(${filtered.length})</span></h2><p>Filter by life area or search in plain language.</p></div><div class="search-bar"><span>⌕</span><input id="tool-search" value="${attr(toolQuery)}" placeholder="Search salary, GPA, overtime…" aria-label="Search calculators"><kbd class="kbd">/</kbd></div></div>
    <div class="category-tabs"><button class="category-tab ${activeCategory === 'all' ? 'active' : ''}" data-category="all">All tools · 22</button>${CATEGORIES.map((cat) => `<button class="category-tab ${activeCategory === cat.id ? 'active' : ''}" data-category="${cat.id}">${cat.icon} ${esc(cat.name)}</button>`).join('')}<button class="category-tab ${activeCategory === 'favorites' ? 'active' : ''}" data-category="favorites">★ Favorites</button></div>
    <div class="grid grid-3" id="tool-grid">${(activeCategory === 'favorites' ? CALCULATORS.filter((item) => state.favorites.includes(item.id) && (!q || `${item.name} ${item.description}`.toLowerCase().includes(q))) : filtered).map(toolCard).join('') || `<div class="empty-state" style="grid-column:1/-1"><strong>No matching tools.</strong>Try a broader search or another category.</div>`}</div></div>
    <section class="section"><div class="section-heading"><div><span class="eyebrow">YOUR PERSONAL TOOLBOX</span><h2>Custom calculators <span class="muted">(${customMatches.length})</span></h2><p>Build a reusable tool for the formulas only your work needs.</p></div><button class="button button-secondary button-small" data-route="custom">Open Formula Forge ↗</button></div>${customMatches.length ? `<div class="grid grid-3" id="custom-tool-grid">${customMatches.map(customCalculatorCard).join('')}</div>` : `<div class="empty-state" id="custom-tool-empty"><strong>${state.customCalculators.length ? 'No matching custom formulas.' : 'No custom calculators yet.'}</strong>${state.customCalculators.length ? 'Try another search, or clear the filter.' : 'Open Formula Forge to build one from your own inputs and formula.'}</div>`}</section>`;
}

function fieldControl(field, value, prefix = 'calc') {
  const id = `${prefix}-${field.key}`; const current = value ?? field.value;
  const label = `<label for="${attr(id)}">${esc(field.label)}</label>`;
  let control;
  if (field.type === 'select') {
    const options = (field.options || []).map(([v, labelText]) => `<option value="${attr(v)}" ${selected(current, v)}>${esc(labelText)}</option>`).join('');
    control = `<select id="${attr(id)}" name="${attr(field.key)}" data-field="${attr(field.key)}">${options}</select>`;
  } else if (field.type === 'textarea') {
    control = `<textarea id="${attr(id)}" name="${attr(field.key)}" data-field="${attr(field.key)}" spellcheck="false">${esc(current)}</textarea>`;
  } else {
    control = `<input id="${attr(id)}" name="${attr(field.key)}" data-field="${attr(field.key)}" type="${attr(field.type || 'number')}" value="${attr(current)}" ${field.type === 'number' ? 'step="any"' : ''} ${field.type === 'number' ? 'inputmode="decimal"' : ''}>`;
  }
  return `<div class="field ${field.type === 'textarea' ? 'full' : ''}">${label}${control}${field.help ? `<small>${esc(field.help)}</small>` : ''}</div>`;
}

function getDraft(calculator) {
  if (!calculatorDrafts[calculator.id]) calculatorDrafts[calculator.id] = Object.fromEntries(calculator.fields.map((field) => [field.key, field.value]));
  return calculatorDrafts[calculator.id];
}
function applyAssistantInputs(route, extracted = {}) {
  if (!route?.startsWith('calc/')) return false;
  const calculator = getCalculator(route.slice(5));
  if (!calculator || !extracted || typeof extracted !== 'object') return false;
  const draft = getDraft(calculator);
  const aliases = calculator.id === 'loan' ? { amount: 'principal' } : calculator.id === 'discount' ? { amount: 'price' } : {};
  let applied = 0;
  for (const field of calculator.fields) {
    const key = Object.hasOwn(extracted, field.key) ? field.key : Object.keys(aliases).find((alias) => aliases[alias] === field.key && Object.hasOwn(extracted, alias));
    if (!key) continue;
    const value = extracted[key];
    if (field.type === 'number' && Number.isFinite(Number(value))) {
      draft[field.key] = String(value); applied++;
    } else if (field.type === 'select' && (field.options || []).some(([option]) => String(option) === String(value))) {
      draft[field.key] = String(value); applied++;
    }
  }
  let currencyApplied = false;
  if (typeof extracted.currency === 'string' && ['USD','EGP','EUR','GBP','AED','SAR','CAD','AUD','JPY','INR','NGN','BRL'].includes(extracted.currency)) {
    state.profile.currency = extracted.currency; currencyApplied = true;
  }
  return applied > 0 || currencyApplied;
}
function readCalculatorInputs(form) {
  const values = {};
  $$('[data-field]', form).forEach((input) => { values[input.dataset.field] = input.value; });
  if (values.category && values.from && values.to) {
    const family = values.category;
    const units = {
      Length: [['m','Meter'],['km','Kilometer'],['cm','Centimeter'],['mm','Millimeter'],['mi','Mile'],['ft','Foot'],['in','Inch']],
      Weight: [['kg','Kilogram'],['g','Gram'],['mg','Milligram'],['lb','Pound'],['oz','Ounce'],['tonne','Metric tonne']],
      Temperature: [['°C','Celsius'],['°F','Fahrenheit'],['K','Kelvin']],
      Volume: [['L','Liter'],['mL','Milliliter'],['m3','Cubic meter'],['gal','US gallon'],['cup','US cup'],['tbsp','Tablespoon']],
      Speed: [['m/s','Meters/second'],['km/h','Kilometers/hour'],['mph','Miles/hour'],['knot','Knot']],
      Data: [['B','Byte'],['KB','Kilobyte'],['MB','Megabyte'],['GB','Gigabyte'],['TB','Terabyte'],['KiB','Kibibyte'],['MiB','Mebibyte'],['GiB','Gibibyte']]
    };
    const valid = new Set((units[family] || []).map((item) => item[0]));
    if (!valid.has(values.from) || !valid.has(values.to)) {
      const opts = units[family] || units.Length;
      values.from = opts[0][0]; values.to = opts[1][0];
    }
  }
  return values;
}
function renderResult(result, { saveAction = true, title = 'Calculation result' } = {}) {
  if (!result?.ok) return `<div class="result-panel"><span class="result-overline">CHECK YOUR INPUTS</span><div class="result-headline" style="font-size:19px">${esc(result?.error || 'Enter values to calculate.')}</div><p class="result-note">Your inputs have not been saved. Correct the highlighted assumptions and try again.</p></div>`;
  return `<div class="result-panel"><span class="result-overline">LIVE RESULT · TRANSPARENT MATH</span><div class="result-headline">${esc(result.headline)}</div>${(result.rows || []).map(([label, value]) => `<div class="result-row"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}${result.note ? `<p class="result-note">${esc(result.note)}</p>` : ''}${result.formula ? `<div class="formula">METHOD · ${esc(result.formula)}</div>` : ''}${saveAction ? `<div class="result-actions"><button class="button button-primary" data-action="save-current-calc">Save decision receipt</button><button class="button button-secondary" data-action="copy-current-calc">Copy result</button></div>` : ''}</div>`;
}
function renderCalculator(id) {
  const calculator = getCalculator(id);
  if (!calculator) return renderTools();
  const draft = getDraft(calculator);
  const result = calculate(id, draft, { currency: state.profile.currency });
  const category = CATEGORIES.find((cat) => cat.id === calculator.category)?.name || calculator.category;
  return `${pageHeader(`${category.toUpperCase()} · PRECISION TOOL`, `${esc(calculator.name)}<br><span class="gradient-text">Clear inputs. Clear math.</span>`, calculator.description, `<button class="button button-secondary" data-route="tools">← Back to workbench</button>`)}
    <div class="grid grid-main"><section class="card"><div class="card-title-row"><div><span class="eyebrow">YOUR INPUTS</span><h3>Shape the calculation</h3><p>Results update as you change the inputs.</p></div><span class="badge info">Local calculation</span></div>
      <form id="calculator-form" data-calculator="${attr(id)}"><div class="field-grid">${calculator.fields.map((field) => fieldControl(field, draft[field.key])).join('')}</div><div class="result-actions"><button class="button button-quiet button-small" type="button" data-action="reset-calculator">Reset defaults</button><span class="small-note">Currency is a display preference. No FX conversion is performed.</span></div></form>
    </section><section id="calculator-result">${renderResult(result)}</section></div>`;
}
function customCalculatorCard(calculator) {
  const formulaPreview = calculator.formula.length > 34 ? `${calculator.formula.slice(0, 34)}…` : calculator.formula;
  return `<article class="tool-card"><div class="tool-card-top"><span class="tool-glyph">✧</span><span class="badge">YOUR FORMULA</span></div><button class="button-quiet" data-route="custom/${attr(calculator.id)}" style="margin:0;padding:0;text-align:left;display:block;color:inherit"><h3>${esc(calculator.title)}</h3><p>${esc(calculator.description || 'Custom calculator')}</p></button><div class="tool-card-foot"><span>${esc(formulaPreview)}</span><span>Open ↗</span></div></article>`;
}
function customVariableText(fields) {
  return fields.map((field) => `${field.key} | ${field.label} | ${field.value}`).join('\n');
}
function parseCustomVariableText(value) {
  const lines = String(value || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const fields = lines.map((line, index) => {
    const parts = line.split('|').map((part) => part.trim());
    if (parts.length !== 3) throw new Error(`Line ${index + 1}: use key | label | default value.`);
    return { key: parts[0], label: parts[1], value: parts[2] };
  });
  return validateVariableDefinitions(fields);
}
function previewCustomBuilder() {
  const target = $('#custom-builder-preview'); if (!target) return;
  try {
    const fields = parseCustomVariableText($('#custom-variables').value);
    const values = Object.fromEntries(fields.map((field) => [field.key, field.value]));
    const result = evaluateFormula($('#custom-formula').value, values);
    const label = String($('#custom-output-label').value || 'Result').trim().slice(0, 50) || 'Result';
    const unit = String($('#custom-output-unit').value || '').trim().slice(0, 20);
    target.innerHTML = `<div class="notice good" role="status"><strong>Formula is valid.</strong><br>${esc(label)}: <strong>${esc(result.toLocaleString(undefined, { maximumFractionDigits: 8 }))}${unit ? ` ${esc(unit)}` : ''}</strong> using the sample input values.</div>`;
  } catch (error) {
    target.innerHTML = `<div class="notice warning" role="status"><strong>Preview needs attention.</strong><br>${esc(error.message)}</div>`;
  }
}
function renderCustomLab() {
  const editing = state.customCalculators.find((item) => item.id === customEditingId) || null;
  const title = editing?.title || 'Cost in work hours';
  const description = editing?.description || 'Translate a purchase into the work time it represents.';
  const formula = editing?.formula || 'price / hourlyRate';
  const variables = editing ? customVariableText(editing.fields) : 'price | Purchase price | 250\nhourlyRate | Effective hourly rate | 30';
  const outputLabel = editing?.outputLabel || 'Work time';
  const outputUnit = editing?.outputUnit || 'hours';
  const saved = [...state.customCalculators].sort((a,b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return `${pageHeader('FORMULA FORGE · YOUR OWN TOOLS', 'Make a calculator<br><span class="gradient-text">that speaks your language.</span>', 'Create a reusable calculator from a formula and named inputs. Your formula is parsed safely—WorkCalc never executes arbitrary JavaScript.')}<div class="grid grid-main"><section class="card"><div class="card-title-row"><div><span class="eyebrow">${editing ? 'EDIT YOUR TOOL' : 'BUILD A NEW TOOL'}</span><h3>${editing ? 'Refine your formula' : 'Start with the question'}</h3><p>Give each input a name, a human label and a sensible starting value.</p></div><span class="badge good">No-code builder</span></div><form id="custom-builder"><div class="field-grid"><div class="field"><label for="custom-title">Calculator name</label><input id="custom-title" maxlength="80" required value="${attr(title)}" placeholder="e.g. Freelance day rate"></div><div class="field"><label for="custom-output-label">Result label</label><input id="custom-output-label" maxlength="50" value="${attr(outputLabel)}" placeholder="e.g. Total cost"></div><div class="field full"><label for="custom-description">What does it help calculate?</label><input id="custom-description" maxlength="180" value="${attr(description)}" placeholder="Describe the question this calculator answers"></div><div class="field full"><label for="custom-formula">Formula</label><input id="custom-formula" maxlength="400" spellcheck="false" required value="${attr(formula)}" placeholder="(price - discount) / hourlyRate"><small>Operators: +  −  ×  ÷  %  ^  and parentheses. Use the variable keys below. Example: <code>price / hourlyRate</code>.</small></div><div class="field"><label for="custom-output-unit">Output unit (optional)</label><input id="custom-output-unit" maxlength="20" value="${attr(outputUnit)}" placeholder="hours, USD, days…"></div><div class="field full"><label for="custom-variables">Input definitions</label><textarea id="custom-variables" rows="5" spellcheck="false">${esc(variables)}</textarea><small>One per line: <code>key | Human label | default number</code>. Keys start with a letter and use only letters, numbers and underscores. Up to 12 inputs.</small></div></div><div id="custom-builder-preview" style="margin-top:14px"></div><div class="result-actions"><button class="button button-secondary" type="button" data-action="preview-custom">Preview formula</button><button class="button button-primary" type="submit">${editing ? 'Save changes' : 'Create calculator'} ↗</button>${editing ? '<button class="button button-quiet" type="button" data-action="custom-cancel">Cancel</button>' : ''}</div></form></section><aside class="card"><span class="eyebrow">FORMULA EXAMPLE</span><h3>Purchase in work hours</h3><div class="formula" style="margin:12px 0">price / hourlyRate</div><div class="result-row"><span>Purchase price</span><strong>250</strong></div><div class="result-row"><span>Effective hourly rate</span><strong>30</strong></div><div class="result-row"><span>Result</span><strong>8.33 hours</strong></div><div class="divider"></div><p class="small-note">You can use basic arithmetic, percentages, exponents and nested parentheses. Unknown variables, division by zero, non-finite results and unsafe syntax are rejected.</p><div class="notice">Custom calculators are saved in this browser and included in your local backup or optional encrypted vault. They are not public unless you explicitly share a result receipt.</div></aside></div><section class="section"><div class="section-heading"><div><span class="eyebrow">YOUR PERSONAL TOOLBOX</span><h2>Saved formulas <span class="muted">(${saved.length})</span></h2><p>Build once. Reuse whenever the same question comes back.</p></div><button class="button button-secondary button-small" data-action="custom-new">+ New calculator</button></div>${saved.length ? `<div class="grid grid-3">${saved.map(customCalculatorCard).join('')}</div>` : `<div class="empty-state"><strong>Your toolbox is waiting.</strong>Create your first custom calculator above. It will be saved locally and included in encrypted sync and backups.</div>`}</section>`;
}
function createCustomCalculator(form) {
  try {
    const title = String($('#custom-title', form).value || '').trim().slice(0, 80);
    const description = String($('#custom-description', form).value || '').trim().slice(0, 180);
    const outputLabel = String($('#custom-output-label', form).value || '').trim().slice(0, 50) || 'Result';
    const outputUnit = String($('#custom-output-unit', form).value || '').trim().slice(0, 20);
    const formula = String($('#custom-formula', form).value || '').trim();
    if (!title) throw new Error('Give your calculator a name.');
    const fields = parseCustomVariableText($('#custom-variables', form).value);
    evaluateFormula(formula, Object.fromEntries(fields.map((field) => [field.key, field.value])));
    const id = customEditingId || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`;
    const existing = state.customCalculators.find((item) => item.id === id);
    const calculator = { id, title, description, outputLabel, outputUnit, formula, fields, createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    state.customCalculators = [...state.customCalculators.filter((item) => item.id !== id), calculator].slice(-100);
    customEditingId = null;
    persist();
    toast(existing ? 'Your custom calculator has been updated.' : 'Your custom calculator has been created.');
    go(`custom/${id}`);
  } catch (error) { toast(error.message); previewCustomBuilder(); }
}
function customValuesFromDOM(calculator) {
  const draft = { ...(customCalculatorDrafts[calculator.id] || Object.fromEntries(calculator.fields.map((field) => [field.key, field.value]))) };
  for (const field of calculator.fields) {
    const input = $(`#custom-run-${field.key}`);
    if (input) draft[field.key] = input.value;
  }
  customCalculatorDrafts[calculator.id] = draft;
  return draft;
}
function renderCustomResult(calculator, values) {
  try {
    const result = evaluateFormula(calculator.formula, values);
    const formatted = result.toLocaleString(undefined, { maximumFractionDigits: 8 });
    return `<div class="result-panel"><span class="result-overline">YOUR CUSTOM RESULT</span><div class="result-headline">${esc(formatted)}${calculator.outputUnit ? ` <span style="font-size:14px;color:var(--muted)">${esc(calculator.outputUnit)}</span>` : ''}</div><div class="result-row"><span>${esc(calculator.outputLabel || 'Result')}</span><strong>${esc(formatted)}${calculator.outputUnit ? ` ${esc(calculator.outputUnit)}` : ''}</strong></div>${calculator.fields.map((field) => `<div class="result-row"><span>${esc(field.label)}</span><strong>${esc(values[field.key])}</strong></div>`).join('')}<div class="formula">FORMULA · ${esc(calculator.formula)}</div><div class="result-actions"><button class="button button-primary" data-action="save-custom-result" data-id="${attr(calculator.id)}">Save decision receipt</button><button class="button button-secondary" data-action="copy-custom-result" data-id="${attr(calculator.id)}">Copy result</button></div></div>`;
  } catch (error) { return `<div class="result-panel"><span class="result-overline">CHECK YOUR INPUTS</span><div class="result-headline" style="font-size:19px">${esc(error.message)}</div></div>`; }
}
function renderCustomCalculator(id) {
  const calculator = state.customCalculators.find((item) => item.id === id);
  if (!calculator) return renderCustomLab();
  try { validateVariableDefinitions(calculator.fields); evaluateFormula(calculator.formula, Object.fromEntries(calculator.fields.map((field) => [field.key, field.value]))); }
  catch (error) { return `${pageHeader('FORMULA FORGE · INVALID SAVED TOOL', 'This formula needs attention.', 'This saved calculator could not be validated. Edit it in Formula Forge and correct the formula or input definitions.', '<button class="button button-secondary" data-route="custom">← Formula Forge</button>')}<div class="notice warning">${esc(error.message)}</div>`; }
  const values = customValuesFromDOM(calculator);
  return `${pageHeader('YOUR FORMULA · REUSABLE CUSTOM TOOL', `${esc(calculator.title)}<br><span class="gradient-text">Change inputs. See the result.</span>`, calculator.description || 'A custom calculator from your Formula Forge.', '<button class="button button-secondary" data-route="custom">← Formula Forge</button>')}<div class="grid grid-main"><section class="card"><div class="card-title-row"><div><span class="eyebrow">INPUTS</span><h3>Shape the calculation</h3><p>This formula is saved to your personal toolbox.</p></div><span class="badge">Custom formula</span></div><div class="field-grid">${calculator.fields.map((field) => `<div class="field"><label for="custom-run-${attr(field.key)}">${esc(field.label)}</label><input id="custom-run-${attr(field.key)}" data-custom-field="${attr(field.key)}" type="number" step="any" value="${attr(values[field.key])}"></div>`).join('')}</div><div class="result-actions"><button class="button button-secondary" data-action="custom-edit" data-id="${attr(calculator.id)}">Edit formula</button><button class="button button-danger button-small" data-action="custom-delete" data-id="${attr(calculator.id)}">Delete calculator</button></div></section><section id="custom-result">${renderCustomResult(calculator, values)}</section></div>`;
}
function updateCustomResult() {
  const target = $('#custom-result'); if (!target) return;
  const route = getRoute(); const id = route.startsWith('custom/') ? route.slice(7) : '';
  const calculator = state.customCalculators.find((item) => item.id === id); if (!calculator) return;
  target.innerHTML = renderCustomResult(calculator, customValuesFromDOM(calculator));
}
function saveCustomResult(id, copy = false) {
  const calculator = state.customCalculators.find((item) => item.id === id); if (!calculator) return;
  const values = customValuesFromDOM(calculator);
  try {
    const result = evaluateFormula(calculator.formula, values);
    const formatted = `${result.toLocaleString(undefined, { maximumFractionDigits: 8 })}${calculator.outputUnit ? ` ${calculator.outputUnit}` : ''}`;
    const rows = [[calculator.outputLabel || 'Result', formatted], ['Formula', calculator.formula], ...calculator.fields.map((field) => [field.label, String(values[field.key])])];
    if (copy) copyText(`WorkCalc · ${calculator.title}\n${calculator.outputLabel || 'Result'}: ${formatted}\n${calculator.formula}\n${rows.slice(2).map(([label,value]) => `${label}: ${value}`).join('\n')}`);
    else addReceipt({ type: 'custom-calculation', title: calculator.title, summary: `${calculator.outputLabel || 'Result'}: ${formatted}`, headline: formatted, rows, inputs: values });
  } catch (error) { toast(error.message); }
}

function updateCalculatorResult() {
  const form = $('#calculator-form'); const target = $('#calculator-result'); if (!form || !target) return;
  const id = form.dataset.calculator; const calculator = getCalculator(id); const values = readCalculatorInputs(form);
  calculatorDrafts[id] = values;
  target.innerHTML = renderResult(calculate(id, values, { currency: state.profile.currency }));
  if (id === 'unit-converter' && $('#calc-category', form)) {
    const family = values.category;
    const units = {
      Length: [['m','Meter'],['km','Kilometer'],['cm','Centimeter'],['mm','Millimeter'],['mi','Mile'],['ft','Foot'],['in','Inch']],
      Weight: [['kg','Kilogram'],['g','Gram'],['mg','Milligram'],['lb','Pound'],['oz','Ounce'],['tonne','Metric tonne']],
      Temperature: [['°C','Celsius'],['°F','Fahrenheit'],['K','Kelvin']],
      Volume: [['L','Liter'],['mL','Milliliter'],['m3','Cubic meter'],['gal','US gallon'],['cup','US cup'],['tbsp','Tablespoon']],
      Speed: [['m/s','Meters/second'],['km/h','Kilometers/hour'],['mph','Miles/hour'],['knot','Knot']],
      Data: [['B','Byte'],['KB','Kilobyte'],['MB','Megabyte'],['GB','Gigabyte'],['TB','Terabyte'],['KiB','Kibibyte'],['MiB','Mebibyte'],['GiB','Gibibyte']]
    };
    for (const key of ['from','to']) {
      const select = $(`#calc-${key}`, form); const previous = select.value; const options = units[family] || units.Length;
      select.innerHTML = options.map(([value,label]) => `<option value="${attr(value)}">${esc(label)} (${esc(value)})</option>`).join('');
      select.value = options.some(([value]) => value === previous) ? previous : options[key === 'from' ? 0 : 1][0];
      values[key] = select.value;
    }
    calculatorDrafts[id] = values; target.innerHTML = renderResult(calculate(id, values, { currency: state.profile.currency }));
  }
}

function renderTimePrice() {
  const base = profileMetrics(state.profile); const price = timePriceDraft ?? 250;
  const hasProfile = base.effectiveHourly > 0;
  let estimate = null; try { if (hasProfile) estimate = timePrice(price, state.profile, state.profile.currency); } catch { /* shown in empty state */ }
  return `${pageHeader('SIGNATURE TOOL · THE REAL PRICE', 'What does it cost<br><span class="gradient-text">in your life?</span>', 'A price tag shows money. This shows how many hours of your working life a purchase represents.')}
  <div class="grid grid-main"><section class="card"><span class="eyebrow">THE TIME PRICE TAG</span><h2 style="margin:9px 0 15px">Translate money into time.</h2><div class="field"><label for="timeprice-amount">Purchase price (${esc(state.profile.currency)})</label><input id="timeprice-amount" type="number" min="0" step="any" value="${attr(price)}"></div>
  <div class="divider"></div><div class="grid grid-2">${statCard('Your effective hourly value', hasProfile ? money(base.effectiveHourly) : 'Not set', hasProfile ? 'Salary divided by work + commute time' : 'Add salary and schedule in Your baseline')}${statCard('Annual commute hours', `${base.annualCommuteHours.toFixed(0)}h`, 'Time accounted for in your hourly value')}</div>
  <div class="result-actions"><button class="button button-secondary" data-route="profile">Edit my baseline ↗</button><button class="button button-quiet" data-action="reset-timeprice">Reset purchase</button></div></section>
  <section id="timeprice-result">${hasProfile && estimate ? renderTimePriceResult(estimate) : `<div class="empty-state"><strong>Your baseline unlocks the insight.</strong>Add your pay, weekly schedule and commute in Your baseline. WorkCalc will use the time you actually commit—not just paid hours.</div>`}</section></div>
  <section class="section"><div class="notice"><strong>How to read this.</strong> The time price uses your gross compensation divided by working hours plus commute hours. It does not subtract taxes, childcare, benefits, unpaid care or other personal costs. Treat it as a comparison lens, not a judgment about what you should buy.</div></section>`;
}
function renderTimePriceResult(value) {
  return `<div class="result-panel"><span class="result-overline">YOUR PURCHASE · IN WORKING TIME</span><div class="money-large">${esc(money(value.price))}</div><div class="divider"></div><span class="result-overline">THE TIME EQUIVALENT</span><div class="result-headline" style="color:var(--cyan)">${value.hours.toFixed(2)} hours</div><div class="result-row"><span>Working days at your usual hours</span><strong>${value.workdays.toFixed(2)} days</strong></div><div class="result-row"><span>Workweeks (including commute)</span><strong>${value.workweeks.toFixed(2)} weeks</strong></div><div class="result-row"><span>Effective hourly value</span><strong>${esc(money(value.effectiveRate))}/h</strong></div><p class="result-note">This is a time-equivalent calculation, not a claim that every hour of your life has the same value.</p><div class="result-actions"><button class="button button-primary" data-action="save-timeprice">Save this insight</button><button class="button button-secondary" data-action="copy-timeprice">Copy insight</button></div></div>`;
}
function updateTimePrice() {
  const input = $('#timeprice-amount'); const target = $('#timeprice-result'); if (!input || !target) return;
  timePriceDraft = Math.max(0, num(input.value)); const base = profileMetrics(state.profile);
  if (base.effectiveHourly <= 0) { target.innerHTML = `<div class="empty-state"><strong>Your baseline unlocks the insight.</strong>Add salary and schedule details first.</div>`; return; }
  try { target.innerHTML = renderTimePriceResult(timePrice(timePriceDraft, state.profile, state.profile.currency)); } catch (e) { target.innerHTML = `<div class="notice warning">${esc(e.message)}</div>`; }
}

const DEFAULT_JOB_A = { salary: 5000, period: 'month', hours: 40, commute: 5, monthlyExpenses: 100 };
const DEFAULT_JOB_B = { salary: 5500, period: 'month', hours: 50, commute: 10, monthlyExpenses: 200 };
function readJob(prefix) {
  return {
    salary: $(`#${prefix}-salary`)?.value ?? 0,
    period: $(`#${prefix}-period`)?.value || 'month',
    hours: $(`#${prefix}-hours`)?.value ?? 0,
    commute: $(`#${prefix}-commute`)?.value ?? 0,
    monthlyExpenses: $(`#${prefix}-expenses`)?.value ?? 0
  };
}
function jobInputCard(prefix, title, colorClass, defaults) {
  return `<section class="card"><div class="card-title-row"><div><span class="eyebrow">${colorClass === 'a' ? 'PATH A' : 'PATH B'}</span><h3>${title}</h3><p>Compensation is only one part of the offer.</p></div><span class="badge ${colorClass === 'a' ? 'info' : 'good'}">Offer ${colorClass.toUpperCase()}</span></div><div class="field-grid">
    <div class="field"><label for="${prefix}-salary">Gross salary</label><input id="${prefix}-salary" type="number" step="any" value="${attr(defaults.salary)}"></div>
    <div class="field"><label for="${prefix}-period">Pay period</label><select id="${prefix}-period"><option value="month" ${selected(defaults.period,'month')}>Monthly</option><option value="year" ${selected(defaults.period,'year')}>Yearly</option><option value="week" ${selected(defaults.period,'week')}>Weekly</option></select></div>
    <div class="field"><label for="${prefix}-hours">Work hours / week</label><input id="${prefix}-hours" type="number" step="any" value="${attr(defaults.hours)}"></div>
    <div class="field"><label for="${prefix}-commute">Commute hours / week</label><input id="${prefix}-commute" type="number" step="any" value="${attr(defaults.commute)}"></div>
    <div class="field full"><label for="${prefix}-expenses">Additional work-related expenses / month</label><input id="${prefix}-expenses" type="number" step="any" value="${attr(defaults.monthlyExpenses)}"><small>For example, travel, meals or equipment. Do not include expenses that are the same in both jobs.</small></div>
  </div></section>`;
}
function validateJobInputs(job, label) {
  const salary = Number(job.salary); const hours = Number(job.hours); const commute = Number(job.commute); const expenses = Number(job.monthlyExpenses);
  if (!Number.isFinite(salary) || salary < 0) return `${label}: salary must be a non-negative number.`;
  if (!Number.isFinite(hours) || hours <= 0 || hours > 168) return `${label}: working hours must be between 0 and 168 per week.`;
  if (!Number.isFinite(commute) || commute < 0 || commute > 168 || hours + commute > 168) return `${label}: commute is invalid or total weekly commitment exceeds 168 hours.`;
  if (!Number.isFinite(expenses) || expenses < 0) return `${label}: recurring expenses cannot be negative.`;
  if (!['week','month','year'].includes(job.period)) return `${label}: choose a valid pay period.`;
  return '';
}
function renderJobResults() {
  const inputA = readJob('job-a'); const inputB = readJob('job-b');
  const invalid = validateJobInputs(inputA, 'Offer A') || validateJobInputs(inputB, 'Offer B');
  if (invalid) return `<div class="notice warning" role="status"><strong>Check the comparison inputs.</strong> ${esc(invalid)}</div>`;
  const a = jobMetrics(inputA); const b = jobMetrics(inputB);
  const best = a.effectiveHourly >= b.effectiveHourly ? 'A' : 'B'; const max = Math.max(a.effectiveHourly, b.effectiveHourly, 1);
  const savings = Math.abs(a.netOfEnteredCosts - b.netOfEnteredCosts);
  return `<div class="grid grid-2">
    <div class="result-panel"><span class="result-overline">OFFER A · EFFECTIVE VALUE</span><div class="result-headline">${esc(money(a.effectiveHourly))}<span style="font-size:14px;color:var(--muted)">/committed h</span></div><div class="result-row"><span>Annual gross</span><strong>${esc(money(a.annualSalary))}</strong></div><div class="result-row"><span>Annual entered expenses</span><strong>${esc(money(a.annualExpenses))}</strong></div><div class="result-row"><span>Committed hours / year</span><strong>${a.annualCommitment.toFixed(0)} h</strong></div><div class="metric-line" style="margin-top:14px"><span style="width:${Math.min(100,a.effectiveHourly/max*100)}%"></span></div></div>
    <div class="result-panel"><span class="result-overline">OFFER B · EFFECTIVE VALUE</span><div class="result-headline">${esc(money(b.effectiveHourly))}<span style="font-size:14px;color:var(--muted)">/committed h</span></div><div class="result-row"><span>Annual gross</span><strong>${esc(money(b.annualSalary))}</strong></div><div class="result-row"><span>Annual entered expenses</span><strong>${esc(money(b.annualExpenses))}</strong></div><div class="result-row"><span>Committed hours / year</span><strong>${b.annualCommitment.toFixed(0)} h</strong></div><div class="metric-line" style="margin-top:14px"><span style="width:${Math.min(100,b.effectiveHourly/max*100)}%;background:linear-gradient(90deg,var(--green),var(--cyan))"></span></div></div>
  </div><div class="card" style="margin-top:12px"><div class="card-title-row"><div><span class="eyebrow">THE COMPARISON</span><h3>${best === 'A' ? 'Offer A' : 'Offer B'} has the higher effective hourly value.</h3><p>This is a mathematical comparison of the inputs—not an automatic career recommendation.</p></div><span class="badge ${best === 'A' ? 'info' : 'good'}">Higher value: ${best}</span></div>
  <div class="grid grid-3">${statCard('Effective hourly difference', money(Math.abs(a.effectiveHourly - b.effectiveHourly)), 'After entered recurring expenses and commute time')}${statCard('Annual income difference', money(Math.abs(a.netOfEnteredCosts - b.netOfEnteredCosts)), 'After expenses entered in this comparison')}${statCard('Annual commute difference', `${Math.abs(a.commuteHours - b.commuteHours).toFixed(0)}h`, `${a.commuteHours > b.commuteHours ? 'Offer A' : 'Offer B'} has more commute time`)}</div>
  <div class="notice" style="margin-top:13px">Not included: taxes, benefits, pension, job security, manager quality, flexibility, growth, leave, health costs or personal preference. Add those to your decision outside this simplified comparison.</div></div>`;
}
function renderDecisions() {
  const a = state.scenarioA || { ...DEFAULT_JOB_A, ...(state.profile.salary ? { salary: state.profile.salary, period: state.profile.salaryPeriod } : {}) };
  const b = state.scenarioB || { ...DEFAULT_JOB_B };
  return `${pageHeader('WHAT-IF STUDIO · CHOOSE WITH CONTEXT', 'Two offers.<br><span class="gradient-text">One clearer picture.</span>', 'Compare a job by the money you keep after entered expenses and the hours the job occupies—including the commute.')}
  <div class="grid grid-2">${jobInputCard('job-a','Offer A','a',a)}${jobInputCard('job-b','Offer B','b',b)}</div>
  <div class="section" id="job-results">${renderJobResults()}</div>
  <div class="result-actions"><button class="button button-primary" data-action="save-jobs">Save comparison receipt</button><button class="button button-secondary" data-action="reset-jobs">Reset comparison</button><button class="button button-quiet" data-action="copy-jobs">Copy comparison</button></div>`;
}
function updateJobResults() {
  if (!$('#job-results')) return;
  const a = readJob('job-a'); const b = readJob('job-b'); state.scenarioA = a; state.scenarioB = b;
  $('#job-results').innerHTML = renderJobResults();
}

function signedMoney(value) {
  const amount = Math.abs(value);
  return `${value > 0.004 ? '+' : value < -0.004 ? '−' : ''}${money(amount)}`;
}
function signedHours(value) {
  return `${value > 0.004 ? '+' : value < -0.004 ? '−' : ''}${Math.abs(value).toFixed(1)} h`;
}
function renderConsequencePlot(metrics) {
  const [a, b] = metrics.options;
  const cashScale = Math.max(Math.abs(a.firstYearCash), Math.abs(b.firstYearCash), 1);
  const timeScale = Math.max(Math.abs(a.firstYearHours), Math.abs(b.firstYearHours), 1);
  const point = (option) => ({
    x: clamp(50 + option.firstYearCash / cashScale * 42, 7, 93),
    y: clamp(50 - option.firstYearHours / timeScale * 42, 7, 93)
  });
  const pa = point(a); const pb = point(b);
  const close = Math.hypot(pa.x - pb.x, pa.y - pb.y) < 10;
  const markers = close
    ? `<div class="map-point-cluster" style="left:${(pa.x + pb.x) / 2}%;top:${(pa.y + pb.y) / 2}%" aria-label="Options A and B have similar plotted impacts"><span>A</span><span>B</span></div>`
    : `<div class="map-point map-point-a" style="left:${pa.x}%;top:${pa.y}%" aria-label="Option A plotted impact">A</div><div class="map-point map-point-b" style="left:${pb.x}%;top:${pb.y}%" aria-label="Option B plotted impact">B</div>`;
  return `<div class="consequence-plot" role="img" aria-label="First-year consequence map. Horizontal axis is cash change, vertical axis is time freed. Option A is ${esc(signedMoney(a.firstYearCash))} and ${esc(signedHours(a.firstYearHours))}; option B is ${esc(signedMoney(b.firstYearCash))} and ${esc(signedHours(b.firstYearHours))}.">
    <span class="plot-quadrant plot-q-tl">MORE TIME · LESS CASH</span><span class="plot-quadrant plot-q-tr">MORE TIME · MORE CASH</span><span class="plot-quadrant plot-q-bl">LESS TIME · LESS CASH</span><span class="plot-quadrant plot-q-br">LESS TIME · MORE CASH</span>
    <span class="plot-axis plot-axis-x"></span><span class="plot-axis plot-axis-y"></span><span class="plot-origin"></span>${markers}
    <span class="plot-axis-label plot-axis-label-y">TIME FREED ↑</span><span class="plot-axis-label plot-axis-label-x">CASH RETAINED →</span><span class="plot-zero plot-zero-x">0</span><span class="plot-zero plot-zero-y">0</span>
  </div><div class="map-legend"><span><i class="legend-dot legend-a"></i>A · ${esc(a.label)}</span><span><i class="legend-dot legend-b"></i>B · ${esc(b.label)}</span></div>`;
}
function consequenceRelationship(metrics) {
  const a = metrics.options[0].label; const b = metrics.options[1].label;
  const cash = metrics.cashDelta; const hours = metrics.hoursDelta;
  switch (metrics.relationship) {
    case 'b-both': return `<strong>${esc(b)} leads on both modeled dimensions.</strong> Compared with ${esc(a)}, it shows ${esc(signedMoney(cash))} more first-year cash and ${esc(signedHours(hours))} more time freed.`;
    case 'a-both': return `<strong>${esc(a)} leads on both modeled dimensions.</strong> Compared with ${esc(b)}, it shows ${esc(signedMoney(-cash))} more first-year cash and ${esc(signedHours(-hours))} more time freed.`;
    case 'b-cash': return `<strong>${esc(b)} leads on cash; time is effectively tied.</strong> The modeled first-year cash difference is ${esc(signedMoney(cash))}.`;
    case 'a-cash': return `<strong>${esc(a)} leads on cash; time is effectively tied.</strong> The modeled first-year cash difference is ${esc(signedMoney(-cash))} in its favor.`;
    case 'b-time': return `<strong>${esc(b)} frees more time; cash is effectively tied.</strong> The modeled time difference is ${esc(signedHours(hours))}.`;
    case 'a-time': return `<strong>${esc(a)} frees more time; cash is effectively tied.</strong> The modeled time difference is ${esc(signedHours(-hours))} in its favor.`;
    case 'similar': return '<strong>The modeled footprints are currently identical.</strong> Add or adjust an impact to see how the paths separate.';
    default: {
      const cashLeader = cash > 0 ? b : a; const timeLeader = hours > 0 ? b : a;
      return `<strong>This is a genuine trade-off.</strong> ${esc(cashLeader)} retains more cash, while ${esc(timeLeader)} frees more time. Neither dimension cancels the other automatically.`;
    }
  }
}
function renderConsequenceMapOutput(input = state.decisionMap) {
  const metrics = calculateDecisionMap(input);
  const [a, b] = metrics.options;
  const relationship = consequenceRelationship(metrics);
  const valueLens = metrics.timeValue > 0
    ? `<div class="map-personal-lens"><span class="eyebrow">YOUR PERSONAL EXCHANGE RATE</span><h3>${Math.abs(metrics.preferenceDelta) < 0.005 ? 'Your chosen lens currently balances the two paths.' : `${esc(metrics.preferenceDelta > 0 ? b.label : a.label)} has the higher preference-weighted balance.`}</h3><p>At ${esc(money(metrics.timeValue))} for each hour freed, the first-year difference is <strong>${esc(signedMoney(metrics.preferenceDelta))}</strong>. This is your chosen weighting—not an objective value or an instruction to choose either path.</p><div class="formula">PERSONAL BALANCE = FIRST-YEAR CASH CHANGE + (TIME FREED × YOUR VALUE PER HOUR)</div></div>`
    : `<div class="map-personal-lens is-muted"><span class="eyebrow">KEEPING THE DIMENSIONS SEPARATE</span><h3>Money and time are not being collapsed into one score.</h3><p>Set a personal value for one recovered hour above only when you want to explore a weighted view. Zero means WorkCalc reports cash and time separately.</p></div>`;
  const threshold = metrics.breakEvenTimeValue != null
    ? `<div class="map-threshold"><span class="eyebrow">THE DECISION FLIP-POINT</span><strong>${esc(money(metrics.breakEvenTimeValue))} <small>per hour</small></strong><p>The two paths balance at this personal value for an hour. ${metrics.hoursDelta > 0 ? `Above it, ${esc(b.label)} moves ahead in the weighted view; below it, ${esc(a.label)} does.` : `Above it, ${esc(a.label)} moves ahead in the weighted view; below it, ${esc(b.label)} does.`}</p></div>`
    : '';
  return `<div class="map-output-head"><div><span class="eyebrow">THE CONSEQUENCE FIELD · FIRST 12 MONTHS</span><h2>Where do the paths land?</h2><p>Each point is plotted using cash retained and time freed. Up and right is more of both.</p></div><span class="badge info">LIVE MODEL</span></div>
    <div class="consequence-layout"><section class="consequence-visual">${renderConsequencePlot(metrics)}</section><section class="consequence-readout"><div class="map-verdict">${relationship}</div><div class="map-deltas"><div><span>Option B vs A · cash</span><strong class="${metrics.cashDelta >= 0 ? 'positive' : 'negative'}">${esc(signedMoney(metrics.cashDelta))}</strong><small>across the first year</small></div><div><span>Option B vs A · time</span><strong class="${metrics.hoursDelta >= 0 ? 'positive' : 'negative'}">${esc(signedHours(metrics.hoursDelta))}</strong><small>freed across the first year</small></div></div>${threshold}${valueLens}</section></div>
    <div class="map-option-results">${metrics.options.map((option) => `<article class="map-result-card"><div class="map-result-title"><span class="map-result-letter ${option.id === 'A' ? 'letter-a' : 'letter-b'}">${option.id}</span><strong>${esc(option.label)}</strong></div><div><span>First-year cash change</span><strong>${esc(signedMoney(option.firstYearCash))}</strong></div><div><span>First-year time freed</span><strong>${esc(signedHours(option.firstYearHours))}</strong></div><div><span>One-time cash</span><strong>${esc(signedMoney(option.oneTimeCash))}</strong></div><div><span>Monthly cash change</span><strong>${esc(signedMoney(option.monthlyCash))}/mo</strong></div></article>`).join('')}</div>
    ${metrics.hasImpact ? '' : '<div class="empty-state map-empty"><strong>Your map is waiting for its first signal.</strong>Enter an impact on either path. The map will move as you type.</div>'}
    <p class="map-method-note">Method: first-year cash = one-time change + (monthly change × 12); first-year time = weekly hours freed × 52. Positive hours mean time recovered; negative hours mean extra time committed. This is a scenario model, not a forecast.</p>`;
}
function renderMapOption(key, letter, title, description, values) {
  return `<section class="map-input-card ${letter === 'A' ? 'map-input-a' : 'map-input-b'}"><div class="map-input-heading"><span class="map-result-letter ${letter === 'A' ? 'letter-a' : 'letter-b'}">${letter}</span><div><span class="eyebrow">PATH ${letter}</span><h3>${title}</h3><p>${description}</p></div></div><div class="field-grid"><div class="field full"><label for="map-${key}-label">Name this path</label><input id="map-${key}-label" maxlength="64" data-map-field="${key}.label" value="${attr(values.label)}"></div><div class="field"><label for="map-${key}-once">One-time cash change (${esc(state.profile.currency)})</label><input id="map-${key}-once" type="number" step="any" data-map-field="${key}.oneTimeCash" min="-1000000000" max="1000000000" inputmode="decimal" value="${attr(values.oneTimeCash)}"><small>Positive = money in. Negative = money out.</small></div><div class="field"><label for="map-${key}-monthly">Monthly cash change (${esc(state.profile.currency)})</label><input id="map-${key}-monthly" type="number" step="any" data-map-field="${key}.monthlyCash" min="-100000000" max="100000000" inputmode="decimal" value="${attr(values.monthlyCash)}"><small>Positive = more kept or received each month.</small></div><div class="field full"><label for="map-${key}-hours">Weekly time freed / (extra committed)</label><input id="map-${key}-hours" type="number" step="any" min="-168" max="168" data-map-field="${key}.weeklyHours" value="${attr(values.weeklyHours)}"><small>Positive = hours recovered. Negative = additional hours committed.</small></div></div></section>`;
}
function renderConsequenceMap() {
  state.decisionMap = normalizeDecisionMap(state.decisionMap);
  const model = state.decisionMap;
  const timeMax = Math.max(1000, Math.ceil((model.timeValue + 250) / 250) * 250);
  return `${pageHeader('THE SIGNATURE EXPERIENCE · MONEY × TIME', 'A choice has a shape.<br><span class="gradient-text">Make it visible.</span>', 'Give two possible paths the same measuring stick. WorkCalc maps the first-year cash and time consequences, then shows the point where your personal priorities change the picture.')}
    <section class="map-starter card"><div><span class="eyebrow">START WITH A PATTERN</span><h3>What kind of decision is this?</h3><p>Choose a frame to name the two paths. You can change every label and number.</p></div><div class="map-presets"><button class="map-preset" data-map-preset="job">⇄ A job change</button><button class="map-preset" data-map-preset="purchase">◈ A big purchase</button><button class="map-preset" data-map-preset="project">⌁ A new commitment</button><button class="map-preset" data-map-preset="move">⌖ A move or reset</button></div></section>
    <div class="map-intro-row"><div><span class="eyebrow">01 · DEFINE THE PATHS</span><h2>What changes in each reality?</h2><p>Enter changes compared with the same starting point—not the total salary, total budget or total number of hours.</p></div><span class="badge">Editable assumptions</span></div>
    <form id="consequence-map-form" autocomplete="off"><div class="map-input-grid">${renderMapOption('optionA','A','The familiar path','What happens if you keep the current arrangement?',model.optionA)}${renderMapOption('optionB','B','The alternative','What changes if you take the other path?',model.optionB)}</div>
    <section class="map-time-panel"><div><span class="eyebrow">02 · YOUR PERSONAL EXCHANGE RATE</span><h3>What is one recovered hour worth to you?</h3><p>This is a preference you choose, not your salary or a market rate. Leave it at zero to keep money and time separate.</p></div><div class="map-time-control"><input id="map-time-slider" type="range" min="0" max="${timeMax}" step="5" data-map-field="timeValue" value="${attr(model.timeValue)}" aria-label="Your personal value for one recovered hour"><div class="map-time-value"><label for="map-time-number">${esc(state.profile.currency)} per hour</label><input id="map-time-number" type="number" min="0" max="1000000" step="any" data-map-field="timeValue" value="${attr(model.timeValue)}"></div></div></section>
    </form>
    <section class="consequence-engine" id="consequence-map-results" aria-live="off">${renderConsequenceMapOutput(model)}</section>
    <p id="consequence-map-live" class="visually-hidden" aria-live="polite" aria-atomic="true"></p>
    <div class="result-actions map-actions"><button class="button button-primary" data-action="save-consequence-map">Save this decision receipt</button><button class="button button-secondary" data-action="copy-consequence-map">Copy the map</button><button class="button button-quiet" data-action="reset-consequence-map">Reset model</button><button class="button button-quiet" data-route="profile">Tune my baseline ↗</button></div>
    <section class="section map-trust-grid"><div class="notice"><strong>What this model can see</strong><br>One-time cash, recurring monthly cash and weekly time change. All values are compared over a 12-month window.</div><div class="notice"><strong>What it cannot decide</strong><br>Health, identity, relationships, uncertainty, job quality, risk and meaning. Add those to your own judgment; they are not silently converted into a score.</div></section>`;
}
function updateConsequenceMap(target) {
  if (!target?.dataset?.mapField || !$('#consequence-map-form')) return;
  const path = target.dataset.mapField.split('.');
  if (path.length === 2 && ['optionA', 'optionB'].includes(path[0])) {
    const key = path[1];
    if (key === 'label') state.decisionMap[path[0]][key] = target.value.slice(0, 64);
    else {
      const value = target.value === '' ? 0 : Number(target.value);
      if (Number.isFinite(value)) state.decisionMap[path[0]][key] = value;
    }
  } else if (path.length === 1 && path[0] === 'timeValue') {
    const value = target.value === '' ? 0 : Number(target.value);
    if (Number.isFinite(value)) state.decisionMap.timeValue = clamp(value, 0, 1e6);
    const numeric = $('#map-time-number'); const slider = $('#map-time-slider');
    if (numeric && target !== numeric) numeric.value = String(state.decisionMap.timeValue);
    if (slider && target !== slider) slider.value = String(Math.min(Number(slider.max), state.decisionMap.timeValue));
  }
  state.decisionMap = normalizeDecisionMap(state.decisionMap);
  if (path.length === 2 && ['optionA', 'optionB'].includes(path[0]) && path[1] !== 'label' && target.value !== '') {
    target.value = String(state.decisionMap[path[0]][path[1]]);
  }
  if (path.length === 1 && path[0] === 'timeValue') {
    if (target.value !== '') target.value = String(state.decisionMap.timeValue);
    const slider = $('#map-time-slider');
    if (slider) {
      const expandedMax = Math.min(1e6, Math.ceil((state.decisionMap.timeValue + 250) / 250) * 250);
      slider.max = String(Math.max(Number(slider.max) || 0, expandedMax));
      slider.value = String(state.decisionMap.timeValue);
    }
  }
  persist();
  const output = $('#consequence-map-results');
  if (output) output.innerHTML = renderConsequenceMapOutput(state.decisionMap);
  const live = $('#consequence-map-live');
  if (live) {
    const metrics = calculateDecisionMap(state.decisionMap);
    live.textContent = `Updated. Option B compared with A: ${signedMoney(metrics.cashDelta)} first-year cash and ${signedHours(metrics.hoursDelta)} first-year time freed.`;
  }
}
function applyConsequencePreset(preset) {
  const names = {
    job: ['Stay in the current role', 'Accept the new role'],
    purchase: ['Keep the money', 'Make the purchase'],
    project: ['Protect my capacity', 'Take on the project'],
    move: ['Stay where I am', 'Make the move']
  }[preset];
  if (!names) return;
  const current = normalizeDecisionMap(state.decisionMap);
  state.decisionMap = normalizeDecisionMap({ optionA: { ...current.optionA, label: names[0] }, optionB: { ...current.optionB, label: names[1] }, timeValue: current.timeValue });
  persist(); render();
  $('#map-optionA-label')?.focus();
}
function saveConsequenceMapReceipt() {
  const metrics = calculateDecisionMap(state.decisionMap);
  if (!metrics.hasImpact) { toast('Add at least one money or time impact before saving this decision.'); return; }
  const [a,b] = metrics.options;
  const summary = `B vs A: ${signedMoney(metrics.cashDelta)} first-year cash · ${signedHours(metrics.hoursDelta)} first-year time freed.`;
  const rows = [
    [`${a.label} · first-year cash`, signedMoney(a.firstYearCash)], [`${a.label} · time freed`, signedHours(a.firstYearHours)],
    [`${b.label} · first-year cash`, signedMoney(b.firstYearCash)], [`${b.label} · time freed`, signedHours(b.firstYearHours)],
    ['Option B minus A · cash', signedMoney(metrics.cashDelta)], ['Option B minus A · time', signedHours(metrics.hoursDelta)],
    ['Personal time value', `${money(metrics.timeValue)}/hour`]
  ];
  if (metrics.breakEvenTimeValue != null) rows.push(['Break-even time value', `${money(metrics.breakEvenTimeValue)}/hour`]);
  addReceipt({ type: 'consequence-map', title: `Consequence Map · ${a.label} / ${b.label}`.slice(0,120), summary, headline: metrics.relationship === 'trade-off' ? 'A real trade-off' : 'First-year consequence map', rows, inputs: state.decisionMap });
}
function copyConsequenceMap() {
  const metrics = calculateDecisionMap(state.decisionMap); const [a,b] = metrics.options;
  copyText(`WORKCALC · CONSEQUENCE MAP\n${a.label}: ${signedMoney(a.firstYearCash)} first-year cash; ${signedHours(a.firstYearHours)} first-year time freed.\n${b.label}: ${signedMoney(b.firstYearCash)} first-year cash; ${signedHours(b.firstYearHours)} first-year time freed.\nB minus A: ${signedMoney(metrics.cashDelta)} cash; ${signedHours(metrics.hoursDelta)} time.\nPersonal time value: ${money(metrics.timeValue)}/hour.\nMethod: one-time cash + 12 × monthly cash; 52 × weekly hours freed.`);
}

function timeToMinutes(time) { if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(time ?? ''))) return NaN; const [h,m] = String(time).split(':').map(Number); return h * 60 + m; }
function dayPlanFromDOM() {
  return $$('.day-task').map((row, index) => ({ id: row.dataset.id || `task-${index}`, label: $('[data-task-label]',row).value, start: $('[data-task-start]',row).value, end: $('[data-task-end]',row).value, color: row.dataset.color || '#8a83f6' }));
}
function buildDayTimeline(tasks) {
  const blocks = [];
  for (const task of tasks) {
    const start = timeToMinutes(task.start); let end = timeToMinutes(task.end); if (!Number.isFinite(start) || !Number.isFinite(end)) continue; if (end <= start) end += 1440;
    if (start < 1440) blocks.push({ ...task, start, end: Math.min(end,1440), width: Math.min(end,1440)-start });
    if (end > 1440) blocks.push({ ...task, label: `${task.label} (cont.)`, start: 0, end: end-1440, width: end-1440 });
  }
  return blocks;
}
function dayAnalysis(tasks) {
  const occupancy = new Uint16Array(1440); let occupied = 0; let overlaps = 0;
  for (const task of tasks) {
    const start = timeToMinutes(task.start); let end = timeToMinutes(task.end); if (!Number.isFinite(start) || !Number.isFinite(end)) continue; if (end <= start) end += 1440;
    for (let t = start; t < end; t++) { const minute = t % 1440; if (occupancy[minute] === 0) occupied++; else overlaps++; occupancy[minute]++; }
  }
  return { occupied, free: 1440 - occupied, overlaps, overbooked: overlaps > 0, utilization: occupied / 1440 * 100 };
}
function renderDayTimeline(tasks) {
  const blocks = buildDayTimeline(tasks);
  return `<div class="timeline"><div class="timeline-axis">${['00','03','06','09','12','15','18','21','24'].map((x) => `<span>${x}:00</span>`).join('')}</div><div class="timeline-track">${blocks.map((block) => `<div class="timeline-block" title="${attr(block.label)} · ${attr(block.start)}–${attr(block.end)}" style="left:${block.start/1440*100}%;width:${Math.max(.5,block.width/1440*100)}%;background:${attr(block.color)}">${block.width > 70 ? esc(block.label) : ''}</div>`).join('')}</div></div>`;
}
function renderDayRows(tasks) {
  return tasks.map((task) => `<div class="task-row day-task" data-id="${attr(task.id)}" data-color="${attr(task.color)}"><input data-task-label aria-label="Activity" value="${attr(task.label)}"><input class="time-cell" data-task-start aria-label="Start time" type="time" value="${attr(task.start)}"><input class="time-cell" data-task-end aria-label="End time" type="time" value="${attr(task.end)}"><button class="task-remove" data-action="remove-day-task" data-id="${attr(task.id)}" aria-label="Remove activity">×</button></div>`).join('');
}
function renderDayOverview(tasks) {
  const metrics = dayAnalysis(tasks);
  return `${renderDayTimeline(tasks)}<div class="grid grid-3">${statCard('Allocated',`${(metrics.occupied/60).toFixed(1)}h`,'Time assigned to activities')}${statCard('Unallocated',`${(metrics.free/60).toFixed(1)}h`,'Time not assigned to an activity')}${statCard('Day coverage',`${metrics.utilization.toFixed(0)}%`,'Based on occupied minutes')}</div>${metrics.overbooked ? `<div class="notice warning" style="margin-top:12px">Your activities overlap by ${metrics.overlaps} minutes. Overlapping time is counted once when calculating coverage.</div>` : ''}`;
}
function updateDayOverview() {
  const target = $('#day-overview'); if (!target) return;
  target.innerHTML = renderDayOverview(dayPlanFromDOM());
}
function renderWorkday() {
  const tasks = state.dayPlan || []; const metrics = dayAnalysis(tasks);
  return `${pageHeader('TIME ARCHITECT · YOUR 24 HOURS', 'Make room for<br><span class="gradient-text">what matters.</span>', 'A day has 1,440 minutes. Map where they go, find overlaps and see how much time is truly unallocated.')}
  <div class="grid grid-main"><section class="card"><div class="card-title-row"><div><span class="eyebrow">THE DAILY MAP</span><h3>Your day, at a glance</h3><p>Change a label or time to reshape the timeline.</p></div><span class="badge info">24 hours</span></div>
  <div id="day-overview">${renderDayOverview(tasks)}</div>
  </section><section class="card"><span class="eyebrow">DESIGN THE DAY</span><h3 style="margin:8px 0 5px">Your activity blocks</h3><p class="small-note">Overnight blocks are supported. If a block starts and ends at the same time, it is treated as 24 hours.</p>
  <div class="task-list" id="day-task-list" style="margin-top:13px">${renderDayRows(tasks)}</div><div class="result-actions"><button class="button button-secondary button-small" data-action="add-day-task">+ Add activity</button><button class="button button-primary button-small" data-action="save-day-plan">Save day template</button></div></section></div>
  <section class="section"><div class="notice">A timeline is a planning lens, not a productivity score. Rest, care, interruptions and unplanned life are real parts of a day—WorkCalc doesn't label them as waste.</div></section>`;
}

function getMeetingInputs() {
  return { attendees: $('#meeting-attendees')?.value ?? 8, hourly: $('#meeting-rate')?.value ?? 45, minutes: $('#meeting-minutes')?.value ?? 60, extra: $('#meeting-extra')?.value ?? 0, frequency: $('#meeting-frequency')?.value ?? 52 };
}
function meetingText() {
  const input = getMeetingInputs(); const m = meetingMetrics({ ...input, elapsedSeconds: meeting.elapsed + (meeting.running && meeting.startedAt ? (Date.now() - meeting.startedAt)/1000 : 0) });
  return `WorkCalc Meeting Cost\n${money(m.cost)} observed cost over ${m.elapsedMinutes.toFixed(2)} elapsed minutes\n${money(m.plannedCost)} planned cost per meeting\n${m.personHours.toFixed(2)} observed person-hours\n${money(m.annualCost)} projected annual cost\n${input.attendees} attendees · ${input.minutes} planned minutes · ${input.frequency} occurrences/year`;
}
function renderMeeting() {
  return `${pageHeader('LIVE COST METER · MAKE THE INVISIBLE VISIBLE', 'A meeting is not<br><span class="gradient-text">just a calendar block.</span>', 'Watch the cost accumulate as people spend time together. Use realistic compensation inputs and compare meeting formats.')}
  <div class="grid grid-main"><section class="card"><div class="card-title-row"><div><span class="eyebrow">MEETING PARAMETERS</span><h3>Who is in the room?</h3><p>Use a blended hourly compensation estimate or enter a fully loaded rate.</p></div><span class="badge">Scenario model</span></div>
  <div class="field-grid"><div class="field"><label for="meeting-attendees">Attendees</label><input id="meeting-attendees" type="number" min="1" value="8"></div><div class="field"><label for="meeting-rate">Average hourly compensation</label><input id="meeting-rate" type="number" min="0" step="any" value="45"></div><div class="field"><label for="meeting-minutes">Planned duration (minutes)</label><input id="meeting-minutes" type="number" min="1" value="60"></div><div class="field"><label for="meeting-extra">Other direct costs</label><input id="meeting-extra" type="number" min="0" step="any" value="0"></div><div class="field full"><label for="meeting-frequency">How often per year?</label><select id="meeting-frequency"><option value="1">One time</option><option value="12">Monthly</option><option value="52" selected>Weekly</option><option value="260">Daily · 5 days/week</option></select></div></div>
  <p class="small-note" style="margin-top:14px">Salary-only estimates exclude benefits, overhead and opportunity cost unless reflected in the hourly rate you enter.</p></section>
  <section class="result-panel"><div class="card-title-row"><div><span class="eyebrow">ACCUMULATING COST</span><p style="margin-top:5px;color:var(--muted);font-size:10px">Illustrative running total</p></div><span id="meeting-live-status" class="badge">READY</span></div>
  <div id="meeting-counter" class="meeting-number">${esc(money(8*45))}</div><div class="result-row"><span>Person-hours</span><strong id="meeting-person-hours">8.00 h</strong></div><div class="result-row"><span>Annual projection</span><strong id="meeting-annual">${esc(money(8*45*52))}</strong></div><div class="result-row"><span>Cost / minute</span><strong id="meeting-per-minute">${esc(money(6))}</strong></div><p class="small-note" id="meeting-validation" role="status" aria-live="polite"></p><div class="result-actions"><button class="button button-primary" id="meeting-start" data-action="meeting-start">▶ Start meter</button><button class="button button-secondary" data-action="meeting-pause">Pause</button><button class="button button-quiet" data-action="meeting-reset">Reset</button><button class="button button-secondary" data-action="save-meeting">Save receipt</button><button class="button button-quiet" data-action="copy-meeting">Copy</button></div><p class="small-note" style="margin-top:11px">The timer changes the live cost based on elapsed time. It does not connect to participants, calendars or payroll systems.</p></section></div>
  <section class="section"><div class="notice">A meeting's cost is not proof that the meeting was wasteful. Compare it with the value of the outcome, the cost of delaying a decision and the alternatives available.</div></section>`;
}
function meetingInputError(input) {
  const attendees = Number(input.attendees); const hourly = Number(input.hourly); const minutes = Number(input.minutes); const extra = Number(input.extra);
  const frequency = Number(input.frequency);
  if (!Number.isInteger(attendees) || attendees < 1 || attendees > 500) return 'Attendees must be a whole number from 1 to 500.';
  if (!Number.isFinite(hourly) || hourly < 0 || hourly > 1_000_000) return 'Hourly compensation must be between 0 and 1,000,000.';
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return 'Meeting duration must be between 1 and 1,440 minutes.';
  if (!Number.isFinite(extra) || extra < 0) return 'Additional direct costs cannot be negative.';
  if (![1,12,52,260].includes(frequency)) return 'Choose a valid annual meeting frequency.';
  return '';
}
function updateMeetingMeter() {
  const counter = $('#meeting-counter'); if (!counter) return;
  const input = getMeetingInputs(); const error = meetingInputError(input);
  if (error) {
    if (meeting.running && meeting.startedAt) {
      meeting.elapsed += (Date.now() - meeting.startedAt) / 1000;
      meeting.running = false; meeting.startedAt = null; stopMeetingTimer();
    }
    counter.textContent = '—';
    $('#meeting-person-hours').textContent = '—';
    $('#meeting-annual').textContent = '—';
    $('#meeting-per-minute').textContent = '—';
    $('#meeting-planned').textContent = '—';
    $('#meeting-live-status').textContent = 'CHECK INPUTS';
    $('#meeting-validation').textContent = error;
    return;
  }
  $('#meeting-validation').textContent = '';
  const elapsed = meeting.elapsed + (meeting.running && meeting.startedAt ? (Date.now() - meeting.startedAt)/1000 : 0);
  const metrics = meetingMetrics({ ...input, elapsedSeconds: elapsed });
  counter.textContent = money(metrics.cost);
  $('#meeting-person-hours').textContent = `${metrics.personHours.toFixed(2)} h`;
  $('#meeting-planned').textContent = money(metrics.plannedCost);
  $('#meeting-annual').textContent = money(metrics.annualCost);
  $('#meeting-per-minute').textContent = money(metrics.costPerMinute);
  const status = $('#meeting-live-status'); if (status) status.innerHTML = meeting.running ? '<span class="live-dot"></span> LIVE' : meeting.elapsed > 0 ? 'PAUSED' : 'READY';
  const startButton = $('#meeting-start'); if (startButton) startButton.textContent = meeting.running ? '● Meter running' : meeting.elapsed > 0 ? '▶ Resume meter' : '▶ Start meter';
}
function stopMeetingTimer() { if (meeting.interval) clearInterval(meeting.interval); meeting.interval = null; }
function startMeetingTimer() { if (meeting.running) return; if (meetingInputError(getMeetingInputs())) { updateMeetingMeter(); toast(meetingInputError(getMeetingInputs())); return; } meeting.running = true; meeting.startedAt = Date.now(); meeting.interval = setInterval(updateMeetingMeter, 200); updateMeetingMeter(); }
function pauseMeetingTimer() { if (!meeting.running) return; meeting.elapsed += (Date.now() - meeting.startedAt) / 1000; meeting.running = false; meeting.startedAt = null; stopMeetingTimer(); updateMeetingMeter(); }
function resetMeetingTimer() { pauseMeetingTimer(); meeting.elapsed = 0; updateMeetingMeter(); }

function renderDeadlineLab() {
  const due = addDaysISO(7);
  return `${pageHeader('DEADLINE ARCHITECT · RESCUE THE PLAN', 'Make the deadline<br><span class="gradient-text">a working plan.</span>', 'Start with a workload and a real due date. WorkCalc translates the gap into the minimum daily effort and shows whether your capacity covers it.')}
  <div class="grid grid-main"><section class="card"><span class="eyebrow">THE WORKLOAD</span><h3 style="margin:8px 0 15px">What needs to get done?</h3><div class="field-grid"><div class="field full"><label for="deadline-hours">Remaining workload (hours)</label><input id="deadline-hours" type="number" min="0.1" step="any" value="32"></div><div class="field"><label for="deadline-date">Due date and time</label><input id="deadline-date" type="datetime-local" value="${attr(`${due}T17:00`)}"></div><div class="field"><label for="deadline-daily">Available hours per workday</label><input id="deadline-daily" type="number" min="0.1" max="24" step="any" value="4"></div><div class="field"><label for="deadline-days">Workdays per week</label><input id="deadline-days" type="number" min="1" max="7" value="5"></div></div><div class="result-actions"><button class="button button-secondary" data-action="deadline-today">Due tomorrow</button><button class="button button-secondary" data-action="deadline-week">Due in 7 days</button><button class="button button-secondary" data-action="deadline-month">Due in 30 days</button></div></section>
  <section id="deadline-result" class="result-panel"><span class="result-overline">REQUIRED PACE</span><div class="result-headline">8.0 hours / workday</div><p class="result-note">This is a planning example. Adjust the workload, due date and available hours to calculate your plan.</p></section></div>
  <section class="section"><div class="notice">The plan assumes the available hours can actually be protected for this work. It does not infer task complexity, dependencies, quality requirements or interruptions. Add contingency for uncertainty.</div></section>`;
}
function updateDeadlineResult() {
  const target = $('#deadline-result'); if (!target) return;
  try {
    const plan = deadlinePlan({ tasks: $('#deadline-hours').value, deadline: $('#deadline-date').value, hoursPerDay: $('#deadline-daily').value, daysPerWeek: $('#deadline-days').value });
    const gap = plan.feasible ? `${plan.bufferHours.toFixed(1)} h of spare capacity` : `${Math.abs(plan.bufferHours).toFixed(1)} h capacity shortfall`;
    target.innerHTML = `<span class="result-overline">REQUIRED PACE · ${plan.feasible ? 'WITHIN CAPACITY' : 'CAPACITY GAP'}</span><div class="result-headline" style="color:${plan.feasible ? 'var(--green)' : 'var(--amber)'}">${plan.requiredPerDay.toFixed(2)} h / workday</div><div class="result-row"><span>Calendar days left</span><strong>${plan.calendarDays}</strong></div><div class="result-row"><span>Estimated workdays</span><strong>${plan.workdays}</strong></div><div class="result-row"><span>Available capacity</span><strong>${plan.capacity.toFixed(1)} h</strong></div><div class="result-row"><span>Capacity remaining</span><strong>${gap}</strong></div><div class="metric-line" style="margin-top:13px"><span style="width:${clamp(plan.utilization,0,100)}%;background:${plan.feasible ? 'linear-gradient(90deg,var(--green),var(--cyan))' : 'linear-gradient(90deg,var(--amber),var(--red))'}"></span></div><p class="result-note">${plan.feasible ? 'Your stated capacity covers the estimated workload. Keep a buffer for interruptions and rework.' : 'The plan does not fit the available capacity. Reduce scope, add protected hours, share work or renegotiate the due date.'}</p><div class="result-actions"><button class="button button-primary" data-action="save-deadline">Save rescue plan</button><button class="button button-secondary" data-action="copy-deadline">Copy plan</button></div>`;
  } catch (error) { target.innerHTML = `<span class="result-overline">CHECK YOUR INPUTS</span><div class="result-headline" style="font-size:19px">${esc(error.message)}</div>`; }
}

function renderRealityChain() {
  const profile = profileMetrics(state.profile); const result = realityChain(state.profile, { purchase: 800, meetingMinutes: 45, weeklyMeetings: 3, attendees: 5 });
  const configured = state.profile.salary > 0 && profile.effectiveHourly > 0;
  return `${pageHeader('REALITY CHAIN · CONNECT THE DOTS', 'Your life is connected.<br><span class="gradient-text">Your numbers should be too.</span>', 'Bring recurring meetings, commute time and a purchase into one annual picture. Change the inputs and watch the consequences move together.')}
  <div class="grid grid-main"><section class="card"><span class="eyebrow">YOUR REPEATING PATTERNS</span><h3 style="margin:8px 0 15px">Build a small reality model.</h3><div class="field-grid"><div class="field"><label for="chain-purchase">One-time purchase (${esc(state.profile.currency)})</label><input id="chain-purchase" type="number" value="800" min="0"></div><div class="field"><label for="chain-meeting">Meeting minutes</label><input id="chain-meeting" type="number" value="45" min="0"></div><div class="field"><label for="chain-weekly">Meetings per week</label><input id="chain-weekly" type="number" value="3" min="0"></div><div class="field"><label for="chain-attendees">Average attendees</label><input id="chain-attendees" type="number" value="5" min="0"></div></div><div class="notice" style="margin-top:15px">Your salary and time baseline come from <button class="button button-quiet button-small" data-route="profile">Your baseline ↗</button>. This model uses gross hourly earnings and does not account for tax or benefits.</div></section>
  <section id="chain-results">${renderChainResults(result, configured)}</section></div>
  <section class="section"><div class="section-heading"><div><span class="eyebrow">THE CONNECTED VIEW</span><h2>One input can change several outcomes.</h2><p>This is the foundation for reusable calculation chains and scenario workspaces.</p></div></div><div class="grid grid-3">${featureCard({id:'timeprice',title:'Time Price Tag',kicker:'PURCHASE → TIME',icon:'◷',description:'Translate the purchase into work time.'})}${featureCard({id:'meeting',title:'Meeting Cost Meter',kicker:'MEETING → YEAR',icon:'◎',description:'See a repeated meeting as annual cost and capacity.'})}${featureCard({id:'workday',title:'24-Hour Reality',kicker:'SCHEDULE → SPACE',icon:'⌁',description:'Make recurring time commitments visible.'})}</div></section>`;
}
function renderChainResults(value, configured) {
  return `<div class="result-panel"><span class="result-overline">ANNUALIZED IMPACT</span><div class="result-headline">${configured ? esc(money(value.meetingCostYear)) : 'Set your baseline'}</div><div class="result-row"><span>Repeated meeting person-hours / year</span><strong>${value.meetingHoursYear.toFixed(1)} h</strong></div><div class="result-row"><span>Annual commute time</span><strong>${value.annualCommuteHours.toFixed(1)} h</strong></div><div class="result-row"><span>Purchase time equivalent</span><strong>${configured ? `${value.purchaseHours.toFixed(2)} h` : '—'}</strong></div><div class="result-row"><span>Annual committed work + commute</span><strong>${value.committedHoursPerYear.toFixed(0)} h</strong></div><p class="result-note">The meeting cost is a salary-based estimate. Person-hours are not the same as cash cost. They are shown separately so the trade-off is visible.</p><div class="result-actions"><button class="button button-primary" data-action="save-chain">Save this reality chain</button><button class="button button-secondary" data-action="copy-chain">Copy summary</button></div></div>`;
}
function updateChain() {
  const target = $('#chain-results'); if (!target) return;
  const value = realityChain(state.profile, { purchase: $('#chain-purchase').value, meetingMinutes: $('#chain-meeting').value, weeklyMeetings: $('#chain-weekly').value, attendees: $('#chain-attendees').value });
  target.innerHTML = renderChainResults(value, profileMetrics(state.profile).effectiveHourly > 0);
}

function renderProfile() {
  const p = profileMetrics(state.profile); const cloud = state.cloud;
  const syncCard = apiConfig.features.encryptedCloudVault
    ? `<div class="card"><div class="card-title-row"><div><span class="eyebrow">OPTIONAL · ENCRYPTED CLOUD VAULT</span><h3>Take your workspace with you.</h3><p>Your browser encrypts the entire workspace before upload. The server stores ciphertext and cannot read your profile or receipts.</p></div><span class="badge ${cloud?.vaultId ? 'good' : 'info'}">${cloud?.vaultId ? 'Vault connected' : 'Not connected'}</span></div>
      ${cloud?.vaultId ? `<div class="cloud-key">Vault · ${esc(cloud.vaultId)}<br>Last known revision · ${esc(cloud.revision)}<br>Last sync · ${esc(cloud.updatedAt ? timeLabel(cloud.updatedAt) : 'Not synced yet')}</div><div class="result-actions"><button class="button button-primary" data-action="vault-push">↑ Push this device</button><button class="button button-secondary" data-action="vault-pull">↓ Pull cloud copy</button><button class="button button-secondary" data-action="vault-recovery-export">Export recovery key</button><button class="button button-danger button-small" data-action="vault-delete">Delete cloud vault</button></div>` : `<div class="notice">Create a private vault to sync this workspace across devices. You will receive a recovery key. Keep it somewhere safe: without it, the encrypted cloud copy cannot be decrypted.</div><div class="result-actions"><button class="button button-primary" data-action="vault-create">Create encrypted vault</button><button class="button button-secondary" data-action="vault-recovery-import">Restore with recovery key</button></div>`}
      <p class="small-note" style="margin-top:12px">Encryption happens in this browser using AES-256-GCM. The recovery secret is stored locally on this device. Anyone who obtains both the secret and vault ID can unlock the vault. Sync is optional and requires a configured Cloudflare D1 database.</p></div>`
    : `<div class="card"><div class="card-title-row"><div><span class="eyebrow">OPTIONAL · ENCRYPTED CLOUD VAULT</span><h3>Cloud sync is ready for setup.</h3><p>The app is working locally. Add a Cloudflare D1 database and binding to activate private sync and expiring public receipt links.</p></div><span class="badge">Not configured</span></div><div class="notice">No data leaves this browser in the current configuration. Follow the Cloudflare deployment guide to activate the encrypted vault. You can use export/import backup in the meantime.</div></div>`;
  return `${pageHeader('YOUR BASELINE · THE CONTEXT BEHIND THE CALCULATIONS', 'Give WorkCalc<br><span class="gradient-text">your real-world baseline.</span>', 'Enter a few durable details once. Your salary, time and commute become shared context across the Time Price Tag, Reality Chain and decision tools.')}
  <div class="profile-grid"><section class="card"><div class="card-title-row"><div><span class="eyebrow">PERSONAL BASELINE</span><h3>Work & compensation</h3><p>These values are optional and stay local unless you enable encrypted sync.</p></div><span class="badge good">Private by default</span></div>
    <form id="profile-form"><div class="field-grid">
      <div class="field full"><label for="profile-name">Display name (optional)</label><input id="profile-name" name="displayName" value="${attr(state.profile.displayName)}" autocomplete="name"></div>
      <div class="field"><label for="profile-salary">Gross salary</label><input id="profile-salary" name="salary" type="number" min="0" step="any" value="${attr(state.profile.salary)}"></div>
      <div class="field"><label for="profile-period">Salary period</label><select id="profile-period" name="salaryPeriod"><option value="month" ${selected(state.profile.salaryPeriod,'month')}>Monthly</option><option value="year" ${selected(state.profile.salaryPeriod,'year')}>Yearly</option><option value="week" ${selected(state.profile.salaryPeriod,'week')}>Weekly</option></select></div>
      <div class="field"><label for="profile-currency">Display currency</label><select id="profile-currency" name="currency">${currentCurrencyOptions()}</select><small>Formatting only. Does not convert between currencies.</small></div>
      <div class="field"><label for="profile-days">Working days / week</label><input id="profile-days" name="workingDays" type="number" min="1" max="7" value="${attr(state.profile.workingDays)}"></div>
      <div class="field"><label for="profile-hours">Hours per workday</label><input id="profile-hours" name="hoursPerDay" type="number" min="1" max="24" step="any" value="${attr(state.profile.hoursPerDay)}"></div>
      <div class="field"><label for="profile-commute">Commute hours / week</label><input id="profile-commute" name="commuteHoursPerWeek" type="number" min="0" max="168" step="any" value="${attr(state.profile.commuteHoursPerWeek)}"></div>
    </div><div class="result-actions"><button class="button button-primary" type="submit">Save my baseline</button><button class="button button-quiet" type="button" data-action="reset-profile">Reset profile</button></div></form>
  </section><section class="card"><span class="eyebrow">YOUR WORK VALUE</span><h3 style="margin:8px 0 14px">The baseline in numbers.</h3><div class="money-large">${state.profile.salary > 0 ? esc(money(p.effectiveHourly)) : '—'}</div><p class="small-note">Estimated gross compensation per committed hour, including commute time.</p><div class="divider"></div><div class="result-row"><span>Annualized compensation</span><strong>${state.profile.salary > 0 ? esc(money(p.annualIncome)) : '—'}</strong></div><div class="result-row"><span>Work hours / week</span><strong>${p.workHoursPerWeek.toFixed(1)} h</strong></div><div class="result-row"><span>Commute hours / week</span><strong>${p.commuteHoursPerWeek.toFixed(1)} h</strong></div><div class="result-row"><span>Committed hours / year</span><strong>${p.committedHoursPerYear.toFixed(0)} h</strong></div><p class="result-note">This is a gross estimate. It does not account for income tax, benefits, unpaid care, or personal expenses.</p></section></div>
  <section class="section profile-grid"><div>${syncCard}</div><div class="card"><span class="eyebrow">OWN YOUR DATA</span><h3 style="margin:8px 0 7px">Backups & portability</h3><p class="small-note">Export an ordinary readable backup for your records, or import one on another device. Backup files are not encrypted—store them somewhere private.</p><div class="result-actions"><button class="button button-primary" data-action="backup-export">↓ Export backup</button><button class="button button-secondary" data-action="backup-import">↑ Import backup</button><input class="visually-hidden" id="backup-file" type="file" accept="application/json"><input class="visually-hidden" id="recovery-file" type="file" accept="application/json"></div><div class="divider"></div><button class="button button-danger button-small" data-action="clear-data">Clear all local WorkCalc data</button><p class="small-note" style="margin-top:10px">Clearing local data does not delete an existing cloud vault. Delete the cloud vault separately if you no longer need it.</p></div></section>
  <section class="section"><div class="notice"><strong>Privacy note.</strong> WorkCalc does not create an account or send your calculations to a server by default. Optional AI interpretation sends only the question you submit to your configured Cloudflare Workers AI binding. Optional public receipt links are visible to anyone with the link until they expire.</div></section>`;
}

function receiptCard(receipt) {
  return `<article class="receipt"><div class="receipt-head"><div><h3>${esc(receipt.title)}</h3><p>${esc(receipt.summary)}</p></div><span class="receipt-date">${esc(new Date(receipt.createdAt).toLocaleDateString())}</span></div><div class="receipt-value">${esc(receipt.headline || '')}</div><div class="receipt-actions"><button class="button button-secondary button-small" data-action="receipt-copy" data-id="${attr(receipt.id)}">Copy</button><button class="button button-secondary button-small" data-action="receipt-share" data-id="${attr(receipt.id)}">Share</button><button class="button button-quiet button-small" data-action="receipt-delete" data-id="${attr(receipt.id)}">Delete</button></div></article>`;
}
function renderReceipts() {
  const receipts = [...state.receipts].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  return `${pageHeader('YOUR DECISION TRAIL · KEEP THE THINKING', 'A good decision has<br><span class="gradient-text">a receipt.</span>', 'Save the numbers behind important choices, revisit assumptions and share a read-only summary when you choose.')}
  <div class="section-heading"><div><h2>${receipts.length} saved receipts</h2><p>Stored locally on this device. Export a backup from Your baseline.</p></div><button class="button button-secondary button-small" data-action="receipts-csv">Export CSV ↗</button></div>
  ${receipts.length ? `<div class="grid grid-2">${receipts.map(receiptCard).join('')}</div>` : `<div class="empty-state"><strong>Your decision trail is empty.</strong>Run any calculator or simulator, then save the result as a receipt.</div>`}`;
}

function renderAbout() {
  return `${pageHeader('THE PRODUCT PRINCIPLES', 'Numbers inform.<br><span class="gradient-text">People decide.</span>', 'WorkCalc is designed to make calculation outputs transparent, connected and useful in real life.')}
  <div class="grid grid-2"><div class="card"><span class="eyebrow">01 · TRANSPARENCY</span><h3 style="margin-top:9px">Show the method.</h3><p class="page-description">Results are produced by deterministic formulas. Inputs, assumptions and limitations are visible so people can verify the math.</p></div><div class="card"><span class="eyebrow">02 · OWNERSHIP</span><h3 style="margin-top:9px">Your data belongs to you.</h3><p class="page-description">Calculations remain in local browser storage by default. Encrypted cloud sync and public receipt links are deliberate opt-ins.</p></div><div class="card"><span class="eyebrow">03 · CONNECTION</span><h3 style="margin-top:9px">Money and time belong together.</h3><p class="page-description">A salary, a commute, a purchase and a meeting can be viewed in both financial and time terms.</p></div><div class="card"><span class="eyebrow">04 · HUMILITY</span><h3 style="margin-top:9px">No fake certainty.</h3><p class="page-description">WorkCalc does not invent currency rates, tax rules, payroll policies or professional recommendations. Important results should be checked against the relevant source.</p></div></div>
  <section class="section"><div class="hero-panel"><div class="hero-content"><span class="eyebrow">WORKCALC 3.2</span><h1>Calculate.<br><span class="gradient-text">Simulate. Decide.</span></h1><p>A connected reality engine with focused tools underneath. Private by default, offline-capable and ready for a Cloudflare deployment.</p><div class="result-actions"><button class="button button-primary" data-route="tools">Open the workbench ↗</button><button class="button button-secondary" data-route="profile">Set your baseline</button></div></div></div></section>`;
}

function addReceipt({ type, title, summary, headline, rows, inputs, calculatorId = null }) {
  const receipt = { id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`, type, title, summary, headline, rows: rows || [], inputs: inputs || {}, calculatorId, createdAt: new Date().toISOString() };
  state.receipts = [receipt, ...state.receipts].slice(0, 500); persist(); toast('Decision receipt saved to this device.'); return receipt;
}
function calculatorReceipt() {
  const form = $('#calculator-form'); if (!form) return null;
  const id = form.dataset.calculator; const calculator = getCalculator(id); const inputs = readCalculatorInputs(form); const result = calculate(id, inputs, { currency: state.profile.currency });
  if (!result.ok) { toast(result.error); return null; }
  return addReceipt({ type: 'calculator', title: calculator.name, summary: result.headline, headline: result.headline, rows: result.rows, inputs, calculatorId: id });
}
function timePriceReceipt() {
  const amount = $('#timeprice-amount')?.value ?? timePriceDraft ?? 250;
  try { const result = timePrice(amount, state.profile, state.profile.currency); return addReceipt({ type: 'time-price', title: 'Time Price Tag', summary: `${money(amount)} equals ${result.hours.toFixed(2)} working hours`, headline: `${result.hours.toFixed(2)} hours`, rows: [['Purchase price',money(amount)],['Work hours',`${result.hours.toFixed(2)} h`],['Working days',`${result.workdays.toFixed(2)} days`],['Effective hourly value',`${money(result.effectiveRate)}/h`]], inputs: { amount } }); }
  catch (error) { toast(error.message); return null; }
}
function copyText(text) {
  if (navigator.clipboard?.writeText) { navigator.clipboard.writeText(text).then(() => toast('Copied to clipboard.')).catch(() => fallbackCopy(text)); }
  else fallbackCopy(text);
}
function fallbackCopy(text) {
  const area = document.createElement('textarea'); area.value = text; area.setAttribute('readonly',''); area.style.position = 'fixed'; area.style.opacity = '0'; document.body.append(area); area.select();
  try { document.execCommand('copy'); toast('Copied to clipboard.'); } catch { toast('Clipboard access is unavailable in this browser.'); }
  area.remove();
}
function receiptText(receipt) {
  return [`WORKCALC · ${receipt.title}`, receipt.summary, receipt.headline, '', ...(receipt.rows || []).map(([key,value]) => `${key}: ${value}`), '', `Created: ${timeLabel(receipt.createdAt)}`, 'Results are estimates based on the inputs and assumptions shown.'].join('\n');
}
async function shareReceipt(receipt) {
  const data = { title: receipt.title, summary: receipt.summary, headline: receipt.headline, rows: receipt.rows, type: receipt.type };
  if (apiConfig.features.publicReceiptLinks) {
    try { const shared = await createPublicShare(data); copyText(shared.url); toast(`Read-only link created. It expires ${timeLabel(shared.expiresAt)}.`); return; }
    catch (error) { toast(`Could not create a public link: ${error.message}`); return; }
  }
  const text = receiptText(receipt);
  if (navigator.share) { try { await navigator.share({ title: `WorkCalc · ${receipt.title}`, text }); } catch (error) { if (error.name !== 'AbortError') copyText(text); } }
  else copyText(text);
  if (!apiConfig.features.publicReceiptLinks) toast('Shared as text. Add D1 to enable expiring read-only links.');
}
function exportReceiptsCSV() {
  const receipts = [...state.receipts].sort((a,b) => b.createdAt.localeCompare(a.createdAt));
  const safeCell = (v) => { let text = String(v ?? ''); if (/^[=+\-@]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g,'""')}"`; };
  const rows = [['Date','Type','Title','Summary','Headline','Details'], ...receipts.map((r) => [r.createdAt,r.type,r.title,r.summary,r.headline,(r.rows || []).map(([a,b])=>`${a}: ${b}`).join(' | ')])];
  exportFile('workcalc-decision-receipts.csv', '\ufeff' + rows.map((r) => r.map(safeCell).join(',')).join('\n'), 'text/csv;charset=utf-8');
  toast('Receipts exported as CSV.');
}

async function renderPublicShare(slug) {
  app.innerHTML = `<div class="public-share"><div class="brand"><span class="brand-mark">W</span><span><span class="brand-name">WORKCALC</span><span class="brand-sub">A shared decision receipt</span></span></div><div class="empty-state"><strong>Opening this receipt…</strong>Fetching a read-only summary.</div></div>`;
  try {
    const response = await getPublicShare(slug); const payload = response.payload;
    app.innerHTML = `<div class="public-share"><div class="brand"><span class="brand-mark">W</span><span><span class="brand-name">WORKCALC</span><span class="brand-sub">A shared decision receipt</span></span></div><span class="eyebrow">READ-ONLY · PUBLIC LINK</span><h1>${esc(payload.title)}</h1><p class="page-description">${esc(payload.summary)}</p><div class="result-panel" style="margin-top:25px"><span class="result-overline">SHARED RESULT</span><div class="result-headline">${esc(payload.summary)}</div>${(payload.facts || []).map((fact) => `<div class="result-row"><span>${esc(fact.label)}</span><strong>${esc(fact.value)}</strong></div>`).join('')}<p class="result-note">This receipt was intentionally published by its owner. It is read-only and expires ${esc(timeLabel(response.expiresAt))}. Shared values are estimates based on the assumptions provided.</p></div><div class="result-actions"><a class="button button-primary" href="/">Open WorkCalc ↗</a></div></div>`;
    document.title = `Shared receipt · ${payload.title} — WorkCalc`;
  } catch (error) {
    app.innerHTML = `<div class="public-share"><div class="brand"><span class="brand-mark">W</span><span><span class="brand-name">WORKCALC</span><span class="brand-sub">A shared decision receipt</span></span></div><div class="empty-state"><strong>This receipt is unavailable.</strong>${esc(error.message)}<p><a class="button button-primary" href="/">Open WorkCalc ↗</a></p></div></div>`;
  }
}

function renderCurrentPage() {
  currentRoute = getRoute();
  document.title = currentRoute.startsWith('calc/') ? `${getCalculator(currentRoute.slice(5))?.name || 'Calculator'} — WorkCalc` : 'WorkCalc — Your Personal Reality Engine';
  if (currentRoute === 'home') return renderDashboard();
  if (currentRoute === 'consequence-map') return renderConsequenceMap();
  if (currentRoute === 'tools') return renderTools();
  if (currentRoute === 'custom') return renderCustomLab();
  if (currentRoute.startsWith('custom/')) return renderCustomCalculator(currentRoute.slice(7));
  if (currentRoute === 'timeprice') return renderTimePrice();
  if (currentRoute === 'decisions') return renderDecisions();
  if (currentRoute === 'workday') return renderWorkday();
  if (currentRoute === 'meeting') return renderMeeting();
  if (currentRoute === 'deadline-lab') return renderDeadlineLab();
  if (currentRoute === 'reality-chain') return renderRealityChain();
  if (currentRoute === 'receipts') return renderReceipts();
  if (currentRoute === 'profile') return renderProfile();
  if (currentRoute === 'about') return renderAbout();
  if (currentRoute.startsWith('calc/')) return renderCalculator(currentRoute.slice(5));
  return renderDashboard();
}

function render() {
  if (isRendering) return;
  isRendering = true;
  updateTheme();
  const share = new URLSearchParams(location.search).get('share');
  if (share) { isRendering = false; renderPublicShare(share); return; }
  app.innerHTML = shell(renderCurrentPage());
  isRendering = false;
  if (currentRoute === 'custom') previewCustomBuilder();
}

function profileFormSubmit(form) {
  const data = new FormData(form);
  const salary = num(data.get('salary'));
  const days = num(data.get('workingDays'));
  const hours = num(data.get('hoursPerDay'));
  const commute = num(data.get('commuteHoursPerWeek'));
  if (salary < 0 || days < 1 || days > 7 || hours < 1 || hours > 24 || commute < 0 || commute > 168) {
    toast('Check your salary, working days, hours and commute inputs.'); return;
  }
  state.profile = {
    ...state.profile,
    displayName: String(data.get('displayName') || '').trim().slice(0, 80),
    salary, salaryPeriod: String(data.get('salaryPeriod') || 'month'),
    currency: String(data.get('currency') || 'USD'),
    workingDays: days, hoursPerDay: hours, commuteHoursPerWeek: commute
  };
  persist(); render(); toast('Your baseline has been saved. Connected tools now use it.');
}

function saveCurrentJobComparison() {
  const invalid = validateJobInputs(readJob('job-a'), 'Offer A') || validateJobInputs(readJob('job-b'), 'Offer B'); if (invalid) { toast(invalid); return; }
  const a = jobMetrics(readJob('job-a')); const b = jobMetrics(readJob('job-b'));
  const rows = [
    ['Offer A · annual gross', money(a.annualSalary)], ['Offer A · annual entered expenses', money(a.annualExpenses)], ['Offer A · committed hours/year', `${a.annualCommitment.toFixed(1)} h`], ['Offer A · effective hourly', `${money(a.effectiveHourly)}/h`],
    ['Offer B · annual gross', money(b.annualSalary)], ['Offer B · annual entered expenses', money(b.annualExpenses)], ['Offer B · committed hours/year', `${b.annualCommitment.toFixed(1)} h`], ['Offer B · effective hourly', `${money(b.effectiveHourly)}/h`]
  ];
  addReceipt({ type: 'job-comparison', title: 'What-If Studio · Job offers', summary: `A: ${money(a.effectiveHourly)}/committed h · B: ${money(b.effectiveHourly)}/committed h`, headline: `Higher effective rate: ${a.effectiveHourly >= b.effectiveHourly ? 'Offer A' : 'Offer B'}`, rows, inputs: { offerA: readJob('job-a'), offerB: readJob('job-b') } });
}
function saveMeetingReceipt() {
  const inputs = getMeetingInputs();
  const invalid = meetingInputError(inputs); if (invalid) { toast(invalid); return; } const elapsed = meeting.elapsed + (meeting.running && meeting.startedAt ? (Date.now() - meeting.startedAt)/1000 : 0);
  const result = meetingMetrics({ ...inputs, elapsedSeconds: elapsed });
  addReceipt({ type: 'meeting', title: 'Meeting Cost Meter', summary: `${money(result.cost)} observed · ${money(result.plannedCost)} planned per meeting`, headline: money(result.cost), rows: [['Observed elapsed cost',money(result.cost)],['Planned session cost',money(result.plannedCost)],['Observed person-hours',`${result.personHours.toFixed(2)} h`],['Annual projection',money(result.annualCost)],['Salary cost/minute',money(result.costPerMinute)],['Attendees',inputs.attendees],['Elapsed time',`${result.elapsedMinutes.toFixed(2)} minutes`]], inputs: { ...inputs, elapsedSeconds: elapsed } });
}
function saveDeadlineReceipt() {
  const input = { tasks: $('#deadline-hours')?.value, deadline: $('#deadline-date')?.value, hoursPerDay: $('#deadline-daily')?.value, daysPerWeek: $('#deadline-days')?.value };
  try {
    const plan = deadlinePlan(input);
    addReceipt({ type: 'deadline', title: 'Deadline Architect', summary: `${plan.requiredPerDay.toFixed(2)} hours per workday · ${plan.feasible ? 'within capacity' : 'capacity shortfall'}`, headline: `${plan.requiredPerDay.toFixed(2)} h / workday`, rows: [['Workload',`${plan.totalHours} h`],['Calendar days',plan.calendarDays],['Estimated workdays',plan.workdays],['Available capacity',`${plan.capacity.toFixed(1)} h`],['Remaining capacity',`${plan.bufferHours.toFixed(1)} h`]], inputs: input });
  } catch (error) { toast(error.message); }
}
function saveChainReceipt() {
  const input = { purchase: $('#chain-purchase')?.value, meetingMinutes: $('#chain-meeting')?.value, weeklyMeetings: $('#chain-weekly')?.value, attendees: $('#chain-attendees')?.value };
  const result = realityChain(state.profile, input);
  addReceipt({ type: 'reality-chain', title: 'Reality Chain', summary: `${result.meetingHoursYear.toFixed(1)} person-hours/year in recurring meetings`, headline: money(result.meetingCostYear) + ' annual meeting cost', rows: [['Annual recurring meeting cost',money(result.meetingCostYear)],['Annual meeting person-hours',`${result.meetingHoursYear.toFixed(1)} h`],['Annual commute',`${result.annualCommuteHours.toFixed(1)} h`],['Purchase time equivalent',`${result.purchaseHours.toFixed(2)} h`]], inputs: input });
}

async function askWorkCalc(question) {
  const cleanQuestion = String(question || '').trim().slice(0, 1200);
  if (!cleanQuestion || assistantBusy) return;
  assistantMessages.push({ role: 'user', content: cleanQuestion });
  assistantBusy = true;
  assistantOpen = true;
  render();
  const transcript = assistantMessages.slice(-10).map((item) => `${item.role === 'user' ? 'User' : 'WorkCalc'}: ${item.content}`).join('\n');
  const consent = state.preferences.useCloudAI && apiConfig.features.aiAssistant;
  if (consent) {
    try {
      const response = await askCloudAI(transcript.slice(-3600));
      const message = response.message || 'I need one more detail before I can guide you.';
      assistantMessages.push({ role: 'assistant', content: message });
      assistantBusy = false;
      if (response.route && response.route !== 'tools') {
        if (response.route === 'timeprice' && response.extracted?.amount != null) timePriceDraft = num(response.extracted.amount);
        const applied = applyAssistantInputs(response.route, response.extracted || {});
        if (applied) persist();
        render();
        go(response.route);
      } else {
        render();
      }
      return;
    } catch (error) {
      assistantMessages.push({ role: 'assistant', content: `I couldn't reach cloud AI just now (${error.message}). I can still help locally—please rephrase your question or tell me which numbers you have.` });
      assistantBusy = false;
      render();
      return;
    }
  }
  const intent = understandPrompt(cleanQuestion);
  assistantBusy = false;
  if (intent.route === 'timeprice' && intent.amount != null) timePriceDraft = intent.amount;
  if (intent.route?.startsWith('calc/') && intent.amount != null) applyAssistantInputs(intent.route, { amount: intent.amount });
  if (intent.route && intent.route !== 'tools') {
    assistantMessages.push({ role: 'assistant', content: 'I found a relevant WorkCalc tool and opened it. You can continue chatting here if you need help refining the question.' });
    render();
    go(intent.route);
  } else {
    assistantMessages.push({ role: 'assistant', content: 'I need a little more detail before choosing the right tool. What are you trying to measure, and what information do you already have?' });
    render();
  }
}

async function connectVault() {
  if (!apiConfig.features.encryptedCloudVault) { toast('Add a D1 binding in wrangler.jsonc before creating a cloud vault.'); return; }
  try {
    const result = await createCloudVault(state);
    state = result; persist(); render();
    toast('Encrypted vault created. Export its recovery key now and keep it private.');
  } catch (error) { toast(`Could not create vault: ${error.message}`); }
}
async function pushVault() {
  try { state = await pushCloudVault(state); persist(); render(); toast('Encrypted workspace pushed to the cloud.'); }
  catch (error) { toast(error.message); }
}
async function pullVault() {
  if (!confirm('Pulling replaces this device’s local WorkCalc data with the encrypted cloud copy. Export a backup first if you need both versions. Continue?')) return;
  try { state = await pullCloudVault(state); persist(); render(); toast('Cloud workspace decrypted and restored on this device.'); }
  catch (error) { toast(error.message); }
}
async function removeVault() {
  if (!confirm('Permanently delete the encrypted cloud vault? This cannot be undone. Your current local data will remain on this device.')) return;
  try { state = await deleteCloudVault(state); persist(); render(); toast('Cloud vault deleted. Local data remains on this device.'); }
  catch (error) { toast(error.message); }
}
async function restoreRecoveryFile(file) {
  try {
    const credentials = await importRecoveryKeyFile(file);
    state.cloud = credentials; persist();
    state = await pullCloudVault(state); persist(); render();
    toast('Vault restored. Your encrypted workspace is now available on this device.');
  } catch (error) { toast(`Could not restore vault: ${error.message}`); }
}

function handleClick(event) {
  const button = event.target.closest('button,[data-route]'); if (!button) return;
  if (button.dataset.action === 'assistant-toggle') { assistantOpen = !assistantOpen; render(); return; }
  if (button.dataset.route) { go(button.dataset.route); return; }
  if (button.dataset.mapPreset) { applyConsequencePreset(button.dataset.mapPreset); return; }
  if (button.dataset.category) { activeCategory = button.dataset.category; render(); return; }
  if (button.dataset.prompt) { const input = $('#ask-input'); if (input) input.value = button.dataset.prompt; askWorkCalc(button.dataset.prompt); return; }
  const id = button.dataset.id;
  switch (button.dataset.action) {
    case 'custom-new': customEditingId = null; go('custom'); break;
    case 'custom-cancel': customEditingId = null; go('custom'); break;
    case 'preview-custom': previewCustomBuilder(); break;
    case 'custom-edit': customEditingId = id; go('custom'); break;
    case 'custom-delete': {
      const item = state.customCalculators.find((entry) => entry.id === id);
      if (!item || !confirm(`Delete “${item.title}” from your personal toolbox? Saved receipts will remain.`)) break;
      state.customCalculators = state.customCalculators.filter((entry) => entry.id !== id); delete customCalculatorDrafts[id]; persist(); go('custom'); toast('Custom calculator deleted.'); break;
    }
    case 'save-custom-result': saveCustomResult(id, false); break;
    case 'copy-custom-result': saveCustomResult(id, true); break;
    case 'favorite': {
      state.favorites = state.favorites.includes(id) ? state.favorites.filter((x) => x !== id) : [...state.favorites, id];
      persist(); render(); break;
    }
    case 'save-current-calc': calculatorReceipt(); break;
    case 'copy-current-calc': {
      const form = $('#calculator-form'); if (!form) break;
      const calculator = getCalculator(form.dataset.calculator); const values = readCalculatorInputs(form); const result = calculate(calculator.id, values, { currency: state.profile.currency });
      if (result.ok) copyText([calculator.name, result.headline, ...result.rows.map(([a,b]) => `${a}: ${b}`), result.note || '', result.formula || ''].filter(Boolean).join('\n')); else toast(result.error); break;
    }
    case 'reset-calculator': {
      const form = $('#calculator-form'); const calc = getCalculator(form?.dataset.calculator); if (calc) { delete calculatorDrafts[calc.id]; render(); } break;
    }
    case 'reset-timeprice': timePriceDraft = 250; render(); break;
    case 'save-timeprice': timePriceReceipt(); break;
    case 'copy-timeprice': {
      try { const value = timePrice($('#timeprice-amount')?.value ?? 250, state.profile, state.profile.currency); copyText(`${money(value.price)} costs ${value.hours.toFixed(2)} working hours (${value.workdays.toFixed(2)} days) at an effective ${money(value.effectiveRate)}/hour.`); }
      catch (error) { toast(error.message); } break;
    }
    case 'save-jobs': saveCurrentJobComparison(); break;
    case 'save-consequence-map': saveConsequenceMapReceipt(); break;
    case 'reset-consequence-map': state.decisionMap = normalizeDecisionMap(DEFAULT_DECISION_MAP); persist(); render(); toast('Consequence Map reset.'); break;
    case 'copy-consequence-map': copyConsequenceMap(); break;
    case 'reset-jobs': { delete state.scenarioA; delete state.scenarioB; persist(); render(); break; }
    case 'copy-jobs': {
      const invalid = validateJobInputs(readJob('job-a'), 'Offer A') || validateJobInputs(readJob('job-b'), 'Offer B'); if (invalid) { toast(invalid); break; }
      const a = jobMetrics(readJob('job-a')); const b = jobMetrics(readJob('job-b'));
      copyText(`WorkCalc job comparison\nOffer A: ${money(a.effectiveHourly)} per committed hour\nOffer B: ${money(b.effectiveHourly)} per committed hour\nA annual gross: ${money(a.annualSalary)}\nB annual gross: ${money(b.annualSalary)}\nCompare benefits, job security, flexibility, growth and personal preference separately.`); break;
    }
    case 'add-day-task': {
      const tasks = dayPlanFromDOM();
      if (tasks.length >= 40) { toast('A day plan can contain up to 40 activities.'); break; }
      tasks.push({ id: `task-${Date.now()}`, label: 'New activity', start: '18:00', end: '19:00', color: '#7a9dcf' }); state.dayPlan = tasks; persist(); render(); break;
    }
    case 'remove-day-task': {
      state.dayPlan = dayPlanFromDOM().filter((task) => task.id !== id); persist(); render(); break;
    }
    case 'save-day-plan': {
      state.dayPlan = dayPlanFromDOM(); persist();
      const m = dayAnalysis(state.dayPlan);
      addReceipt({ type: 'day-plan', title: '24-Hour Reality · Day template', summary: `${(m.occupied/60).toFixed(1)} hours allocated · ${(m.free/60).toFixed(1)} hours unallocated`, headline: `${m.utilization.toFixed(0)}% of the day allocated`, rows: state.dayPlan.map((task) => [task.label, `${task.start}–${task.end}`]), inputs: { tasks: state.dayPlan } }); break;
    }
    case 'meeting-start': startMeetingTimer(); break;
    case 'meeting-pause': pauseMeetingTimer(); break;
    case 'meeting-reset': resetMeetingTimer(); break;
    case 'save-meeting': saveMeetingReceipt(); break;
    case 'copy-meeting': { const invalid = meetingInputError(getMeetingInputs()); if (invalid) toast(invalid); else copyText(meetingText()); break; }
    case 'deadline-today': setDeadlinePreset(1); break;
    case 'deadline-week': setDeadlinePreset(7); break;
    case 'deadline-month': setDeadlinePreset(30); break;
    case 'save-deadline': saveDeadlineReceipt(); break;
    case 'copy-deadline': {
      try { const plan = deadlinePlan({ tasks: $('#deadline-hours').value, deadline: $('#deadline-date').value, hoursPerDay: $('#deadline-daily').value, daysPerWeek: $('#deadline-days').value }); copyText(`Deadline plan\n${plan.totalHours} work hours remaining\n${plan.workdays} workdays available\n${plan.requiredPerDay.toFixed(2)} hours needed per day\n${plan.feasible ? 'Within stated capacity' : 'Capacity gap'}: ${plan.bufferHours.toFixed(1)} hours`); }
      catch (error) { toast(error.message); } break;
    }
    case 'save-chain': saveChainReceipt(); break;
    case 'copy-chain': {
      const v = realityChain(state.profile, { purchase: $('#chain-purchase')?.value, meetingMinutes: $('#chain-meeting')?.value, weeklyMeetings: $('#chain-weekly')?.value, attendees: $('#chain-attendees')?.value });
      copyText(`WorkCalc Reality Chain\nAnnual recurring meeting cost: ${money(v.meetingCostYear)}\nMeeting person-hours/year: ${v.meetingHoursYear.toFixed(1)}\nAnnual commute: ${v.annualCommuteHours.toFixed(1)} hours\nPurchase time: ${v.purchaseHours.toFixed(2)} working hours`); break;
    }
    case 'reset-profile': state.profile = { ...DEFAULT_PROFILE }; persist(); render(); toast('Baseline reset.'); break;
    case 'backup-export': downloadBackup(state); toast('Local backup exported.'); break;
    case 'backup-import': $('#backup-file')?.click(); break;
    case 'vault-create': connectVault(); break;
    case 'vault-push': pushVault(); break;
    case 'vault-pull': pullVault(); break;
    case 'vault-delete': removeVault(); break;
    case 'vault-recovery-export': try { exportRecoveryKey(state.cloud); toast('Recovery key exported. Keep it somewhere private and separate.'); } catch (error) { toast(error.message); } break;
    case 'vault-recovery-import': $('#recovery-file')?.click(); break;
    case 'clear-data': {
      if (!confirm('Clear all WorkCalc data stored on this device? This removes local receipts, preferences and profile data. A separate cloud vault is not deleted.')) break;
      state = resetState(); calculatorDrafts = {}; persist(); render(); toast('Local WorkCalc data cleared.'); break;
    }
    case 'receipts-csv': exportReceiptsCSV(); break;
    case 'receipt-copy': { const receipt = state.receipts.find((r) => r.id === id); if (receipt) copyText(receiptText(receipt)); break; }
    case 'receipt-share': { const receipt = state.receipts.find((r) => r.id === id); if (receipt) shareReceipt(receipt); break; }
    case 'receipt-delete': {
      if (!confirm('Delete this decision receipt?')) break;
      state.receipts = state.receipts.filter((r) => r.id !== id); persist(); render(); break;
    }
    default: break;
  }
}

function setDeadlinePreset(days) {
  const input = $('#deadline-date'); if (!input) return;
  const due = new Date(Date.now() + days * 86400000); due.setHours(17,0,0,0); due.setMinutes(due.getMinutes() - due.getTimezoneOffset());
  input.value = due.toISOString().slice(0,16); updateDeadlineResult();
}

function handleInput(event) {
  const target = event.target;
  if (target.matches('#calculator-form [data-field]')) updateCalculatorResult();
  if (target.matches('#timeprice-amount')) updateTimePrice();
  if (target.matches('#job-a-salary,#job-a-period,#job-a-hours,#job-a-commute,#job-a-expenses,#job-b-salary,#job-b-period,#job-b-hours,#job-b-commute,#job-b-expenses')) updateJobResults();
  if (target.matches('.day-task input')) { state.dayPlan = dayPlanFromDOM(); updateDayOverview(); }
  if (target.matches('#meeting-attendees,#meeting-rate,#meeting-minutes,#meeting-extra,#meeting-frequency')) updateMeetingMeter();
  if (target.matches('#deadline-hours,#deadline-date,#deadline-daily,#deadline-days')) updateDeadlineResult();
  if (target.matches('#chain-purchase,#chain-meeting,#chain-weekly,#chain-attendees')) updateChain();
  if (target.matches('#custom-formula,#custom-variables,#custom-output-label,#custom-output-unit')) previewCustomBuilder();
  if (target.matches('[data-custom-field]')) updateCustomResult();
  if (target.matches('[data-map-field]')) updateConsequenceMap(target);
  if (target.matches('#tool-search')) {
    toolQuery = target.value; const focused = target.selectionStart;
    const grid = $('#tool-grid'); if (grid) {
      const q = toolQuery.trim().toLowerCase();
      const items = CALCULATORS.filter((item) => (activeCategory === 'all' || activeCategory === 'favorites' ? (activeCategory !== 'favorites' || state.favorites.includes(item.id)) : item.category === activeCategory) && (!q || `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(q)));
      grid.innerHTML = items.map(toolCard).join('') || `<div class="empty-state" style="grid-column:1/-1"><strong>No matching tools.</strong>Try another search.</div>`;
    }
    const customGrid = $('#custom-tool-grid');
    const customItems = state.customCalculators.filter((item) => `${item.title} ${item.description} ${item.formula}`.toLowerCase().includes(q));
    if (customGrid) customGrid.innerHTML = customItems.map(customCalculatorCard).join('') || `<div class="empty-state" style="grid-column:1/-1"><strong>No matching custom formulas.</strong>Try another search.</div>`;
    const customEmpty = $('#custom-tool-empty');
    if (customEmpty && customItems.length) customEmpty.outerHTML = `<div class="grid grid-3" id="custom-tool-grid">${customItems.map(customCalculatorCard).join('')}</div>`;
    else if (customEmpty && state.customCalculators.length) customEmpty.innerHTML = '<strong>No matching custom formulas.</strong>Try another search, or clear the filter.';
  }
}
function handleChange(event) {
  const target = event.target;
  if (target.id === 'global-currency') { state.profile.currency = target.value; persist(); render(); }
  if (target.id === 'ai-consent') { state.preferences.useCloudAI = target.checked; persist(); toast(target.checked ? 'Cloud AI interpretation enabled for submitted questions.' : 'Questions will use local routing only.'); }
  if (target.id === 'backup-file' && target.files?.[0]) {
    importBackupFile(target.files[0]).then((data) => { state = data; persist(); render(); toast('Backup imported.'); }).catch((error) => toast(error.message)).finally(() => { target.value = ''; });
  }
  if (target.id === 'recovery-file' && target.files?.[0]) restoreRecoveryFile(target.files[0]).finally(() => { target.value = ''; });
  if (target.matches('#calculator-form [data-field]')) updateCalculatorResult();
  if (target.matches('#meeting-attendees,#meeting-rate,#meeting-minutes,#meeting-extra,#meeting-frequency')) updateMeetingMeter();
}
function handleSubmit(event) {
  if (event.target.id === 'assistant-chat-form') {
    event.preventDefault();
    const input = $('#assistant-chat-input');
    const question = input?.value || '';
    if (input) input.value = '';
    askWorkCalc(question);
  }
  if (event.target.id === 'ask-form') {
    event.preventDefault(); askWorkCalc($('#ask-input')?.value || '');
  }
  if (event.target.id === 'profile-form') {
    event.preventDefault(); profileFormSubmit(event.target);
  }
  if (event.target.id === 'calculator-form') event.preventDefault();
  if (event.target.id === 'custom-builder') { event.preventDefault(); createCustomCalculator(event.target); }
}
function handleKeydown(event) {
  const tag = (event.target?.tagName || '').toLowerCase(); const typing = ['input','textarea','select'].includes(tag) || event.target?.isContentEditable;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if (currentRoute !== 'tools') go('tools'); setTimeout(() => $('#tool-search')?.focus(), 50); }
  if (event.key === '/' && !typing) { event.preventDefault(); const target = currentRoute === 'home' ? $('#ask-input') : currentRoute === 'tools' ? $('#tool-search') : null; target?.focus(); }
  if (event.key === 'Escape') { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }
}

app.addEventListener('click', handleClick);
app.addEventListener('input', handleInput);
app.addEventListener('change', handleChange);
app.addEventListener('submit', handleSubmit);
document.addEventListener('keydown', handleKeydown);
window.addEventListener('hashchange', render);
window.addEventListener('beforeunload', stopMeetingTimer);

async function boot() {
  updateTheme();
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    if (response.ok) {
      apiConfig = await response.json();
      if (getRoute() === 'home' || getRoute() === 'profile') render();
    }
  } catch { /* Static local preview remains fully usable without the API. */ }
  setInterval(() => {
    if (getRoute() === 'calc/deadline') updateCalculatorResult();
  }, 1000);
}

boot();
