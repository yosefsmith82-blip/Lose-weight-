// Train tab: program plan, exercise library, custom routines, workout history.

import * as store from '../store.js';
import { go } from '../app.js';
import { PROGRAMS, PROGRAM_BY_ID, dayMinutes, resolveItem } from '../data/programs.js';
import { EXERCISES, EX_BY_ID, MUSCLES, EQUIPMENT } from '../data/exercises.js';
import { sheet, toast, confirmDialog, emptyState, unit, w } from '../ui.js';
import { lineChart } from '../charts.js';
import { esc, fmtNum, fmtMinutes, fmtDate, friendlyDay, uid, e1rm } from '../utils.js';

let tab = 'plan';
let libFilter = { q: '', muscle: 'all' };

export function render(el, { query }) {
  if (query.get('tab')) tab = query.get('tab');
  el.innerHTML = `
    <header class="topbar"><h1 class="h-title">Train</h1></header>
    <div class="seg" role="tablist">
      ${['plan', 'library', 'history'].map(t => `<button role="tab" class="${tab === t ? 'on' : ''}" data-tab="${t}">${{ plan: '📋 Plan', library: '📚 Exercises', history: '🕓 History' }[t]}</button>`).join('')}
    </div>
    <div id="tab-body"></div>`;
  el.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(el, { query: new URLSearchParams() }); });
  const body = el.querySelector('#tab-body');
  if (tab === 'plan') renderPlan(body);
  else if (tab === 'library') renderLibrary(body);
  else renderHistory(body);
}

// ─────────────────────────── PLAN ───────────────────────────
function renderPlan(body) {
  const s = store.get();
  const p = s.profile;
  const program = PROGRAM_BY_ID[p.programId] || PROGRAM_BY_ID.ppl;
  const nextIdx = (p.programDayIndex || 0) % program.days.length;

  body.innerHTML = `
    <section class="card program-hero">
      <div class="row between">
        <div class="eyebrow">Your program</div>
        <button class="link" id="change-prog">Switch program</button>
      </div>
      <h2>${program.emoji} ${esc(program.name)}</h2>
      <div class="row gap wrap meta-row"><span class="pill">${esc(program.level)}</span><span class="pill">${program.perWeek}×/week</span><span class="pill">🎯 ${esc(program.goal)}</span></div>
      <p class="muted">${esc(program.description)}</p>
    </section>

    ${s.activeWorkout ? `<button class="btn primary block big" data-go="workout">▶ Resume “${esc(s.activeWorkout.name)}”</button>` : ''}

    ${program.days.map((d, i) => `
      <section class="card day-card ${i === nextIdx ? 'next' : ''}">
        <div class="row between">
          <div>
            ${i === nextIdx ? '<span class="pill accent">Up next</span>' : `<span class="pill">Day ${i + 1}</span>`}
            <h3 style="margin:8px 0 2px">${esc(d.name)}</h3>
            <div class="muted small">${esc(d.focus)}</div>
          </div>
          <div class="duration-badge"><b>${dayMinutes(d)}</b><small>min</small></div>
        </div>
        <ol class="ex-list">
          ${d.items.map(it => {
            const r = resolveItem(it);
            if (!r) return '';
            return `<li data-ex="${r.ex.id}">
              <div class="grow"><div class="ex-name">${esc(r.ex.name)}</div>
              <div class="muted small">${r.ex.track === 'cardio' ? `${esc(String(r.reps))}` : `${r.sets} sets × ${esc(String(r.reps))} reps`}${r.rest && r.ex.track !== 'cardio' ? ` · rest ${r.rest}s` : ''}</div></div>
              <a class="video-btn" href="${r.ex.video}" target="_blank" rel="noopener" title="Watch how-to video on YouTube">▶ Video</a>
            </li>`;
          }).join('')}
        </ol>
        <button class="btn ${i === nextIdx ? 'primary' : 'ghost'} block" data-start="${i}">Start ${esc(d.name)}</button>
      </section>`).join('')}

    <section class="card">
      <div class="row between"><h3>My routines</h3><button class="btn small ghost" id="new-routine">+ New</button></div>
      ${s.customRoutines.length ? s.customRoutines.map(r => `
        <div class="routine-row">
          <div class="grow"><b>${esc(r.name)}</b><div class="muted small">${r.items.length} exercises · ~${dayMinutes(r)} min</div></div>
          <button class="btn small primary" data-custom="${r.id}">Start</button>
          <button class="icon-btn" data-edit-routine="${r.id}" aria-label="Edit">✎</button>
        </div>`).join('') : '<p class="muted small">Build your own workout from the exercise library.</p>'}
      <button class="btn ghost block" id="empty-workout" style="margin-top:10px">⚡ Start an empty workout</button>
    </section>`;

  body.querySelector('#change-prog').onclick = () => pickProgram();
  body.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  body.querySelectorAll('[data-start]').forEach(b => b.onclick = () => go(`workout?new=1&program=${program.id}&day=${b.dataset.start}`));
  body.querySelectorAll('[data-custom]').forEach(b => b.onclick = () => go(`workout?new=1&custom=${b.dataset.custom}`));
  body.querySelectorAll('.ex-list li').forEach(li => li.addEventListener('click', e => { if (!e.target.closest('a')) showExercise(li.dataset.ex); }));
  body.querySelector('#new-routine').onclick = () => editRoutine();
  body.querySelectorAll('[data-edit-routine]').forEach(b => b.onclick = () => editRoutine(b.dataset.editRoutine));
  body.querySelector('#empty-workout').onclick = () => go('workout?new=1&empty=1');
}

