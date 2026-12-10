// Live workout session: log weight × reps for every set, rest timer, PR detection.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { go } from '../app.js';
import { PROGRAM_BY_ID, resolveItem } from '../data/programs.js';
import { EX_BY_ID, MET } from '../data/exercises.js';
import { nextWorkout } from './home.js';
import { showExercise, pickExercises } from './train.js';
import { sheet, toast, confirmDialog, celebrate, unit, w } from '../ui.js';
import { workoutCalories } from '../nutrition.js';
import { esc, fmtDuration, fmtNum, dateKey, uid, e1rm, toKg, beep, vibrate } from '../utils.js';

let timer = 0;
let root = null;

export function unmount() {
  clearInterval(timer);
  timer = 0;
  root = null;
}

function firstNum(reps) {
  const m = String(reps).match(/\d+/);
  return m ? Number(m[0]) : null;
}

/** Find the most recent completed sets for an exercise (converted to the current unit). */
function lastPerformance(exId) {
  const s = store.get();
  const ws = [...s.workouts].sort((a, b) => b.start - a.start);
  for (const wk of ws) {
    const ex = wk.exercises.find(x => x.exId === exId);
    const done = ex?.sets.filter(st => st.done);
    if (done?.length) return done.map(st => ({ ...st, weight: st.weight != null ? Math.round(w(st.weight, wk.unit) * 10) / 10 : null }));
  }
  return null;
}

function buildExercise(item) {
  const r = resolveItem(item);
  if (!r) return null;
  const last = lastPerformance(r.ex.id);
  const n = r.ex.track === 'cardio' ? 1 : (r.sets || 3);
  const sets = Array.from({ length: n }, (_, i) => {
    const prev = last?.[i] || last?.[last.length - 1];
    if (r.ex.track === 'cardio') return { reps: r.duration, distance: null, done: false };
    if (r.ex.track === 'time') return { reps: prev?.reps ?? (firstNum(r.reps) || 30), done: false };
    if (r.ex.track === 'reps') return { reps: prev?.reps ?? firstNum(r.reps), done: false };
    return { weight: prev?.weight ?? null, reps: prev?.reps ?? firstNum(r.reps), done: false };
  });
  return { exId: r.ex.id, target: { sets: r.sets, reps: String(r.reps), rest: store.profile().restSeconds || r.rest }, sets, last };
}

function createWorkout(query) {
  const s = store.get();
  let name, items = [], programId = null, dayIndex = null, customId = null;
  if (query.get('empty')) {
    name = 'Quick Workout';
  } else if (query.get('custom')) {
    const r = s.customRoutines.find(x => x.id === query.get('custom'));
    if (!r) return null;
    name = r.name; items = r.items; customId = r.id;
  } else if (query.get('program')) {
    const prog = PROGRAM_BY_ID[query.get('program')];
    const day = prog?.days[Number(query.get('day')) || 0];
    if (!day) return null;
    name = day.name; items = day.items; programId = prog.id; dayIndex = Number(query.get('day')) || 0;
  } else {
    const nw = nextWorkout();
    name = nw.day.name; items = nw.day.items; programId = nw.program.id; dayIndex = nw.index;
  }
  return {
    id: uid('w_'),
    name, programId, dayIndex, customId,
    start: Date.now(),
    date: dateKey(),
    unit: unit(),
    exercises: items.map(buildExercise).filter(Boolean),
    notes: '',
    restEnd: null,
    restTotal: 0,
  };
}

export function render(el, { query }) {
  const s = store.get();
  root = el;
  if (query.get('new')) {
    if (s.activeWorkout) {
      toast('Resuming your workout in progress', { icon: '▶' });
    } else {
      const wk = createWorkout(query);
      if (!wk) { toast('Could not start that workout', { type: 'error' }); go('train'); return; }
      s.activeWorkout = wk;
      store.save();
    }
    history.replaceState(null, '', '#/workout');
  }
  if (!s.activeWorkout) { go('train'); return; }
  draw();
  clearInterval(timer);
  timer = setInterval(tick, 250);
  tick();
}

function aw() { return store.get().activeWorkout; }

