// Friends: steps-only sharing.
//
// PRIVACY BY DESIGN: the share code is built from a whitelist — your display name,
// avatar emoji, step goal and daily step counts for the last 30 days. Nothing else
// (weight, food, sleep, heart rate, bathroom, workouts…) is ever put into it,
// so there's nothing for a friend to "unlock".

import * as store from './store.js';
import { dateKey, lastNDays, uid } from './utils.js';

const PREFIX = 'FS1.';

function b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Exactly what a friend receives. Keep this list tiny on purpose. */
export function sharedPayload() {
  const s = store.get();
  const steps = {};
  for (const k of lastNDays(30)) {
    const v = s.days[k]?.steps;
    if (v) steps[k] = Math.round(v);
  }
  return {
    v: 1,
    id: s.myId,
    name: (s.profile.name || 'Friend').slice(0, 30),
    emoji: s.profile.avatar || '🙂',
    goal: s.profile.stepGoal,
    steps,
    t: Date.now(),
  };
}

export function myShareCode() {
  return PREFIX + b64urlEncode(JSON.stringify(sharedPayload()));
}

export function myShareLink() {
  const base = location.href.split('#')[0];
  return `${base}#add=${myShareCode()}`;
}

/** Parse a code or a full link. Returns a sanitized friend record or throws. */
export function parseCode(input) {
  let s = String(input || '').trim();
  const m = s.match(/#add=([^\s&]+)/);
  if (m) s = decodeURIComponent(m[1]);
  if (!s.startsWith(PREFIX)) throw new Error('That doesn\'t look like a friend code.');
  let data;
  try { data = JSON.parse(b64urlDecode(s.slice(PREFIX.length))); } catch { throw new Error('This code is damaged or incomplete. Ask your friend to resend it.'); }
  if (!data || data.v !== 1 || !data.id) throw new Error('Unsupported friend code.');
  // Re-sanitize: only keep the whitelisted fields, whatever the code contains.
  const steps = {};
  if (data.steps && typeof data.steps === 'object') {
    for (const [k, v] of Object.entries(data.steps)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(Number(v)) && v >= 0 && v < 200000) steps[k] = Math.round(Number(v));
    }
  }
  return {
    id: String(data.id).slice(0, 40),
    name: String(data.name || 'Friend').slice(0, 30),
    emoji: [...String(data.emoji || '🙂')].slice(0, 2).join(''),
    goal: Number(data.goal) > 0 ? Math.min(100000, Number(data.goal)) : 10000,
    steps,
    updatedAt: Number(data.t) || Date.now(),
  };
}

/** Add or update a friend. Returns { friend, isNew }. */
export function addFriend(input) {
  const f = parseCode(input);
  const s = store.get();
  if (f.id === s.myId) throw new Error('That\'s your own code! Send it to a friend instead.');
  const existing = s.friends.find(x => x.id === f.id);
  if (existing) {
    existing.name = f.name; existing.emoji = f.emoji; existing.goal = f.goal;
    existing.steps = { ...existing.steps, ...f.steps };
    existing.updatedAt = Math.max(existing.updatedAt || 0, f.updatedAt);
    store.save();
    return { friend: existing, isNew: false };
  }
  const rec = { ...f, addedAt: Date.now(), key: uid('fr_') };
  s.friends.push(rec);
  store.save();
  return { friend: rec, isNew: true };
}

export function removeFriend(id) {
  const s = store.get();
  s.friends = s.friends.filter(f => f.id !== id);
  store.save();
}

export function stepsOn(person, key = dateKey()) {
  return person.steps?.[key] || 0;
}

export function weekSteps(person) {
  return lastNDays(7).reduce((a, k) => a + (person.steps?.[k] || 0), 0);
}

export function me() {
  const p = sharedPayload();
  return { ...p, isMe: true };
}