function pickProgram() {
  sheet({
    title: 'Choose a program',
    full: true,
    render(b, close) {
      const cur = store.profile().programId;
      b.innerHTML = PROGRAMS.map(p => `
        <button class="card program-option ${p.id === cur ? 'selected' : ''}" data-id="${p.id}">
          <div class="row between"><h3>${p.emoji} ${esc(p.name)}</h3>${p.id === cur ? '<span class="pill accent">Current</span>' : ''}</div>
          <div class="row gap wrap meta-row"><span class="pill">${esc(p.level)}</span><span class="pill">${p.perWeek}×/week</span><span class="pill">~${Math.round(p.days.reduce((a, d) => a + dayMinutes(d), 0) / p.days.length)} min/session</span></div>
          <p class="muted small">${esc(p.description)}</p>
          <div class="muted small">${p.days.map(d => esc(d.name)).join(' → ')}</div>
        </button>`).join('');
      b.querySelectorAll('[data-id]').forEach(btn => btn.onclick = () => {
        const prog = PROGRAM_BY_ID[btn.dataset.id];
        store.updateProfile({ programId: prog.id, programDayIndex: 0, workoutsPerWeek: Math.min(prog.perWeek, store.profile().workoutsPerWeek || prog.perWeek) });
        toast(`Switched to ${prog.name}`, { icon: prog.emoji });
        close();
        window.fsRefresh();
      });
    },
  });
}