function draw() {
  const el = root;
  const wk = aw();
  if (!el || !wk) return;
  const doneSets = wk.exercises.reduce((a, x) => a + x.sets.filter(st => st.done).length, 0);
  const totalSets = wk.exercises.reduce((a, x) => a + x.sets.length, 0);
  el.innerHTML = `
    <header class="session-bar">
      <button class="icon-btn" id="minimize" aria-label="Minimize">⌄</button>
      <div class="session-title">
        <div class="session-name">${esc(wk.name)}</div>
        <div class="session-time" id="elapsed">0:00</div>
      </div>
      <button class="btn primary small" id="finish">Finish</button>
    </header>
    <div class="session-progress"><div style="width:${totalSets ? (doneSets / totalSets) * 100 : 0}%"></div></div>
    <div class="muted small center" style="margin:6px 0 12px">${doneSets}/${totalSets} sets done · weights in ${unit()}</div>

    <div id="ex-wrap">
      ${wk.exercises.map((x, xi) => exerciseCard(x, xi, wk)).join('')}
    </div>

    <button class="btn ghost block" id="add-ex">+ Add exercise</button>
    <label class="field" style="margin-top:14px"><span>Workout notes</span><textarea id="wk-notes" rows="2" placeholder="How did it feel? Energy, pain, gym was busy…">${esc(wk.notes)}</textarea></label>
    <button class="btn danger ghost block" id="discard" style="margin-top:8px">Discard workout</button>
    <div style="height:110px"></div>

    <div class="rest-bar" id="rest-bar" hidden>
      <div class="rest-ring"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="track"/><circle cx="22" cy="22" r="19" class="fill" id="rest-fill"/></svg></div>
      <div class="grow"><div class="small muted">Rest</div><div class="rest-time" id="rest-time">0:00</div></div>
      <button class="btn small ghost" data-rest="-15">−15</button>
      <button class="btn small ghost" data-rest="15">+15</button>
      <button class="btn small primary" id="rest-skip">Skip</button>
    </div>`;
  bind();
}

function exerciseCard(x, xi, wk) {
  const e = EX_BY_ID[x.exId];
  if (!e) return '';
  const allDone = x.sets.length && x.sets.every(st => st.done);
  const header = `
    <div class="ex-head">
      <div class="grow" data-info="${e.id}">
        <div class="ex-name">${esc(e.name)} ${allDone ? '✅' : ''}</div>
        <div class="muted small">${e.track === 'cardio' ? `Target: ${esc(x.target.reps)}` : `Target: ${x.target.sets} × ${esc(x.target.reps)} · rest ${x.target.rest}s`}</div>
        ${x.last ? `<div class="small last-time">Last time: ${x.last.map(st => e.track === 'weight' ? `${fmtNum(st.weight, 1)}×${st.reps}` : e.track === 'cardio' ? `${st.reps} min` : e.track === 'time' ? `${st.reps}s` : st.reps).join(', ')}</div>` : ''}
      </div>
      <a class="video-btn" href="${e.video}" target="_blank" rel="noopener" title="Watch how-to video on YouTube">▶ Video</a>
      <button class="icon-btn" data-ex-menu="${xi}" aria-label="Exercise options">⋯</button>
    </div>`;

  if (e.track === 'cardio') {
    return `<section class="card ex-card ${allDone ? 'done' : ''}" data-xi="${xi}">${header}
      ${x.sets.map((st, si) => `
        <div class="set-row cardio ${st.done ? 'done' : ''}" data-si="${si}">
          <label><small>Minutes</small><input type="number" inputmode="decimal" data-k="reps" value="${st.reps ?? ''}"></label>
          <label><small>Distance</small><input type="number" inputmode="decimal" data-k="distance" value="${st.distance ?? ''}" placeholder="opt."></label>
          <label><small>Calories</small><input type="number" inputmode="numeric" data-k="cal" value="${st.cal ?? ''}" placeholder="opt."></label>
          <button class="check" data-check aria-label="Mark done">✓</button>
        </div>`).join('')}
      <button class="btn small ghost" data-cardio-timer="${xi}">⏱ Start ${x.sets[0]?.reps || 10}-min timer</button>
    </section>`;
  }

  const col2 = e.track === 'weight' ? unit() : '';
  const col3 = e.track === 'time' ? 'Sec' : 'Reps';
  return `<section class="card ex-card ${allDone ? 'done' : ''}" data-xi="${xi}">${header}
    <div class="set-grid head ${e.track}"><span>Set</span><span>Previous</span>${e.track === 'weight' ? `<span>${col2}</span>` : ''}<span>${col3}</span><span>✓</span></div>
    ${x.sets.map((st, si) => {
      const prev = x.last?.[si];
      const prevTxt = prev ? (e.track === 'weight' ? `${fmtNum(prev.weight, 1)}×${prev.reps}` : prev.reps) : '—';
      return `<div class="set-grid set-row ${e.track} ${st.done ? 'done' : ''}" data-si="${si}">
        <span class="set-num">${si + 1}</span>
        <span class="prev muted small" data-copy-prev="${si}">${prevTxt}</span>
        ${e.track === 'weight' ? `<input type="number" inputmode="decimal" step="any" data-k="weight" value="${st.weight ?? ''}" placeholder="${prev?.weight ?? '0'}">` : ''}
        <input type="number" inputmode="numeric" data-k="reps" value="${st.reps ?? ''}" placeholder="${firstNum(x.target.reps) ?? ''}">
        <button class="check" data-check aria-label="Mark set done">✓</button>
      </div>`;
    }).join('')}
    <div class="row gap-s set-actions">
      <button class="btn small ghost" data-add-set="${xi}">+ Add set</button>
      ${x.sets.length > 1 ? `<button class="btn small ghost" data-rm-set="${xi}">− Remove set</button>` : ''}
      ${e.track === 'weight' ? `<button class="btn small ghost" data-plates="${xi}">🧮 Plates</button>` : ''}
    </div>
  </section>`;
}

