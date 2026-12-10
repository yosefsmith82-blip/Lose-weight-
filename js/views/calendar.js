// Calendar: month grid of every day; tap a date to see everything you logged that day.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { go } from '../app.js';
import { MEALS } from '../data/foods.js';
import { EX_BY_ID } from '../data/exercises.js';
import { foodTotals } from '../nutrition.js';
import { showWorkout } from './train.js';
import { sheet, unit, w } from '../ui.js';
import { quoteOfDay } from '../data/quotes.js';
import { esc, fmtNum, fmtMinutes, dateKey, addDays, parseKey, avg, sum } from '../utils.js';

let month = null; // 'YYYY-MM'

const MOODS = ['😫', '😕', '😐', '🙂', '😄'];
const ENERGY = ['🪫', '😴', '⚡', '⚡⚡', '🚀'];

export function render(el, { query }) {
  const today = dateKey();
  if (query.get('month')) month = query.get('month');
  if (!month) month = today.slice(0, 7);
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const keys = Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
  const p = store.profile();

  // Month summary
  const past = keys.filter(k => k <= today);
  const workouts = store.get().workouts.filter(x => x.date.startsWith(month));
  const active = past.filter(k => gamify.dayQualifies(k)).length;
  const weights = store.weightSeries().filter(x => x.key.startsWith(month)).map(x => w(x.value, x.unit));
  const wChange = weights.length >= 2 ? weights[weights.length - 1] - weights[0] : null;
  const stepsAvg = avg(past.map(k => store.peekDay(k)?.steps).filter(Boolean));
  const calAvg = avg(past.map(k => foodTotals(store.peekDay(k)?.foods || []).cal).filter(Boolean));

  const cell = (k) => {
    const d = store.peekDay(k);
    const st = k > today ? (d?.foods?.length ? 'planned' : 'future') : gamify.dayStatus(k);
    const ws = gamify.workoutsOn(k).length;
    const icons = [
      ws ? '💪' : '',
      d?.weight ? '⚖️' : '',
      d?.foods?.length ? '🍎' : '',
    ].filter(Boolean).slice(0, 2).join('');
    return `<button class="cal-cell ${st} ${k === today ? 'today' : ''}" data-day="${k}">
      <span class="cal-num">${Number(k.slice(8))}</span><span class="cal-icons">${icons}</span></button>`;
  };

  el.innerHTML = `
    <header class="topbar"><button class="icon-btn" id="back" aria-label="Back">‹</button><h1 class="h-title">Calendar</h1><button class="btn small ghost" id="today-btn">Today</button></header>

    <div class="month-nav">
      <button class="icon-btn" data-m="-1" aria-label="Previous month">‹</button>
      <h2>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
      <button class="icon-btn" data-m="1" aria-label="Next month">›</button>
    </div>

    <section class="card month-card">
      <div class="month-grid head">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="month-grid">${'<span></span>'.repeat(lead)}${keys.map(cell).join('')}</div>
      <div class="legend small">
        <span><i class="cal-dot workout"></i>Workout</span><span><i class="cal-dot logged"></i>Logged</span>
        <span><i class="cal-dot frozen"></i>Freeze</span><span><i class="cal-dot planned"></i>Planned</span>
      </div>
      <p class="muted small" style="margin-bottom:0">Tap any day to see everything from that day.</p>
    </section>

    <section class="card">
      <h3>${first.toLocaleDateString(undefined, { month: 'long' })} summary</h3>
      <div class="stats-grid">
        <div class="stat"><b>${workouts.length}</b><small>workouts</small></div>
        <div class="stat"><b>${active}/${past.length || 0}</b><small>active days</small></div>
        <div class="stat"><b>${fmtMinutes(sum(workouts, x => x.durationMin))}</b><small>gym time</small></div>
        <div class="stat"><b>${wChange === null ? '–' : (wChange <= 0 ? '▼' : '▲') + fmtNum(Math.abs(wChange), 1)}</b><small>${unit()} change</small></div>
        <div class="stat"><b>${stepsAvg ? fmtNum(stepsAvg) : '–'}</b><small>avg steps</small></div>
        <div class="stat"><b>${calAvg ? fmtNum(calAvg) : '–'}</b><small>avg kcal</small></div>
      </div>
      ${p.calorieGoal && calAvg ? `<p class="muted small">Goal ${fmtNum(p.calorieGoal)} kcal/day.</p>` : ''}
    </section>
  `;

  el.querySelector('#back').onclick = () => (history.length > 1 ? history.back() : go('home'));
  el.querySelector('#today-btn').onclick = () => { month = today.slice(0, 7); window.fsRefresh(); daySheet(today); };
  el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    const d = new Date(y, m - 1 + Number(b.dataset.m), 1);
    month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    window.fsRefresh();
  });
  el.querySelectorAll('[data-day]').forEach(b => b.onclick = () => daySheet(b.dataset.day));
}