// ─────────────────────────── LIBRARY ───────────────────────────
function renderLibrary(body) {
  const muscles = ['all', ...Object.keys(MUSCLES).filter(m => EXERCISES.some(e => e.muscle === m))];
  body.innerHTML = `
    <div class="search-box"><input type="search" placeholder="Search ${EXERCISES.length} exercises…" value="${esc(libFilter.q)}" id="lib-q"></div>
    <div class="chips scroll-x">${muscles.map(m => `<button class="chip ${libFilter.muscle === m ? 'on' : ''}" data-m="${m}">${m === 'all' ? 'All' : MUSCLES[m]}</button>`).join('')}</div>
    <div id="lib-list"></div>`;
  const list = body.querySelector('#lib-list');
  const draw = () => {
    const q = libFilter.q.toLowerCase();
    const items = EXERCISES.filter(e => (libFilter.muscle === 'all' || e.muscle === libFilter.muscle || e.secondary.includes(libFilter.muscle))
      && (!q || e.name.toLowerCase().includes(q) || MUSCLES[e.muscle].toLowerCase().includes(q) || (EQUIPMENT[e.equipment] || '').toLowerCase().includes(q)));
    const prs = store.get().prs;
    list.innerHTML = items.length ? items.map(e => `
      <div class="lib-item" data-ex="${e.id}">
        <div class="lib-icon m-${e.muscle}">${muscleEmoji(e.muscle)}</div>
        <div class="grow">
          <div class="ex-name">${esc(e.name)}</div>
          <div class="muted small">${MUSCLES[e.muscle]} · ${EQUIPMENT[e.equipment] || ''} · ${e.track === 'cardio' ? esc(e.reps) : `${e.sets}×${esc(e.reps)}`}</div>
          ${prs[e.id] ? `<div class="small pr-tag">🏆 PR ${fmtNum(w(prs[e.id].weight, prs[e.id].unit), 1)} ${unit()} × ${prs[e.id].reps}</div>` : ''}
        </div>
        <a class="video-btn" href="${e.video}" target="_blank" rel="noopener" title="Watch how-to video on YouTube">▶ Video</a>
      </div>`).join('') : emptyState('🔍', 'No matches', 'Try a different search or muscle group.');
    list.querySelectorAll('.lib-item').forEach(it => it.addEventListener('click', ev => { if (!ev.target.closest('a')) showExercise(it.dataset.ex); }));
  };
  body.querySelector('#lib-q').addEventListener('input', e => { libFilter.q = e.target.value; draw(); });
  body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    libFilter.muscle = b.dataset.m;
    body.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
  draw();
}

export function muscleEmoji(m) {
  return { chest: '🫁', back: '🔙', shoulders: '🤷', biceps: '💪', triceps: '🦾', quads: '🦵', hamstrings: '🦵', glutes: '🍑', calves: '🦶', core: '🎯', forearms: '✊', traps: '🔺', fullbody: '🧍', cardio: '❤️' }[m] || '🏋️';
}

/** Exercise detail sheet with instructions, video, history and PR. */
export function showExercise(id) {
  const e = EX_BY_ID[id];
  if (!e) return;
  const s = store.get();
  const pr = s.prs[id];
  // History: best e1RM per session
  const hist = s.workouts.filter(wk => wk.exercises.some(x => x.exId === id)).map(wk => {
    const ex = wk.exercises.find(x => x.exId === id);
    const done = ex.sets.filter(st => st.done);
    const best = Math.max(0, ...done.map(st => e1rm(w(st.weight, wk.unit) || 0, st.reps || 0)));
    const top = done.reduce((a, st) => ((st.weight || 0) > (a?.weight || 0) ? st : a), null);
    return { key: wk.date, value: Math.round(best), top, unit: wk.unit, sets: done, minutes: ex.minutes };
  }).sort((a, b) => a.key.localeCompare(b.key));

  sheet({
    title: e.name,
    full: true,
    render(b) {
      b.innerHTML = `
        <div class="ex-detail">
          <div class="row gap wrap meta-row">
            <span class="pill">${muscleEmoji(e.muscle)} ${MUSCLES[e.muscle]}</span>
            ${e.secondary.map(m => `<span class="pill subtle">${MUSCLES[m]}</span>`).join('')}
            <span class="pill subtle">${EQUIPMENT[e.equipment] || ''}</span>
            <span class="pill subtle">${esc(e.difficulty)}</span>
          </div>
          <a class="btn video-big block" href="${e.video}" target="_blank" rel="noopener">▶ Watch how-to video on YouTube</a>
          <div class="presc">
            ${e.track === 'cardio'
              ? `<div><b>${esc(e.reps)}</b><small>duration</small></div>`
              : `<div><b>${e.sets}</b><small>sets</small></div><div><b>${esc(e.reps)}</b><small>reps</small></div><div><b>${e.rest}s</b><small>rest</small></div>`}
          </div>
          ${pr ? `<div class="pr-banner">🏆 Personal record: <b>${fmtNum(w(pr.weight, pr.unit), 1)} ${unit()} × ${pr.reps}</b> <span class="muted small">(${friendlyDay(pr.date)} · est. 1RM ${fmtNum(w(pr.e1rm, pr.unit), 0)} ${unit()})</span></div>` : ''}
          <h3>How to do it</h3>
          <ol class="steps">${e.steps.map(st => `<li>${esc(st)}</li>`).join('')}</ol>
          <h3>Tips</h3>
          <ul class="tips">${e.tips.map(t => `<li>💡 ${esc(t)}</li>`).join('')}</ul>
          ${e.mistakes.length ? `<h3>Common mistakes</h3><ul class="tips">${e.mistakes.map(t => `<li>⚠️ ${esc(t)}</li>`).join('')}</ul>` : ''}
          ${e.track === 'weight' && hist.length ? `<h3>Your progress (estimated 1-rep max)</h3>${lineChart(hist.map(h => ({ key: h.key, value: h.value })), { height: 140, unit: unit() })}` : ''}
          ${hist.length ? `<h3>History</h3><div class="hist-list">${hist.slice(-8).reverse().map(h => `<div class="hist-row"><span>${fmtDate(h.key)}</span><span class="muted small">${h.sets.map(st => e.track === 'weight' ? `${fmtNum(w(st.weight, h.unit), 1)}×${st.reps}` : e.track === 'time' ? `${st.reps}s` : e.track === 'cardio' ? `${st.reps} min` : `${st.reps}`).join(', ')}</span></div>`).join('')}</div>` : '<p class="muted small">You haven\'t done this exercise yet. Your sets will show up here.</p>'}
        </div>`;
    },
  });
}