function bind() {
  const el = root;
  const wk = aw();
  el.querySelector('#minimize').onclick = () => go('home');
  el.querySelector('#finish').onclick = finish;
  el.querySelector('#discard').onclick = async () => {
    if (await confirmDialog('Discard this workout? Nothing will be saved.', { ok: 'Discard', danger: true })) {
      store.get().activeWorkout = null; store.save(); go('train');
    }
  };
  el.querySelector('#wk-notes').oninput = e => { wk.notes = e.target.value; store.save(); };
  el.querySelector('#add-ex').onclick = async () => {
    const ids = await pickExercises();
    ids.forEach(id => { const e = EX_BY_ID[id]; const x = buildExercise({ ex: id, sets: e.sets, reps: e.track === 'cardio' ? `${e.duration} min` : e.reps, rest: e.rest }); if (x) wk.exercises.push(x); });
    store.save(); draw();
  };

  el.querySelectorAll('[data-info]').forEach(n => n.onclick = () => showExercise(n.dataset.info));

  // Inputs: update state in place.
  el.querySelectorAll('.ex-card').forEach(card => {
    const x = wk.exercises[+card.dataset.xi];
    card.querySelectorAll('.set-row').forEach(row => {
      const st = x.sets[+row.dataset.si];
      row.querySelectorAll('input[data-k]').forEach(inp => {
        inp.addEventListener('input', () => { st[inp.dataset.k] = inp.value === '' ? null : Number(inp.value); store.save(); });
        inp.addEventListener('focus', () => inp.select());
      });
      row.querySelector('[data-check]').onclick = () => toggleSet(x, st, row, card);
    });
    card.querySelectorAll('[data-copy-prev]').forEach(p => p.onclick = () => {
      const si = +p.dataset.copyPrev;
      const prev = x.last?.[si];
      if (!prev) return;
      Object.assign(x.sets[si], { weight: prev.weight, reps: prev.reps });
      store.save(); draw();
    });
  });

  el.querySelectorAll('[data-add-set]').forEach(b => b.onclick = () => {
    const x = wk.exercises[+b.dataset.addSet];
    const last = x.sets[x.sets.length - 1] || {};
    x.sets.push({ weight: last.weight ?? null, reps: last.reps ?? null, done: false });
    store.save(); draw();
  });
  el.querySelectorAll('[data-rm-set]').forEach(b => b.onclick = () => {
    const x = wk.exercises[+b.dataset.rmSet];
    if (x.sets.length > 1) x.sets.pop();
    store.save(); draw();
  });
  el.querySelectorAll('[data-plates]').forEach(b => b.onclick = () => plateCalc(wk.exercises[+b.dataset.plates]));
  el.querySelectorAll('[data-ex-menu]').forEach(b => b.onclick = () => exerciseMenu(+b.dataset.exMenu));
  el.querySelectorAll('[data-cardio-timer]').forEach(b => b.onclick = () => {
    const x = wk.exercises[+b.dataset.cardioTimer];
    startRest((x.sets[0]?.reps || 10) * 60, 'Cardio');
  });

  el.querySelectorAll('[data-rest]').forEach(b => b.onclick = () => {
    if (!wk.restEnd) return;
    wk.restEnd += Number(b.dataset.rest) * 1000;
    wk.restTotal = Math.max(5, (wk.restTotal || 0) + Number(b.dataset.rest));
    store.save(); tick();
  });
  el.querySelector('#rest-skip').onclick = () => { wk.restEnd = null; store.save(); tick(); };
}

