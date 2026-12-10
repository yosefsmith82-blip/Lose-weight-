// Progress: charts for every metric, consistency calendar, achievements, stats.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { go } from '../app.js';
import { lineChart, barChart } from '../charts.js';
import { EX_BY_ID } from '../data/exercises.js';
import { foodTotals } from '../nutrition.js';
import { unit, w } from '../ui.js';
import { esc, fmtNum, fmtMinutes, dateKey, lastNDays, addDays, weekStart, parseKey, avg, fmtShort } from '../utils.js';

let range = 30;

export function render(el) {
  const s = store.get();
  const p = s.profile;
  const keys = lastNDays(range);
  const day = k => store.peekDay(k);
  const series = (fn) => keys.map(k => ({ key: k, value: fn(day(k), k) }));
  const nonNull = arr => arr.filter(x => x.value !== null && x.value !== undefined && x.value !== 0);

  const weights = store.weightSeries().filter(x => x.key >= keys[0]).map(x => ({ key: x.key, value: w(x.value, x.unit) }));
  const steps = series(d => d?.steps || 0);
  const cals = series(d => Math.round(foodTotals(d?.foods).cal));
  const protein = series(d => Math.round(foodTotals(d?.foods).protein));
  const sleep = series(d => d?.sleep?.hours || 0);
  const rhr = nonNull(series(d => d?.rhr || null));
  const bath = series(d => (d?.bathroom?.n2 || 0));
  const bath1 = series(d => (d?.bathroom?.n1 || 0));
  const bodyFat = nonNull(series(d => d?.bodyFat || null));
  const waist = nonNull(series(d => d?.waist || null));

  // Workouts per week (last 12 weeks)
  const wkStarts = Array.from({ length: 12 }, (_, i) => addDays(weekStart(), -7 * (11 - i)));
  const perWeek = wkStarts.map(k => ({ key: k, value: gamify.workoutsInWeek(k) }));

  const streak = gamify.dailyStreak();
  const best = gamify.longestDailyStreak();
  const weekly = gamify.weeklyStreak();
  const gym = gamify.gymStats();
  const lv = gamify.levelFromXp(s.xp);
  const unlocked = Object.keys(s.achievements).length;

  const wChange = weights.length >= 2 ? weights[weights.length - 1].value - weights[0].value : null;

  el.innerHTML = `
    <header class="topbar"><button class="icon-btn" id="back" aria-label="Back">‹</button><h1 class="h-title">Progress</h1><span></span></header>

    <section class="stats-grid four">
      <div class="card stat"><b>🔥 ${streak.count}</b><small>day streak</small></div>
      <div class="card stat"><b>🏅 ${best}</b><small>best streak</small></div>
      <div class="card stat"><b>🏆 ${weekly.count}</b><small>week streak</small></div>
      <div class="card stat"><b>🧊 ${s.freezes}</b><small>freezes</small></div>
    </section>

    <section class="card">
      <h3>Consistency calendar</h3>
      ${calendar()}
      <div class="legend small"><span><i class="cal-dot workout"></i>Workout</span><span><i class="cal-dot logged"></i>Logged</span><span><i class="cal-dot frozen"></i>Freeze</span><span><i class="cal-dot missed"></i>Missed</span></div>
      <p class="muted small">Keep your streak alive by working out <b>or</b> logging at least 3 things (food, weight, steps, sleep, water, heart rate, bathroom). Every 7-day streak earns a 🧊 streak freeze (max 3) that automatically protects you if you miss a day.</p>
    </section>

    <div class="seg">${[7, 30, 90, 365].map(r => `<button class="${range === r ? 'on' : ''}" data-r="${r}">${r === 365 ? '1Y' : r + 'D'}</button>`).join('')}</div>

    <section class="card">
      <div class="row between"><h3>⚖️ Weight</h3>${wChange !== null ? `<span class="pill ${wChange <= 0 ? 'accent' : 'warn'}">${wChange <= 0 ? '▼' : '▲'} ${fmtNum(Math.abs(wChange), 1)} ${unit()}</span>` : ''}</div>
      ${lineChart(weights, { goal: p.goalWeight || null, unit: unit(), digits: 1, trend: true, empty: 'Log your weight to see your trend' })}
      ${weights.length >= 5 ? '<p class="muted small">Dashed line = 7-day average. Daily weight jumps around with water and food — the trend is what matters.</p>' : ''}
    </section>

    <section class="card"><h3>👟 Steps</h3>${barChart(steps, { goal: p.stepGoal, color: 'var(--blue)' })}
      <p class="muted small">Avg ${fmtNum(avg(steps.map(x => x.value).filter(Boolean)) || 0)} / day · Gold bars hit your goal</p></section>

    <section class="card"><h3>🍽️ Calories</h3>${barChart(cals, { goal: p.calorieGoal, goalIsMax: true, color: 'var(--orange)' })}
      <p class="muted small">Avg ${fmtNum(avg(cals.map(x => x.value).filter(Boolean)) || 0)} kcal on logged days · red = over goal</p></section>

    <section class="card"><h3>🥩 Protein</h3>${barChart(protein, { goal: p.proteinGoal, color: 'var(--red)' })}</section>

    <section class="card"><h3>🏋️ Workouts per week</h3>${barChart(perWeek, { goal: p.workoutsPerWeek, color: 'var(--accent)', labelFn: k => fmtShort(k) })}</section>

    <section class="card"><h3>😴 Sleep</h3>${barChart(sleep, { goal: p.sleepGoal, color: 'var(--purple)' })}</section>

    <section class="card"><h3>❤️ Resting heart rate</h3>${lineChart(rhr, { color: 'var(--red)', unit: 'bpm', empty: 'Log your resting heart rate on the Body tab' })}</section>

    <section class="card"><h3>🚽 Bathroom</h3>
      <div class="muted small">💩 Number 2 per day</div>${barChart(bath, { height: 110, color: 'var(--gold)', empty: 'No bathroom logs yet' })}
      <div class="muted small">💧 Number 1 per day</div>${barChart(bath1, { height: 110, color: 'var(--cyan)', empty: 'No bathroom logs yet' })}
    </section>

    ${bodyFat.length ? `<section class="card"><h3>📏 Body fat %</h3>${lineChart(bodyFat, { color: 'var(--purple)', unit: '%', digits: 1 })}</section>` : ''}
    ${waist.length ? `<section class="card"><h3>📏 Waist</h3>${lineChart(waist, { color: 'var(--cyan)', digits: 1 })}</section>` : ''}

    <section class="card">
      <h3>Lifetime stats</h3>
      <div class="stats-grid">
        <div class="stat"><b>${gym.total}</b><small>workouts</small></div>
        <div class="stat"><b>${fmtMinutes(gym.totalMinutes)}</b><small>in the gym</small></div>
        <div class="stat"><b>${fmtNum(gym.totalSets)}</b><small>sets</small></div>
        <div class="stat"><b>${fmtNum(s.xp)}</b><small>XP · Lv ${lv.level}</small></div>
        <div class="stat"><b>${Object.keys(s.prs).length}</b><small>exercises w/ PR</small></div>
        <div class="stat"><b>${gym.daysSince === null ? '–' : gym.daysSince === 0 ? 'Today' : gym.daysSince + 'd'}</b><small>last workout</small></div>
      </div>
    </section>

    <section class="card">
      <div class="row between"><h3>Achievements</h3><span class="pill gold">${unlocked}/${gamify.ACHIEVEMENTS.length}</span></div>
      <div class="ach-grid">
        ${gamify.ACHIEVEMENTS.map(a => `<div class="ach ${s.achievements[a.id] ? 'on' : ''}">
          <span>${s.achievements[a.id] ? a.icon : '🔒'}</span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small>
          ${s.achievements[a.id] ? `<small class="muted">${parseKey(s.achievements[a.id]).toLocaleDateString()}</small>` : ''}</div>`).join('')}
      </div>
    </section>

    <section class="card">
      <h3>Personal records</h3>
      ${Object.keys(s.prs).length ? `<div class="hist-list">${Object.entries(s.prs).map(([id, pr]) => `<div class="hist-row"><span>${esc(exName(id))}</span><b>${fmtNum(w(pr.weight, pr.unit), 1)} ${unit()} × ${pr.reps}</b></div>`).join('')}</div>` : '<p class="muted small">Finish workouts with weights logged and your best lifts will show up here.</p>'}
    </section>
  `;

  el.querySelector('#back').onclick = () => history.length > 1 ? history.back() : go('home');
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { range = Number(b.dataset.r); window.fsRefresh(); });
}

function exName(id) { return EX_BY_ID[id]?.name || id; }

function calendar() {
  // Last 16 weeks, GitHub-style, Monday first.
  const weeks = 16;
  const start = addDays(weekStart(), -7 * (weeks - 1));
  const today = dateKey();
  const cols = [];
  for (let wk = 0; wk < weeks; wk++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const k = addDays(start, wk * 7 + d);
      const st = k > today ? 'future' : gamify.dayStatus(k);
      cells.push(`<i class="cal-dot ${st} ${k === today ? 'today' : ''}" title="${k}: ${st}"></i>`);
    }
    cols.push(`<div class="cal-col">${cells.join('')}</div>`);
  }
  return `<div class="cal-wrap"><div class="cal-days small muted"><span>M</span><span></span><span>W</span><span></span><span>F</span><span></span><span>S</span></div><div class="cal">${cols.join('')}</div></div>`;
}