// ─────────────────────────── CUSTOM ROUTINES ───────────────────────────
function editRoutine(id) {
  const s = store.get();
  const existing = s.customRoutines.find(r => r.id === id);
  const draft = existing ? JSON.parse(JSON.stringify(existing)) : { id: uid('cr_'), name: 'My Workout', focus: 'Custom', items: [] };
  sheet({
    title: existing ? 'Edit routine' : 'New routine',
    full: true,
    render(b, close) {
      const draw = () => {
        b.innerHTML = `
          <label class="field"><span>Name</span><input id="r-name" value="${esc(draft.name)}" maxlength="40"></label>
          <h3>Exercises <span class="muted small">(~${dayMinutes(draft)} min)</span></h3>
          <div class="routine-items">${draft.items.map((it, i) => {
            const e = EX_BY_ID[it.ex];
            return `<div class="routine-item">
              <div class="grow"><b>${esc(e.name)}</b>
              ${e.track === 'cardio' ? `<div class="row gap-s"><input type="number" class="tiny" data-i="${i}" data-k="reps" value="${parseInt(it.reps) || e.duration}"> <span class="muted small">min</span></div>` : `
              <div class="row gap-s small"><input type="number" class="tiny" data-i="${i}" data-k="sets" value="${it.sets}"> sets ×
              <input class="tiny wide" data-i="${i}" data-k="reps" value="${esc(it.reps)}"> reps · rest
              <input type="number" class="tiny" data-i="${i}" data-k="rest" value="${it.rest}">s</div>`}</div>
              <div class="col"><button class="icon-btn" data-up="${i}" aria-label="Move up">↑</button><button class="icon-btn" data-del="${i}" aria-label="Remove">✕</button></div>
            </div>`;
          }).join('') || '<p class="muted small">No exercises yet.</p>'}</div>
          <button class="btn ghost block" id="r-add">+ Add exercise</button>
          <div class="row gap" style="margin-top:16px">
            ${existing ? '<button class="btn danger ghost" id="r-del">Delete</button>' : ''}
            <button class="btn primary grow" id="r-save">Save routine</button>
          </div>`;
        b.querySelector('#r-name').oninput = e => { draft.name = e.target.value; };
        b.querySelectorAll('input[data-i]').forEach(inp => inp.onchange = () => {
          const it = draft.items[inp.dataset.i];
          it[inp.dataset.k] = inp.dataset.k === 'reps' ? (EX_BY_ID[it.ex].track === 'cardio' ? `${inp.value} min` : inp.value) : Number(inp.value);
        });
        b.querySelectorAll('[data-del]').forEach(x => x.onclick = () => { draft.items.splice(+x.dataset.del, 1); draw(); });
        b.querySelectorAll('[data-up]').forEach(x => x.onclick = () => { const i = +x.dataset.up; if (i > 0) { [draft.items[i - 1], draft.items[i]] = [draft.items[i], draft.items[i - 1]]; draw(); } });
        b.querySelector('#r-add').onclick = async () => {
          const ids = await pickExercises();
          ids.forEach(exId => { const e = EX_BY_ID[exId]; draft.items.push({ ex: exId, sets: e.sets, reps: e.track === 'cardio' ? `${e.duration} min` : e.reps, rest: e.rest }); });
          draw();
        };
        b.querySelector('#r-save').onclick = () => {
          if (!draft.items.length) return toast('Add at least one exercise', { icon: '⚠️' });
          draft.name = draft.name.trim() || 'My Workout';
          if (existing) Object.assign(existing, draft); else s.customRoutines.push(draft);
          store.save();
          toast('Routine saved', { icon: '✅' });
          close();
          window.fsRefresh();
        };
        b.querySelector('#r-del')?.addEventListener('click', async () => {
          if (await confirmDialog(`Delete "${existing.name}"?`, { ok: 'Delete', danger: true })) {
            s.customRoutines = s.customRoutines.filter(r => r.id !== existing.id);
            store.save(); close(); window.fsRefresh();
          }
        });
      };
      draw();
    },
  });
}