function toggleSet(x, st, row, card) {
  const e = EX_BY_ID[x.exId];
  if (!st.done) {
    if (e.track === 'weight' && (st.reps == null)) { toast('Enter your reps first', { icon: '✏️' }); return; }
    if ((e.track === 'reps' || e.track === 'time' || e.track === 'cardio') && st.reps == null) { toast('Enter a value first', { icon: '✏️' }); return; }
    if (e.track === 'weight' && st.weight == null) st.weight = 0;
  }
  st.done = !st.done;
  row.classList.toggle('done', st.done);
  const allDone = x.sets.every(s2 => s2.done);
  card.classList.toggle('done', allDone);
  store.save();
  if (st.done) {
    vibrate(40);
    // PR hint
    if (e.track === 'weight' && st.weight && st.reps) {
      const pr = store.get().prs[x.exId];
      const est = toKg(e1rm(st.weight, st.reps), unit());
      const prKg = pr ? toKg(pr.e1rm, pr.unit) : 0;
      if (est > prKg + 0.01 && pr) toast(`New PR pace on ${e.name}! 🏆`, { icon: '⚡' });
    }
    const isLastSet = allDone;
    if (e.track !== 'cardio') startRest(isLastSet ? Math.min(x.target.rest, 90) : x.target.rest, isLastSet ? 'Next exercise' : 'Rest');
    // Update progress header without full redraw.
    updateProgress();
  }
}

function updateProgress() {
  const wk = aw();
  const doneSets = wk.exercises.reduce((a, x) => a + x.sets.filter(st => st.done).length, 0);
  const totalSets = wk.exercises.reduce((a, x) => a + x.sets.length, 0);
  const bar = root?.querySelector('.session-progress > div');
  if (bar) bar.style.width = `${totalSets ? (doneSets / totalSets) * 100 : 0}%`;
  const lbl = root?.querySelector('.session-progress + .muted');
  if (lbl) lbl.textContent = `${doneSets}/${totalSets} sets done · weights in ${unit()}`;
}

function startRest(seconds, label = 'Rest') {
  const wk = aw();
  if (!seconds) return;
  wk.restEnd = Date.now() + seconds * 1000;
  wk.restTotal = seconds;
  wk.restLabel = label;
  wk.restBeeped = false;
  store.save();
  tick();
}

function tick() {
  const wk = aw();
  if (!wk || !root) return;
  const el = root.querySelector('#elapsed');
  if (el) el.textContent = fmtDuration((Date.now() - wk.start) / 1000);
  const bar = root.querySelector('#rest-bar');
  if (!bar) return;
  if (wk.restEnd) {
    const left = (wk.restEnd - Date.now()) / 1000;
    bar.hidden = false;
    root.querySelector('#rest-time').textContent = left > 0 ? fmtDuration(left) : 'Go! 💥';
    bar.querySelector('.small').textContent = wk.restLabel || 'Rest';
    const c = 2 * Math.PI * 19;
    const fill = root.querySelector('#rest-fill');
    fill.style.strokeDasharray = c;
    fill.style.strokeDashoffset = c * (1 - Math.max(0, left) / (wk.restTotal || 1));
    bar.classList.toggle('ending', left <= 5 && left > 0);
    if (left <= 0 && !wk.restBeeped) {
      wk.restBeeped = true;
      if (store.profile().sound) beep(880, 160, 3);
      if (store.profile().vibrate) vibrate([200, 100, 200]);
      store.save();
    }
    if (left < -8) { wk.restEnd = null; store.save(); bar.hidden = true; }
  } else {
    bar.hidden = true;
  }
}

