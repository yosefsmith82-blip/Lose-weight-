// Local-first data store. Everything lives on the device (localStorage).
// Nothing is ever sent to a server except: barcode lookups (only the barcode number)
// and the steps-only share code you choose to send to friends.

import { dateKey, uid } from './utils.js';

const KEY = 'fitstreak.v1';
const listeners = new Set();

function defaultState() {
  return {
    version: 1,
    myId: uid('u_'),
    createdAt: Date.now(),
    onboarded: false,
    profile: {
      name: '',
      units: 'lb',            // 'lb' | 'kg'
      heightCm: null,
      age: null,
      sex: 'male',
      activity: 'moderate',   // sedentary | light | moderate | active | very
      goal: 'lose',           // lose | maintain | gain
      startWeight: null,
      goalWeight: null,
      weeklyRate: 1,          // lb or kg per week target
      calorieGoal: 2000,
      proteinGoal: 150,
      carbGoal: 200,
      fatGoal: 65,
      stepGoal: 10000,
      waterGoal: 8,           // glasses (8 oz / 250 ml)
      sleepGoal: 8,           // hours
      workoutsPerWeek: 4,
      programId: 'ppl',
      programDayIndex: 0,
      restSeconds: null,      // override default rest
      sound: true,
      vibrate: true,
      theme: 'dark',
    },
    days: {},           // dateKey -> day log
    workouts: [],       // finished workout sessions
    activeWorkout: null,
    customFoods: [],
    recentFoods: [],    // last used foods (for quick add)
    favoriteFoods: [],
    customRoutines: [], // user-built routines
    friends: [],        // { id, name, emoji, steps: {date: n}, updatedAt }
    xp: 0,
    xpLog: [],          // { date, amount, reason }
    achievements: {},   // id -> date unlocked
    freezes: 1,
    freezesUsed: [],    // dateKeys auto-protected
    lastFreezeAward: null,
    prs: {},            // exerciseId -> { weight, reps, e1rm, date }
    lastSeen: dateKey(),
  };
}

export function emptyDay() {
  return {
    weight: null,
    weightUnit: null,
    bodyFat: null,
    waist: null,
    steps: null,
    rhr: null,
    sleep: { hours: null, quality: null, bed: '', wake: '' },
    bathroom: { n1: 0, n2: 0, log: [] },
    water: 0,
    foods: [],
    mood: null,
    energy: null,
    notes: '',
    restDay: false,
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return migrate(parsed);
  } catch (e) {
    console.error('Failed to load data', e);
    return defaultState();
  }
}

function migrate(s) {
  const d = defaultState();
  const out = { ...d, ...s, profile: { ...d.profile, ...(s.profile || {}) } };
  for (const k of Object.keys(out.days || {})) {
    const day = out.days[k];
    out.days[k] = { ...emptyDay(), ...day, sleep: { ...emptyDay().sleep, ...(day.sleep || {}) }, bathroom: { ...emptyDay().bathroom, ...(day.bathroom || {}) } };
  }
  return out;
}

// ───────────── Saving ─────────────
// Every change is written to localStorage immediately, and mirrored to IndexedDB as a
// second copy. If one is ever wiped, the other restores it on next launch.
let mirrorTimer;
export function save() {
  flush();
  listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } });
}

export function flush() {
  const json = JSON.stringify(state);
  try {
    localStorage.setItem(KEY, json);
  } catch (e) {
    console.error('Save failed', e);
    alert('Could not save — your device storage may be full. Export a backup from Profile → Your data.');
  }
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => idbPut(json), 400);
}

window.addEventListener('pagehide', () => { flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

// ───────────── IndexedDB mirror ─────────────
function idb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('no idb'));
    const req = indexedDB.open('fitstreak', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(json) {
  try {
    const db = await idb();
    db.transaction('kv', 'readwrite').objectStore('kv').put(json, KEY);
  } catch { /* mirror is best-effort */ }
}
async function idbGet() {
  try {
    const db = await idb();
    return await new Promise(res => {
      const r = db.transaction('kv').objectStore('kv').get(KEY);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => res(null);
    });
  } catch { return null; }
}

function richness(st) {
  return st ? Object.keys(st.days || {}).length + (st.workouts || []).length * 2 : 0;
}

/** On launch: if localStorage was wiped (or is behind) but the IndexedDB copy has data, restore it. */
export async function restoreFromMirror() {
  const raw = await idbGet();
  if (!raw) { idbPut(JSON.stringify(state)); return false; }
  try {
    const copy = JSON.parse(raw);
    if (copy.onboarded && richness(copy) > richness(state)) {
      state = migrate(copy);
      flush();
      return true;
    }
  } catch { /* ignore corrupt mirror */ }
  return false;
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist();
    return true;
  } catch { return false; }
}

export function markBackup() { state.lastBackup = Date.now(); flush(); }

export function get() { return state; }
export function profile() { return state.profile; }

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** Get (and create if needed) the log for a date. */
export function day(key = dateKey(), create = true) {
  if (!state.days[key]) {
    if (!create) return null;
    state.days[key] = emptyDay();
  }
  return state.days[key];
}

export function peekDay(key) { return state.days[key] || null; }

export function updateDay(key, fn) {
  const d = day(key);
  fn(d);
  save();
  return d;
}

export function updateProfile(patch) {
  Object.assign(state.profile, patch);
  save();
}

export function replaceAll(newState) {
  state = migrate(newState);
  flush();
  listeners.forEach(fn => fn(state));
}

export function resetAll() {
  state = defaultState();
  flush();
  listeners.forEach(fn => fn(state));
}

export function exportJSON() {
  return JSON.stringify(state, null, 2);
}

/** Most recent logged weight up to and including key. */
export function latestWeight(upTo = dateKey()) {
  const keys = Object.keys(state.days).filter(k => k <= upTo && state.days[k].weight).sort();
  if (!keys.length) return null;
  const k = keys[keys.length - 1];
  return { key: k, value: state.days[k].weight, unit: state.days[k].weightUnit || state.profile.units };
}

export function weightSeries() {
  return Object.keys(state.days).filter(k => state.days[k].weight).sort()
    .map(k => ({ key: k, value: state.days[k].weight, unit: state.days[k].weightUnit || state.profile.units }));
}