/** Multi-select exercise picker. Resolves with an array of exercise ids. */
export function pickExercises({ multi = true } = {}) {
  const chosen = new Set();
  let q = '', muscle = 'all';
  return sheet({
    title: 'Add exercises',
    full: true,
    render(b, close) {
      b.innerHTML = `
        <div class="search-box"><input type="search" id="px-q" placeholder="Search exercises…"></div>
        <div class="chips scroll-x">${['all', ...Object.keys(MUSCLES)].filter(m => m === 'all' || EXERCISES.some(e => e.muscle === m)).map(m => `<button class="chip ${m === 'all' ? 'on' : ''}" data-m="${m}">${m === 'all' ? 'All' : MUSCLES[m]}</button>`).join('')}</div>
        <div id="px-list" class="px-list"></div>
        <div class="sticky-bottom"><button class="btn primary block" id="px-done">Add selected</button></div>`;
      const list = b.querySelector('#px-list');
      const btn = b.querySelector('#px-done');
      const draw = () => {
        const qq = q.toLowerCase();
        list.innerHTML = EXERCISES.filter(e => (muscle === 'all' || e.muscle === muscle) && (!qq || e.name.toLowerCase().includes(qq))).map(e => `
          <label class="px-item ${chosen.has(e.id) ? 'on' : ''}"><input type="${multi ? 'checkbox' : 'radio'}" name="px" value="${e.id}" ${chosen.has(e.id) ? 'checked' : ''}>
          <span class="grow"><b>${esc(e.name)}</b><br><small class="muted">${MUSCLES[e.muscle]} · ${EQUIPMENT[e.equipment] || ''}</small></span></label>`).join('');
        list.querySelectorAll('input').forEach(inp => inp.onchange = () => {
          if (!multi) chosen.clear();
          inp.checked ? chosen.add(inp.value) : chosen.delete(inp.value);
          inp.closest('label').classList.toggle('on', inp.checked);
          btn.textContent = chosen.size ? `Add ${chosen.size} exercise${chosen.size > 1 ? 's' : ''}` : 'Add selected';
          if (!multi && chosen.size) close([...chosen]);
        });
      };
      b.querySelector('#px-q').oninput = e => { q = e.target.value; draw(); };
      b.querySelectorAll('[data-m]').forEach(c => c.onclick = () => { muscle = c.dataset.m; b.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === c)); draw(); });
      btn.onclick = () => close([...chosen]);
      draw();
    },
  }).then(v => v || []);
}