function exerciseMenu(xi) {
  const wk = aw();
  const x = wk.exercises[xi];
  const e = EX_BY_ID[x.exId];
  sheet({
    title: e.name,
    render(b, close) {
      b.innerHTML = `
        <div class="menu-list">
          <button data-a="info">📖 Instructions & tips</button>
          <a href="${e.video}" target="_blank" rel="noopener">▶ Watch how-to video on YouTube</a>
          <button data-a="swap">🔄 Swap exercise</button>
          ${xi > 0 ? '<button data-a="up">↑ Move up</button>' : ''}
          ${xi < wk.exercises.length - 1 ? '<button data-a="down">↓ Move down</button>' : ''}
          <button data-a="rest">⏱ Change rest time (${x.target.rest}s)</button>
          <button data-a="remove" class="danger-text">🗑 Remove exercise</button>
        </div>`;
      b.querySelectorAll('[data-a]').forEach(btn => btn.onclick = async () => {
        const a = btn.dataset.a;
        close();
        if (a === 'info') showExercise(e.id);
        if (a === 'up') { [wk.exercises[xi - 1], wk.exercises[xi]] = [wk.exercises[xi], wk.exercises[xi - 1]]; }
        if (a === 'down') { [wk.exercises[xi + 1], wk.exercises[xi]] = [wk.exercises[xi], wk.exercises[xi + 1]]; }
        if (a === 'remove') wk.exercises.splice(xi, 1);
        if (a === 'swap') {
          const ids = await pickExercises({ multi: false });
          if (ids[0]) { const ne = EX_BY_ID[ids[0]]; const nx = buildExercise({ ex: ids[0], sets: x.target.sets, reps: ne.track === 'cardio' ? `${ne.duration} min` : ne.reps, rest: x.target.rest }); if (nx) wk.exercises[xi] = nx; }
        }
        if (a === 'rest') {
          const opts = [30, 45, 60, 75, 90, 120, 150, 180, 240];
          await sheet({ title: 'Rest time', render(bb, cl) {
            bb.innerHTML = `<div class="chips wrap">${opts.map(o => `<button class="chip ${o === x.target.rest ? 'on' : ''}" data-r="${o}">${o >= 60 ? `${Math.floor(o / 60)}:${String(o % 60).padStart(2, '0')}` : o + 's'}</button>`).join('')}</div>`;
            bb.querySelectorAll('[data-r]').forEach(c => c.onclick = () => { x.target.rest = +c.dataset.r; cl(); });
          } });
        }
        store.save(); draw();
      });
    },
  });
}

function plateCalc(x) {
  const u = unit();
  const bar = u === 'kg' ? 20 : 45;
  const plates = u === 'kg' ? [25, 20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5, 2.5];
  const target = Math.max(...x.sets.map(st => st.weight || 0), bar);
  sheet({
    title: 'Plate calculator',
    render(b) {
      const calc = (t) => {
        let per = (t - bar) / 2;
        const out = [];
        for (const p of plates) { while (per >= p - 1e-9) { out.push(p); per -= p; } }
        return { out, left: Math.round(per * 2 * 100) / 100 };
      };
      const draw2 = (t) => {
        const r = calc(t);
        b.querySelector('#pc-out').innerHTML = t <= bar ? `<p class="muted">Just the empty bar (${bar} ${u}).</p>` : `
          <div class="plates">${r.out.map(p => `<span class="plate p${String(p).replace('.', '_')}">${p}</span>`).join('')}</div>
          <p><b>Each side:</b> ${r.out.join(' + ') || 'nothing'} ${u}</p>
          ${r.left ? `<p class="muted small">${r.left} ${u} can't be made with standard plates.</p>` : ''}`;
      };
      b.innerHTML = `<label class="field"><span>Total weight (${u}), ${bar} ${u} bar</span><input type="number" inputmode="decimal" id="pc-in" value="${target}"></label><div id="pc-out"></div>`;
      b.querySelector('#pc-in').oninput = e => draw2(Number(e.target.value) || 0);
      draw2(target);
    },
  });
}

