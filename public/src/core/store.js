import { DEFAULT_STATE } from './catalog.js';
import { normalizeDecisionMap } from './decision.js';

const STORAGE_KEY = 'workcalc.reality.v3';
const CURRENCIES = new Set(['USD','EGP','EUR','GBP','AED','SAR','CAD','AUD','JPY','INR','NGN','BRL']);
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function text(value, max, fallback = '') { return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : fallback; }
function boundedNumber(value, fallback, min, max) {
  const number = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export function normalizeProfile(value = {}) {
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    displayName: text(input.displayName, 80),
    currency: CURRENCIES.has(input.currency) ? input.currency : DEFAULT_STATE.profile.currency,
    salary: boundedNumber(input.salary, 0, 0, 1e12),
    salaryPeriod: ['year','month','week'].includes(input.salaryPeriod) ? input.salaryPeriod : 'month',
    workingDays: boundedNumber(input.workingDays, DEFAULT_STATE.profile.workingDays, 1, 7),
    hoursPerDay: boundedNumber(input.hoursPerDay, DEFAULT_STATE.profile.hoursPerDay, 1, 24),
    commuteHoursPerWeek: boundedNumber(input.commuteHoursPerWeek, 0, 0, 168),
    taxNote: text(input.taxNote, 180, DEFAULT_STATE.profile.taxNote)
  };
}

export function normalizeDayPlan(value) {
  if (!Array.isArray(value)) return clone(DEFAULT_STATE.dayPlan);
  const ids = new Set();
  return value.slice(0, 40).filter((item) => item && typeof item === 'object' && !Array.isArray(item)).map((item, index) => {
    let id = text(item.id, 80);
    if (!id || ids.has(id)) id = `activity-${index + 1}`;
    while (ids.has(id)) id = `${id}-copy`;
    ids.add(id);
    return {
      id,
      label: text(item.label, 60, `Activity ${index + 1}`) || `Activity ${index + 1}`,
      start: TIME.test(item.start) ? item.start : '09:00',
      end: TIME.test(item.end) ? item.end : '10:00',
      color: typeof item.color === 'string' && HEX_COLOR.test(item.color) ? item.color : '#8a83f6'
    };
  });
}

function safeCustomCalculators(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object' && !Array.isArray(item)
    && typeof item.id === 'string' && typeof item.title === 'string'
    && typeof item.formula === 'string' && Array.isArray(item.fields) && item.fields.length <= 12).slice(0, 100).map((item) => ({
      id: text(item.id, 80),
      title: text(item.title, 80, 'Custom calculator') || 'Custom calculator',
      description: text(item.description, 180),
      formula: item.formula.slice(0, 400),
      outputLabel: text(item.outputLabel, 50, 'Result') || 'Result',
      outputUnit: text(item.outputUnit, 20),
      fields: item.fields.filter((field) => field && typeof field === 'object' && !Array.isArray(field)).slice(0, 12).map((field) => ({
        key: text(field.key, 32), label: text(field.label, 60), value: field.value == null ? '' : String(field.value).slice(0, 40)
      })),
      updatedAt: text(item.updatedAt, 40)
    }));
}

function safeReceipts(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object' && !Array.isArray(item)).slice(0, 500).map((item, index) => ({
    id: text(item.id, 100, `receipt-${index + 1}`) || `receipt-${index + 1}`,
    type: text(item.type, 50, 'decision'),
    title: text(item.title, 120, 'Untitled receipt'),
    summary: text(item.summary, 600),
    headline: text(item.headline, 180),
    rows: Array.isArray(item.rows) ? item.rows.slice(0, 24).filter((row) => Array.isArray(row) && row.length >= 2).map((row) => [text(String(row[0] ?? ''), 100), text(String(row[1] ?? ''), 180)]) : [],
    inputs: item.inputs && typeof item.inputs === 'object' && !Array.isArray(item.inputs) ? item.inputs : {},
    calculatorId: typeof item.calculatorId === 'string' ? text(item.calculatorId, 80) : null,
    createdAt: text(item.createdAt, 40, new Date(0).toISOString())
  }));
}

function safeCloud(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(value.vaultId || '') || !/^[A-Za-z0-9_-]{32,80}$/.test(value.secret || '')) return null;
  return {
    vaultId: value.vaultId, secret: value.secret,
    revision: Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
    updatedAt: text(value.updatedAt, 40), enabled: true
  };
}

export function normalizeState(value = {}) {
  const parsed = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const base = clone(DEFAULT_STATE);
  const preferences = parsed.preferences && typeof parsed.preferences === 'object' ? parsed.preferences : {};
  return {
    ...base,
    ...parsed,
    version: 3,
    profile: normalizeProfile(parsed.profile),
    decisionMap: normalizeDecisionMap(parsed.decisionMap),
    preferences: {
      theme: preferences.theme === 'light' ? 'light' : 'dark',
      compact: Boolean(preferences.compact),
      useCloudAI: Boolean(preferences.useCloudAI)
    },
    favorites: Array.isArray(parsed.favorites) ? [...new Set(parsed.favorites.filter((id) => typeof id === 'string').map((id) => text(id, 80)))].slice(0, 100) : [...base.favorites],
    receipts: safeReceipts(parsed.receipts),
    dayPlan: normalizeDayPlan(parsed.dayPlan),
    goals: Array.isArray(parsed.goals) ? parsed.goals.filter((item) => item && typeof item === 'object').slice(0, 100) : [],
    chains: Array.isArray(parsed.chains) ? parsed.chains.filter((item) => item && typeof item === 'object').slice(0, 100) : [],
    customCalculators: safeCustomCalculators(parsed.customCalculators),
    cloud: safeCloud(parsed.cloud)
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return clone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 3) return clone(DEFAULT_STATE);
    return normalizeState(parsed);
  } catch {
    return clone(DEFAULT_STATE);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('WorkCalc could not persist local data:', error);
    return false;
  }
}

export function exportFile(filename, contents, mime = 'application/json') {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBackup(state) {
  const snapshot = { ...state, cloud: null, exportedAt: new Date().toISOString(), product: 'WorkCalc', formatVersion: 3 };
  exportFile(`workcalc-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(snapshot, null, 2));
}

export async function importBackupFile(file) {
  const text = await file.text();
  const data = JSON.parse(text);
  if (data.product !== 'WorkCalc' || data.formatVersion !== 3 || !data.profile || !Array.isArray(data.receipts)) {
    throw new Error('This file is not a valid WorkCalc 3 backup.');
  }
  return normalizeState({ ...data, cloud: null });
}

export function resetState() {
  localStorage.removeItem(STORAGE_KEY);
  return clone(DEFAULT_STATE);
}

export const STORAGE_KEY_NAME = STORAGE_KEY;
