// Streaks, XP, levels, streak freezes, daily quests and achievements.

import * as store from './store.js';
import { dateKey, addDays, weekStart, sum, lastNDays } from './utils.js';

// ─────────────────────────── Levels ───────────────────────────
export const LEVEL_NAMES = ['Rookie', 'Starter', 'Regular', 'Grinder', 'Committed', 'Athlete', 'Beast', 'Machine', 'Titan', 'Legend', 'Mythic'];

export function levelFromXp(xp) {
  // Cumulative XP for level L: 50 * L * (L - 1)
  let L = 1;
  while (50 * (L + 1) * L <= xp) L++;
  const base = 50 * L * (L - 1);
  const next = 50 * (L + 1) * L;
  return { level: L, name: LEVEL_NAMES[Math.min(L - 1, LEVEL_NAMES.length - 1)], into: xp - base, span: next - base, pct: (xp - base) / (next - base) };
}

// ─────────────────────────── XP ───────────────────────────
const xpListeners = new Set();
export function onXp(fn) { xpListeners.add(fn); }

/** Award XP once per unique key (prevents farming by re-entering the same thing). */
export function awardXP(amount, reason, key) {
  const s = store.get();
  if (key && s.xpLog.some(e => e.key === key)) return 0;
  const before = levelFromXp(s.xp).level;
  s.xp += amount;
  s.xpLog.push({ date: dateKey(), amount, reason, key, t: Date.now() });
  if (s.xpLog.length > 3000) s.xpLog = s.xpLog.slice(-3000);
  const after = levelFromXp(s.xp).level;
  store.save();
  xpListeners.forEach(fn => fn({ amount, reason, levelUp: after > before ? after : null }));
  return amount;
}

export function xpToday() {
  const t = dateKey();
  return sum(store.get().xpLog.filter(e => e.date === t), e => e.amount);
}

export function xpByDay(n = 7) {
  const log = store.get().xpLog;
  return lastNDays(n).map(k => ({ key: k, value: sum(log.filter(e => e.date === k), e => e.amount) }));
}

// ─────────────────────────── Day qualification ───────────────────────────
export function workoutsOn(key) {
  return store.get().workouts.filter(w => w.date === key);
}

export function loggedItems(key) {
  const d = store.peekDay(key);
  if (!d) return [];
  const items = [];
  if (d.foods?.length) items.push('food');
  if (d.weight) items.push('weight');
  if (d.steps) items.push('steps');
  if (d.sleep?.hours) items.push('sleep');
  if (d.water > 0) items.push('water');
  if (d.rhr) items.push('rhr');
  if ((d.bathroom?.n1 || 0) + (d.bathroom?.n2 || 0) > 0) items.push('bathroom');
  return items;
}

/** A day keeps the daily streak alive if you worked out, OR logged at least 3 things. */
export function dayQualifies(key) {
  if (workoutsOn(key).length) return true;
  const d = store.peekDay(key);
  const items = loggedItems(key);
  if (d?.restDay && items.length >= 2) return true;
  return items.length >= 3;
}

export function dayStatus(key) {
  if (workoutsOn(key).length) return 'workout';
  if (dayQualifies(key)) return 'logged';
  if (store.get().freezesUsed.includes(key)) return 'frozen';
  return key >= dateKey() ? 'pending' : 'missed';
}

// ─────────────────────────── Streaks ───────────────────────────
export function dailyStreak() {
  const s = store.get();
  const today = dateKey();
  let k = dayQualifies(today) ? today : addDays(today, -1);
  let count = 0;
  let guard = 0;
  while (guard++ < 5000) {
    if (dayQualifies(k)) count++;
    else if (!s.freezesUsed.includes(k)) break;
    k = addDays(k, -1);
  }
  return { count, todayDone: dayQualifies(today) };
}

export function longestDailyStreak() {
  const s = store.get();
  const keys = new Set([...Object.keys(s.days), ...s.workouts.map(w => w.date)]);
  if (!keys.size) return 0;
  const sorted = [...keys].sort();
  let best = 0, cur = 0;
  let k = sorted[0];
  const end = dateKey();
  let guard = 0;
  while (k <= end && guard++ < 5000) {
    if (dayQualifies(k)) { cur++; best = Math.max(best, cur); }
    else if (!s.freezesUsed.includes(k)) cur = 0;
    k = addDays(k, 1);
  }
  return best;
}