async function finish() {
  const s = store.get();
  const wk = s.activeWorkout;
  const doneSets = wk.exercises.reduce((a, x) => a + x.sets.filter(st => st.done).length, 0);
  if (!doneSets) {
    const discard = await confirmDialog('You haven\'t checked off any sets. Tap ✓ next to each set you complete. Discard this workout?', { ok: 'Discard', cancel: 'Keep going', danger: true, title: 'No sets completed' });
    if (discard) { s.activeWorkout = null; store.save(); go('train'); }
    return;
  }
  const incomplete = wk.exercises.reduce((a, x) => a + x.sets.filter(st => !st.done).length, 0);
  if (incomplete && !(await confirmDialog(`${incomplete} set${incomplete > 1 ? 's are' : ' is'} not checked off. Finish anyway? Unchecked sets won't be saved.`, { ok: 'Finish workout', cancel: 'Keep going', title: 'Finish workout?' }))) return;

  clearInterval(timer);
  const end = Date.now();
  const durationMin = Math.max(1, Math.round((end - wk.start) / 60000));
  let volume = 0;
  const prs = [];
  const metWeights = [];
  for (const x of wk.exercises) {
    const e = EX_BY_ID[x.exId];
    if (!e) continue;
    const done = x.sets.filter(st => st.done);
    if (!done.length) continue;
    metWeights.push(MET[e.type] || 5);
    if (e.track === 'weight') {
      volume += done.reduce((a, st) => a + (st.weight || 0) * (st.reps || 0), 0);
      const best = done.reduce((b, st) => { const v = e1rm(st.weight || 0, st.reps || 0); return v > b.v ? { v, st } : b; }, { v: 0, st: null });
      if (best.st && best.v > 0) {
        const pr = s.prs[x.exId];
        const bestKg = toKg(best.v, wk.unit);
        if (!pr || bestKg > toKg(pr.e1rm, pr.unit) + 0.01) {
          s.prs[x.exId] = { weight: best.st.weight, reps: best.st.reps, e1rm: Math.round(best.v * 10) / 10, unit: wk.unit, date: wk.date };
          if (pr) prs.push(x.exId); // only count beating a previous record as a PR
        }
      }
    }
  }
  const lw = store.latestWeight();
  const kg = lw ? toKg(lw.value, lw.unit) : 75;
  const met = metWeights.length ? metWeights.reduce((a, b) => a + b, 0) / metWeights.length : 5;
  const cardioCal = wk.exercises.reduce((a, x) => a + x.sets.filter(st => st.done && st.cal).reduce((b, st) => b + st.cal, 0), 0);
  const calories = cardioCal + workoutCalories(met, kg, durationMin);

  const record = {
    id: wk.id, name: wk.name, programId: wk.programId, dayIndex: wk.dayIndex, customId: wk.customId,
    date: dateKey(new Date(wk.start)), start: wk.start, end, durationMin, unit: wk.unit,
    exercises: wk.exercises.map(x => ({ exId: x.exId, target: x.target, sets: x.sets.map(({ weight, reps, done, distance, cal }) => ({ weight, reps, done, distance, cal })) })),
    setsDone: doneSets, volume: Math.round(volume), prs, calories, notes: wk.notes,
  };
  s.workouts.push(record);
  s.activeWorkout = null;
  // Advance program to the next day
  const p = s.profile;
  if (wk.programId && wk.programId === p.programId && wk.dayIndex != null) {
    const prog = PROGRAM_BY_ID[wk.programId];
    p.programDayIndex = (wk.dayIndex + 1) % prog.days.length;
  }
  store.save();

  const streakBefore = gamify.dailyStreak().count;
  const xp = 50 + doneSets * 2 + prs.length * 15 + Math.min(30, Math.floor(durationMin / 2));
  gamify.awardXP(xp, 'Workout complete', `workout:${record.id}`);
  window.fsAfterLog();
  const streak = gamify.dailyStreak().count;
  const weekly = gamify.weeklyStreak();

  await celebrate({
    icon: prs.length ? '🏆' : '💪',
    title: prs.length ? `Workout done + ${prs.length} new PR${prs.length > 1 ? 's' : ''}!` : 'Workout complete!',
    subtitle: `${durationMin} min · ${doneSets} sets${volume ? ` · ${fmtNum(volume)} ${wk.unit} lifted` : ''} · ~${calories} kcal\n🔥 ${streak}-day streak${streak > streakBefore ? ' (+1)' : ''} · ${weekly.thisWeek}/${weekly.target} workouts this week`,
    xp,
    button: 'Awesome',
  });
  go('home');
}
