// Home dashboard: streak, today's workout, quests, rings, weight.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { go } from '../app.js';
import { PROGRAM_BY_ID, dayMinutes, dayMuscles } from '../data/programs.js';
import { MUSCLES, EX_BY_ID } from '../data/exercises.js';
import { foodTotals } from '../nutrition.js';
import { exportBackup, needsBackupReminder, daysSinceBackup } from '../backup.js';
import { ring, lineChart } from '../charts.js';
import { w, wFmt, unit } from '../ui.js';
import { dateKey, weekStart, addDays, esc, fmtNum, greeting, parseKey } from '../utils.js';

export function nextWorkout() {
  const p = store.profile();
  const custom = store.get().customRoutines.find(r => r.id === p.programId);
  if (custom) return { program: { id: custom.id, name: 'My Routines', days: store.get().customRoutines }, day: custom, index: 0 };
  const program = PROGRAM_BY_ID[p.programId] || PROGRAM_BY_ID.ppl;
  const index = (p.programDayIndex || 0) % program.days.length;
  return { program, day: program.days[index], index };
}

export function render(el) {
  const s = store.get();
  const p = s.profile;
  const today = dateKey();
  const d = store.peekDay(today) || store.emptyDay();
  const streak = gamify.dailyStreak();
  const weekly = gamify.weeklyStreak();
  const lv = gamify.levelFromXp(s.xp);
  const quests = gamify.dailyQuests();
  const questsDone = quests.filter(q => q.done).length;
  const tot = foodTotals(d.foods);
  const { program, day } = nextWorkout();
  const doneToday = gamify.workoutsOn(today).length > 0;

  // Week strip (Mon–Sun)
  const ws = weekStart();
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  // Weight summary
  const series = store.weightSeries();
  const latest = series[series.length - 1];
  const first = series[0];
  const cur = latest ? w(latest.value, latest.unit) : null;
  const start = p.startWeight || (first ? w(first.value, first.unit) : null);
  const change = cur !== null && start ? cur - start : null;
  const toGoal = cur !== null && p.goalWeight ? cur - p.goalWeight : null;
  const goalPct = start && p.goalWeight && cur !== null && start !== p.goalWeight ? Math.max(0, Math.min(1, (start - cur) / (start - p.goalWeight))) : 0;

  const flameClass = streak.todayDone ? 'lit' : streak.count ? 'warn' : 'out';

  el.innerHTML = `
  <header class="topbar">
    <div>
      <div class="muted small">${esc(greeting())}${p.name ? ',' : ''}</div>
      <h1 class="h-title">${esc(p.name || 'Athlete')} ${p.avatar ? esc(p.avatar) : ''}</h1>
    </div>
    <div class="row gap-s">
      <button class="chip-stat" data-go="progress" title="Streak freezes">🧊 ${s.freezes}</button>
      <button class="avatar-btn" data-go="profile" aria-label="Profile">${esc(p.avatar || (p.name ? p.name[0].toUpperCase() : '👤'))}</button>
    </div>
  </header>

  <section class="card streak-card ${flameClass}">
    <div class="streak-main">
      <div class="flame ${flameClass}"><span>🔥</span></div>
      <div>
        <div class="streak-num">${streak.count}</div>
        <div class="streak-label">day streak</div>
      </div>
      <div class="streak-side">
        <div class="level-badge" title="${lv.into}/${lv.span} XP to next level">Lv ${lv.level}</div>
        <div class="muted small">${esc(lv.name)}</div>
      </div>
    </div>
    <div class="streak-msg">${streak.todayDone
      ? '✅ Streak secured for today. See you tomorrow!'
      : streak.count
        ? `⚠️ Work out or log 3 things today to keep your ${streak.count}-day streak!`
        : '💡 Start a streak: finish a workout or log 3 things today.'}</div>
    <div class="week-strip">
      ${weekDays.map((k, i) => {
        const st = gamify.dayStatus(k);
        const isToday = k === today;
        return `<div class="wd ${st} ${isToday ? 'today' : ''}"><span>${letters[i]}</span><i>${st === 'workout' ? '💪' : st === 'logged' ? '✓' : st === 'frozen' ? '🧊' : st === 'missed' ? '' : ''}</i></div>`;
      }).join('')}
    </div>
    <div class="xp-bar"><div style="width:${(lv.pct * 100).toFixed(1)}%"></div></div>
    <div class="row between small muted"><span>${fmtNum(s.xp)} XP total</span><span>${fmtNum(lv.span - lv.into)} XP to Lv ${lv.level + 1}</span></div>
  </section>

  ${needsBackupReminder() ? `
  <section class="card backup-card">
    <div class="row gap"><span style="font-size:1.8rem">🛟</span>
      <div class="grow"><b>Back up your progress</b><div class="muted small">${daysSinceBackup() === null ? "You haven't saved a backup yet." : `Last backup ${daysSinceBackup()} days ago.`} Save it to iCloud Drive / Files in case you lose your phone.</div></div></div>
    <button class="btn primary block" id="backup-now" style="margin-top:10px">Back up now</button>
  </section>` : ''}

  <section class="card gym-week">
    <div class="row between">
      <div>
        <div class="eyebrow">Gym goal this week</div>
        <div class="big-stat">${weekly.thisWeek}<span class="muted">/${weekly.target}</span> <small class="muted">workouts</small></div>
      </div>
      <div class="pill gold" title="Weeks in a row hitting your target">🏆 ${weekly.count} wk streak</div>
    </div>
    <div class="dots">${Array.from({ length: weekly.target }, (_, i) => `<i class="${i < weekly.thisWeek ? 'on' : ''}"></i>`).join('')}</div>
  </section>

  ${s.activeWorkout ? `
  <section class="card workout-card active-glow">
    <div class="eyebrow">Workout in progress</div>
    <h2>${esc(s.activeWorkout.name)}</h2>
    <p class="muted">Started ${new Date(s.activeWorkout.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
    <button class="btn primary block big" data-go="workout">▶ Resume workout</button>
  </section>` : `
  <section class="card workout-card">
    <div class="row between">
      <div class="eyebrow">${doneToday ? 'Up next' : "Today's workout"} · ${esc(program.name)}</div>
      <button class="link" data-go="train">Change</button>
    </div>
    <h2>${esc(day.name)}</h2>
    <p class="muted">${esc(day.focus || dayMuscles(day).map(m => MUSCLES[m]).join(' · '))}</p>
    <div class="row gap wrap meta-row">
      <span class="pill">⏱ ~${dayMinutes(day)} min</span>
      <span class="pill">🏋️ ${day.items.filter(i => EX_BY_ID[i.ex]?.type !== 'mobility').length} exercises</span>
      <span class="pill">🔁 ${day.items.reduce((a, i) => a + (EX_BY_ID[i.ex]?.track === 'cardio' ? 0 : i.sets || 0), 0)} sets</span>
    </div>
    <ul class="mini-list">${day.items.filter(i => EX_BY_ID[i.ex]).slice(0, 5).map(i => `<li>${esc(EX_BY_ID[i.ex].name)} <span class="muted">${EX_BY_ID[i.ex].track === 'cardio' ? esc(i.reps) : `${i.sets}×${esc(i.reps)}`}</span></li>`).join('')}${day.items.length > 5 ? `<li class="muted">+${day.items.length - 5} more</li>` : ''}</ul>
    <div class="row gap">
      <button class="btn primary grow big" id="start-workout">${doneToday ? 'Start another' : 'Start workout'}</button>
      <button class="btn ghost" id="rest-day" title="Mark as rest day">${d.restDay ? '😴 Rest day ✓' : '😴 Rest day'}</button>
    </div>
  </section>`}

  <section class="card">
    <div class="row between"><h3>Daily quests</h3><span class="pill ${questsDone >= 4 ? 'gold' : ''}">${questsDone}/${quests.length}</span></div>
    <ul class="quests">
      ${quests.map(q => `<li class="${q.done ? 'done' : ''}">
        <span class="q-icon">${q.icon}</span>
        <div class="grow"><div class="q-label">${esc(q.label)}</div><div class="progress"><div style="width:${Math.round(q.progress * 100)}%" class="${q.overIsBad && q.progress >= 1 && !q.done ? 'bad' : ''}"></div></div></div>
        <span class="q-xp">${q.done ? '✓' : `+${q.xp}`}</span></li>`).join('')}
    </ul>
    <p class="muted small" style="margin:8px 0 0">Complete 4 quests for a +30 XP bonus.</p>
  </section>

  <section class="rings-grid">
    <button class="card ring-card" data-go="food">
      ${ring(tot.cal / p.calorieGoal, { size: 92, stroke: 10, color: tot.cal > p.calorieGoal ? 'var(--danger)' : 'var(--orange)', inner: `<b>${fmtNum(Math.abs(p.calorieGoal - tot.cal))}</b><small>${tot.cal > p.calorieGoal ? 'over' : 'left'}</small>` })}
      <div class="ring-label">Calories</div>
    </button>
    <button class="card ring-card" data-go="food">
      ${ring(tot.protein / p.proteinGoal, { size: 92, stroke: 10, color: 'var(--red)', inner: `<b>${fmtNum(tot.protein)}</b><small>/${p.proteinGoal}g</small>` })}
      <div class="ring-label">Protein</div>
    </button>
    <button class="card ring-card" data-go="log">
      ${ring((d.steps || 0) / p.stepGoal, { size: 92, stroke: 10, color: 'var(--blue)', inner: `<b>${compactNum(d.steps || 0)}</b><small>steps</small>` })}
      <div class="ring-label">Steps</div>
    </button>
    <button class="card ring-card" id="water-ring">
      ${ring(d.water / p.waterGoal, { size: 92, stroke: 10, color: 'var(--cyan)', inner: `<b>${d.water}</b><small>/${p.waterGoal} 💧</small>` })}
      <div class="ring-label">Water <span class="muted">(tap +1)</span></div>
    </button>
  </section>

  <section class="card">
    <div class="row between"><h3>Weight</h3><button class="link" data-go="log">Log weight</button></div>
    ${cur !== null ? `
      <div class="row between wrap stat-row">
        <div><div class="big-stat">${fmtNum(cur, 1)}<small class="muted"> ${unit()}</small></div><div class="muted small">${latest.key === today ? 'Today' : 'Last: ' + parseKey(latest.key).toLocaleDateString()}</div></div>
        ${change !== null ? `<div class="stat-chip ${change <= 0 ? 'good' : 'bad'}">${change <= 0 ? '▼' : '▲'} ${fmtNum(Math.abs(change), 1)} ${unit()}<small>since start</small></div>` : ''}
        ${toGoal !== null ? `<div class="stat-chip">${fmtNum(Math.abs(toGoal), 1)} ${unit()}<small>${(p.goal === 'gain' ? toGoal >= 0 : toGoal <= 0) ? 'past goal 🎯' : 'to goal'}</small></div>` : ''}
      </div>
      ${p.goalWeight ? `<div class="progress thick"><div style="width:${(goalPct * 100).toFixed(0)}%"></div></div><div class="muted small">${Math.round(goalPct * 100)}% of the way to ${fmtNum(p.goalWeight, 1)} ${unit()}</div>` : ''}
      ${lineChart(series.slice(-30).map(x => ({ key: x.key, value: w(x.value, x.unit) })), { height: 130, goal: p.goalWeight || null, unit: unit(), digits: 1 })}
    ` : `<p class="muted">No weigh-ins yet. Weigh yourself first thing in the morning for the most consistent numbers.</p><button class="btn ghost block" data-go="log">⚖️ Add your first weigh-in</button>`}
  </section>

  <section class="card">
    <div class="row between"><h3>Achievements</h3><button class="link" data-go="progress">See all</button></div>
    <div class="ach-row">
      ${gamify.ACHIEVEMENTS.slice().sort((a, b) => (s.achievements[b.id] ? 1 : 0) - (s.achievements[a.id] ? 1 : 0)).slice(0, 6).map(a => `<div class="ach ${s.achievements[a.id] ? 'on' : ''}" title="${esc(a.desc)}"><span>${s.achievements[a.id] ? a.icon : '🔒'}</span><small>${esc(a.name)}</small></div>`).join('')}
    </div>
  </section>

  <section class="quick-actions">
    <button class="qa" data-go="food?scan=1"><span>📷</span>Scan food</button>
    <button class="qa" data-go="log"><span>🚽</span>Bathroom</button>
    <button class="qa" data-go="log"><span>😴</span>Sleep</button>
    <button class="qa" data-go="friends"><span>🤝</span>Friends</button>
  </section>
  `;

  el.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
  el.querySelector('#backup-now')?.addEventListener('click', async () => { if (await exportBackup()) window.fsRefresh(); });
  el.querySelector('#start-workout')?.addEventListener('click', () => go('workout?new=1'));
  el.querySelector('#rest-day')?.addEventListener('click', () => {
    store.updateDay(today, dd => { dd.restDay = !dd.restDay; });
    window.fsAfterLog();
    window.fsRefresh();
  });
  el.querySelector('#water-ring').addEventListener('click', () => {
    store.updateDay(today, dd => { dd.water = (dd.water || 0) + 1; });
    window.fsAfterLog();
    window.fsRefresh();
  });
}

function compactNum(n) {
  if (n >= 10000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return fmtNum(n);
}

void wFmt;