export function workoutsInWeek(wkStart) {
  const end = addDays(wkStart, 6);
  return store.get().workouts.filter(w => w.date >= wkStart && w.date <= end).length;
}

/** Consecutive weeks hitting the workouts/week target. The current week counts once the target is hit. */
export function weeklyStreak() {
  const target = store.profile().workoutsPerWeek || 3;
  const thisWeek = weekStart();
  const thisCount = workoutsInWeek(thisWeek);
  let count = thisCount >= target ? 1 : 0;
  let wk = addDays(thisWeek, -7);
  let guard = 0;
  while (guard++ < 520 && workoutsInWeek(wk) >= target) { count++; wk = addDays(wk, -7); }
  return { count, thisWeek: thisCount, target };
}

export function gymStats() {
  const ws = store.get().workouts;
  const days = new Set(ws.map(w => w.date));
  const sorted = [...days].sort();
  const last = sorted[sorted.length - 1] || null;
  let consecutive = 0;
  // consecutive gym days ending today/yesterday
  let k = days.has(dateKey()) ? dateKey() : addDays(dateKey(), -1);
  while (days.has(k)) { consecutive++; k = addDays(k, -1); }
  return {
    total: ws.length,
    uniqueDays: days.size,
    lastDate: last,
    daysSince: last ? Math.round((new Date(dateKey()) - new Date(last)) / 86400000) : null,
    consecutive,
    totalMinutes: sum(ws, w => w.durationMin),
    totalVolume: sum(ws, w => w.volume),
    totalSets: sum(ws, w => w.setsDone),
  };
}

// ─────────────────────────── Freezes ───────────────────────────
/**
 * Run on app open and after logging. Applies streak freezes for missed days since the last visit
 * and awards a new freeze every 7 days of streak (max 3 banked).
 */
export function reconcile() {
  const s = store.get();
  const today = dateKey();
  const yesterday = addDays(today, -1);
  // Look back up to 14 days for unprotected misses directly behind an active streak.
  let changed = false;
  const misses = [];
  let k = yesterday;
  for (let i = 0; i < 14; i++) {
    if (dayQualifies(k) || s.freezesUsed.includes(k)) break;
    misses.unshift(k);
    k = addDays(k, -1);
  }
  // Only freeze if there was a streak before the gap and we have enough freezes for all misses.
  if (misses.length && dayQualifies(addDays(misses[0], -1)) && s.freezes >= misses.length) {
    for (const m of misses) { s.freezesUsed.push(m); s.freezes--; }
    changed = true;
    s._freezeNotice = misses.length;
  }
  // Earn a freeze at each 7-day streak milestone.
  const streak = dailyStreak().count;
  if (streak > 0 && streak % 7 === 0 && s.lastFreezeAward !== today && s.freezes < 3) {
    s.freezes++;
    s.lastFreezeAward = today;
    changed = true;
    s._freezeEarned = true;
  }
  s.lastSeen = today;
  if (changed) store.save();
}

// ─────────────────────────── Daily quests ───────────────────────────
export function dailyQuests(key = dateKey()) {
  const p = store.profile();
  const d = store.peekDay(key) || store.emptyDay();
  const protein = sum(d.foods || [], f => f.protein * (f.servings || 1));
  const cal = sum(d.foods || [], f => f.cal * (f.servings || 1));
  const didWorkout = workoutsOn(key).length > 0;
  const quests = [
    { id: 'workout', icon: '🏋️', label: d.restDay ? 'Rest day — recover well' : 'Complete a workout', done: didWorkout || d.restDay, progress: didWorkout || d.restDay ? 1 : 0, xp: 50 },
    { id: 'protein', icon: '🥩', label: `Hit ${p.proteinGoal} g protein`, done: protein >= p.proteinGoal, progress: Math.min(1, protein / (p.proteinGoal || 1)), xp: 20 },
    { id: 'steps', icon: '👟', label: `Walk ${p.stepGoal.toLocaleString()} steps`, done: (d.steps || 0) >= p.stepGoal, progress: Math.min(1, (d.steps || 0) / (p.stepGoal || 1)), xp: 20 },
    { id: 'water', icon: '💧', label: `Drink ${p.waterGoal} glasses of water`, done: d.water >= p.waterGoal, progress: Math.min(1, d.water / (p.waterGoal || 1)), xp: 10 },
    { id: 'calories', icon: '🎯', label: `Stay under ${p.calorieGoal} kcal`, done: cal > 0 && cal <= p.calorieGoal && (d.foods || []).length >= 2, progress: cal > 0 ? Math.min(1, cal / p.calorieGoal) : 0, xp: 20, overIsBad: true },
    { id: 'weighin', icon: '⚖️', label: 'Log your weight', done: !!d.weight, progress: d.weight ? 1 : 0, xp: 10 },
  ];
  return quests;
}