/** Everything logged on one day. */
export function daySheet(key) {
  const today = dateKey();
  const d = store.peekDay(key) || store.emptyDay();
  const p = store.profile();
  const t = foodTotals(d.foods);
  const ws = gamify.workoutsOn(key);
  const status = key > today ? 'future' : gamify.dayStatus(key);
  const statusText = { workout: '💪 Workout day — streak kept', logged: '✅ Logged — streak kept', frozen: '🧊 Streak freeze used', missed: '— Nothing logged', pending: '⏳ Today — still time to log', future: '📅 Upcoming day' }[status];
  const xp = sum(store.get().xpLog.filter(x => x.date === key), x => x.amount);
  const row = (icon, label, value, extra = '') => `<div class="day-row"><span>${icon}</span><span class="grow">${label}</span><b>${value}</b>${extra}</div>`;
  const dash = '<span class="muted">–</span>';

  sheet({
    title: parseKey(key).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
    full: true,
    render(b, close) {
      b.innerHTML = `
        <div class="row between wrap gap-s"><span class="pill ${status === 'workout' || status === 'logged' ? 'accent' : status === 'frozen' ? '' : ''}">${statusText}</span>${xp ? `<span class="pill gold">⭐ ${xp} XP</span>` : ''}</div>
        <p class="day-quote">“${esc(quoteOfDay(key))}”</p>

        <h3>🏋️ Workouts</h3>
        ${ws.length ? ws.map(x => `<button class="card day-workout" data-w="${x.id}">
            <div class="row between"><b>${esc(x.name)}</b><span class="muted small">${new Date(x.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>
            <div class="muted small">${fmtMinutes(x.durationMin)} · ${x.setsDone} sets${x.volume ? ` · ${fmtNum(w(x.volume, x.unit))} ${unit()} lifted` : ''}${x.prs?.length ? ` · 🏆 ${x.prs.length} PR` : ''}</div>
            <div class="muted small">${x.exercises.filter(e => e.sets.some(s => s.done)).map(e => esc(EX_BY_ID[e.exId]?.name || '')).join(', ')}</div>
          </button>`).join('') : `<p class="muted small">${d.restDay ? '😴 Rest day' : 'No workout'}</p>`}

        <h3>🍎 Food</h3>
        <div class="nut-grid">
          <div class="nut big"><b>${fmtNum(t.cal)}</b><small>of ${fmtNum(p.calorieGoal)} kcal</small></div>
          <div class="nut p"><b>${fmtNum(t.protein)}g</b><small>protein</small></div>
          <div class="nut c"><b>${fmtNum(t.carbs)}g</b><small>carbs</small></div>
          <div class="nut f"><b>${fmtNum(t.fat)}g</b><small>fat</small></div>
        </div>
        ${d.foods.length ? MEALS.map(m => {
          const items = d.foods.filter(f => f.meal === m.id);
          if (!items.length) return '';
          return `<div class="day-meal"><div class="muted small"><b>${m.emoji} ${m.name}</b> · ${fmtNum(foodTotals(items).cal)} kcal</div>
            ${items.map(f => `<div class="day-food"><span class="grow">${esc(f.name)} <span class="muted small">× ${fmtNum(f.servings, 2)}</span></span><span>${fmtNum(f.cal * f.servings)} kcal · ${fmtNum(f.protein * f.servings)}g P</span></div>`).join('')}</div>`;
        }).join('') : '<p class="muted small">No food logged.</p>'}
        ${row('💧', 'Water', `${d.water || 0} / ${p.waterGoal} glasses`)}

        <h3>📋 Body</h3>
        ${row('⚖️', 'Weight', d.weight ? `${fmtNum(w(d.weight, d.weightUnit), 1)} ${unit()}` : dash)}
        ${d.bodyFat ? row('📏', 'Body fat', `${d.bodyFat}%`) : ''}
        ${d.waist ? row('📏', 'Waist', `${d.waist} ${unit() === 'kg' ? 'cm' : 'in'}`) : ''}
        ${row('👟', 'Steps', d.steps ? fmtNum(d.steps) : dash, d.steps >= p.stepGoal ? ' <span class="pill gold">Goal</span>' : '')}
        ${row('❤️', 'Resting heart rate', d.rhr ? `${d.rhr} bpm` : dash)}
        ${row('😴', 'Sleep', d.sleep?.hours ? `${fmtNum(d.sleep.hours, 1)} h${d.sleep.quality ? ' · ' + '★'.repeat(d.sleep.quality) : ''}` : dash)}
        ${d.sleep?.bed && d.sleep?.wake ? `<div class="muted small day-sub">Bed ${esc(d.sleep.bed)} → up ${esc(d.sleep.wake)}</div>` : ''}
        ${row('🚽', 'Bathroom', `💧 ${d.bathroom?.n1 || 0} · 💩 ${d.bathroom?.n2 || 0}`)}
        ${d.bathroom?.log?.some(x => x.bristol) ? `<div class="muted small day-sub">${d.bathroom.log.filter(x => x.bristol).map(x => `${esc(x.time)} type ${x.bristol}`).join(', ')}</div>` : ''}
        ${row('🧠', 'Mood / energy', d.mood || d.energy ? `${d.mood ? MOODS[d.mood - 1] : ''} ${d.energy ? ENERGY[d.energy - 1] : ''}` : dash)}
        ${d.notes ? `<div class="card day-notes"><b>📝 Notes</b><p>${esc(d.notes)}</p></div>` : ''}

        <div class="row gap" style="margin-top:16px">
          <button class="btn ghost grow" id="edit-food">🍎 Edit food</button>
          ${key <= today ? '<button class="btn ghost grow" id="edit-body">📋 Edit body log</button>' : ''}
        </div>`;
      b.querySelectorAll('[data-w]').forEach(x => x.onclick = () => showWorkout(x.dataset.w));
      b.querySelector('#edit-food').onclick = () => { close(); go(`food?date=${key}`); };
      b.querySelector('#edit-body')?.addEventListener('click', () => { close(); go(`log?date=${key}`); });
    },
  });
}

void addDays;