// ─────────────────────────── HISTORY ───────────────────────────
function renderHistory(body) {
  const s = store.get();
  const ws = [...s.workouts].sort((a, b) => b.start - a.start);
  if (!ws.length) {
    body.innerHTML = emptyState('🕓', 'No workouts yet', 'Finish your first workout and it will show up here with every set, rep and personal record.', '<button class="btn primary" data-go="workout?new=1">Start a workout</button>');
    body.querySelector('[data-go]').onclick = () => go('workout?new=1');
    return;
  }
  const totalMin = ws.reduce((a, x) => a + (x.durationMin || 0), 0);
  body.innerHTML = `
    <div class="stats-grid">
      <div class="card stat"><b>${ws.length}</b><small>workouts</small></div>
      <div class="card stat"><b>${fmtMinutes(totalMin)}</b><small>total time</small></div>
      <div class="card stat"><b>${fmtNum(ws.reduce((a, x) => a + (x.prs?.length || 0), 0))}</b><small>PRs</small></div>
    </div>
    ${ws.map(x => `
      <button class="card hist-card" data-id="${x.id}">
        <div class="row between"><b>${esc(x.name)}</b><span class="muted small">${friendlyDay(x.date)}</span></div>
        <div class="row gap wrap meta-row small">
          <span class="pill">⏱ ${fmtMinutes(x.durationMin)}</span>
          <span class="pill">✅ ${x.setsDone} sets</span>
          ${x.volume ? `<span class="pill">🏗 ${fmtNum(w(x.volume, x.unit))} ${unit()}</span>` : ''}
          ${x.calories ? `<span class="pill">🔥 ~${x.calories} kcal</span>` : ''}
          ${x.prs?.length ? `<span class="pill gold">🏆 ${x.prs.length} PR</span>` : ''}
        </div>
      </button>`).join('')}`;
  body.querySelectorAll('[data-id]').forEach(b => b.onclick = () => showWorkout(b.dataset.id));
}

export function showWorkout(id) {
  const s = store.get();
  const wk = s.workouts.find(x => x.id === id);
  if (!wk) return;
  sheet({
    title: wk.name,
    full: true,
    render(b, close) {
      b.innerHTML = `
        <p class="muted">${fmtDate(wk.date, { weekday: 'long', month: 'long', day: 'numeric' })} · ${new Date(wk.start).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</p>
        <div class="stats-grid">
          <div class="card stat"><b>${fmtMinutes(wk.durationMin)}</b><small>duration</small></div>
          <div class="card stat"><b>${wk.setsDone}</b><small>sets</small></div>
          <div class="card stat"><b>${fmtNum(w(wk.volume, wk.unit))}</b><small>${unit()} lifted</small></div>
        </div>
        ${wk.exercises.map(x => {
          const e = EX_BY_ID[x.exId];
          if (!e) return '';
          const done = x.sets.filter(st => st.done);
          return `<div class="card">
            <div class="row between"><b>${esc(e.name)}</b>${wk.prs?.includes(x.exId) ? '<span class="pill gold">🏆 PR</span>' : ''}</div>
            ${done.length ? `<table class="set-table read"><tr><th>Set</th><th>${e.track === 'weight' ? unit() : ''}</th><th>${e.track === 'time' ? 'Sec' : e.track === 'cardio' ? 'Min' : 'Reps'}</th></tr>
            ${done.map((st, i) => `<tr><td>${i + 1}</td><td>${e.track === 'weight' ? fmtNum(w(st.weight, wk.unit), 1) : e.track === 'cardio' && st.distance ? `${st.distance} dist` : ''}</td><td>${st.reps ?? ''}</td></tr>`).join('')}</table>` : '<p class="muted small">Skipped</p>'}
          </div>`;
        }).join('')}
        ${wk.notes ? `<div class="card"><b>Notes</b><p>${esc(wk.notes)}</p></div>` : ''}
        <button class="btn danger ghost block" id="del-wk">Delete workout</button>`;
      b.querySelector('#del-wk').onclick = async () => {
        if (await confirmDialog('Delete this workout? Your streak and stats will be recalculated.', { ok: 'Delete', danger: true })) {
          s.workouts = s.workouts.filter(x => x.id !== id);
          store.save(); close(); window.fsRefresh();
        }
      };
    },
  });
}