/** Award XP for quests completed today (idempotent). */
export function settleQuests(key = dateKey()) {
  const qs = dailyQuests(key);
  qs.forEach(q => { if (q.done && q.id !== 'calories') awardXP(q.xp, q.label, `quest:${q.id}:${key}`); });
  if (qs.filter(q => q.done).length >= 4) awardXP(30, 'Daily quest bonus', `questbonus:${key}`);
}

// ─────────────────────────── Achievements ───────────────────────────
export const ACHIEVEMENTS = [
  { id: 'first-workout', icon: '🎉', name: 'First Rep', desc: 'Finish your first workout', check: c => c.gym.total >= 1 },
  { id: 'workouts-10', icon: '💪', name: 'Getting Serious', desc: 'Finish 10 workouts', check: c => c.gym.total >= 10 },
  { id: 'workouts-25', icon: '🏅', name: 'Quarter Century', desc: 'Finish 25 workouts', check: c => c.gym.total >= 25 },
  { id: 'workouts-50', icon: '🥇', name: 'Half Hundred', desc: 'Finish 50 workouts', check: c => c.gym.total >= 50 },
  { id: 'workouts-100', icon: '👑', name: 'Centurion', desc: 'Finish 100 workouts', check: c => c.gym.total >= 100 },
  { id: 'streak-3', icon: '🔥', name: 'Heating Up', desc: '3-day streak', check: c => c.streak >= 3 },
  { id: 'streak-7', icon: '🔥', name: 'Week Warrior', desc: '7-day streak', check: c => c.streak >= 7 },
  { id: 'streak-14', icon: '🔥', name: 'Two Weeks Strong', desc: '14-day streak', check: c => c.streak >= 14 },
  { id: 'streak-30', icon: '🌋', name: 'Unstoppable', desc: '30-day streak', check: c => c.streak >= 30 },
  { id: 'streak-100', icon: '☄️', name: 'Triple Digits', desc: '100-day streak', check: c => c.streak >= 100 },
  { id: 'streak-365', icon: '🌟', name: 'Year of You', desc: '365-day streak', check: c => c.streak >= 365 },
  { id: 'week-goal', icon: '📅', name: 'On Schedule', desc: 'Hit your weekly workout target', check: c => c.weekly >= 1 },
  { id: 'week-goal-4', icon: '🗓️', name: 'Month of Consistency', desc: 'Hit your weekly target 4 weeks in a row', check: c => c.weekly >= 4 },
  { id: 'week-goal-12', icon: '🏆', name: 'Quarter Champion', desc: '12 weeks in a row', check: c => c.weekly >= 12 },
  { id: 'lost-5', icon: '📉', name: 'First 5', desc: 'Lose 5 lb / 2.5 kg', check: c => c.lostKg >= 2.27 },
  { id: 'lost-10', icon: '📉', name: 'Double Digits', desc: 'Lose 10 lb / 5 kg', check: c => c.lostKg >= 4.5 },
  { id: 'lost-20', icon: '🚀', name: 'Transformation', desc: 'Lose 20 lb / 10 kg', check: c => c.lostKg >= 9 },
  { id: 'lost-50', icon: '🦋', name: 'New You', desc: 'Lose 50 lb / 23 kg', check: c => c.lostKg >= 22.6 },
  { id: 'goal-weight', icon: '🎯', name: 'Goal Crusher', desc: 'Reach your goal weight', check: c => c.reachedGoal },
  { id: 'pr-1', icon: '⚡', name: 'Personal Best', desc: 'Set a personal record', check: c => c.prCount >= 1 },
  { id: 'pr-10', icon: '⚡', name: 'PR Machine', desc: 'Set 10 personal records', check: c => c.prCount >= 10 },
  { id: 'steps-10k', icon: '👟', name: '10K Club', desc: 'Walk 10,000 steps in a day', check: c => c.maxSteps >= 10000 },
  { id: 'steps-20k', icon: '🥾', name: 'Marathon Walker', desc: 'Walk 20,000 steps in a day', check: c => c.maxSteps >= 20000 },
  { id: 'food-logger', icon: '🍽️', name: 'Food Detective', desc: 'Log 50 foods', check: c => c.foodsLogged >= 50 },
  { id: 'scanner', icon: '📷', name: 'Scanner Pro', desc: 'Scan a barcode', check: c => c.scanned >= 1 },
  { id: 'protein-7', icon: '🥩', name: 'Protein Pro', desc: 'Hit protein goal 7 days', check: c => c.proteinDays >= 7 },
  { id: 'hydrated', icon: '💧', name: 'Hydration Hero', desc: 'Hit water goal 7 days', check: c => c.waterDays >= 7 },
  { id: 'sleep-8', icon: '😴', name: 'Sleep Champion', desc: 'Sleep 8+ hours 5 nights', check: c => c.sleepDays >= 5 },
  { id: 'friend', icon: '🤝', name: 'Squad Up', desc: 'Add a friend', check: c => c.friends >= 1 },
  { id: 'volume-10k', icon: '🏗️', name: 'Heavy Lifter', desc: 'Lift 10,000 total (lb or kg) in one workout', check: c => c.maxVolume >= 10000 },
  { id: 'early-bird', icon: '🌅', name: 'Early Bird', desc: 'Start a workout before 7 AM', check: c => c.earlyBird },
  { id: 'night-owl', icon: '🦉', name: 'Night Owl', desc: 'Start a workout after 9 PM', check: c => c.nightOwl },
  { id: 'level-5', icon: '⭐', name: 'Level 5', desc: 'Reach level 5', check: c => c.level >= 5 },
  { id: 'level-10', icon: '🌠', name: 'Level 10', desc: 'Reach level 10', check: c => c.level >= 10 },
];

function achievementContext() {
  const s = store.get();
  const p = s.profile;
  const series = store.weightSeries();
  let lostKg = 0, reachedGoal = false;
  if (series.length) {
    const toKg = (v, u) => (u === 'kg' ? v : v * 0.45359237);
    const start = p.startWeight ? toKg(p.startWeight, p.units) : toKg(series[0].value, series[0].unit);
    const latest = series[series.length - 1];
    const cur = toKg(latest.value, latest.unit);
    lostKg = start - cur;
    if (p.goalWeight) {
      const goal = toKg(p.goalWeight, p.units);
      reachedGoal = p.goal === 'gain' ? cur >= goal : cur <= goal;
    }
  }
  const days = Object.values(s.days);
  return {
    gym: gymStats(),
    streak: dailyStreak().count,
    weekly: weeklyStreak().count,
    lostKg, reachedGoal,
    prCount: s.workouts.reduce((a, w) => a + (w.prs?.length || 0), 0),
    maxSteps: Math.max(0, ...days.map(d => d.steps || 0)),
    foodsLogged: days.reduce((a, d) => a + (d.foods?.length || 0), 0),
    scanned: days.reduce((a, d) => a + (d.foods || []).filter(f => f.barcode).length, 0),
    proteinDays: days.filter(d => sum(d.foods || [], f => f.protein * (f.servings || 1)) >= p.proteinGoal).length,
    waterDays: days.filter(d => d.water >= p.waterGoal).length,
    sleepDays: days.filter(d => (d.sleep?.hours || 0) >= 8).length,
    friends: s.friends.length,
    maxVolume: Math.max(0, ...s.workouts.map(w => w.volume || 0)),
    earlyBird: s.workouts.some(w => new Date(w.start).getHours() < 7),
    nightOwl: s.workouts.some(w => new Date(w.start).getHours() >= 21),
    level: levelFromXp(s.xp).level,
  };
}

/** Returns newly unlocked achievements. */
export function checkAchievements() {
  const s = store.get();
  const ctx = achievementContext();
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.achievements[a.id] && a.check(ctx)) {
      s.achievements[a.id] = dateKey();
      unlocked.push(a);
    }
  }
  if (unlocked.length) {
    store.save();
    unlocked.forEach(a => awardXP(25, `Achievement: ${a.name}`, `ach:${a.id}`));
  }
  return unlocked;
}
