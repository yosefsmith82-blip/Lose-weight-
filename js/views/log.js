// Body log: weight, steps, resting heart rate, sleep, bathroom (#1 / #2), mood, notes.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { sheet, toast, unit, w, dateNav, bindDateNav } from '../ui.js';
import { lineChart, barChart } from '../charts.js';
import { esc, fmtNum, dateKey, lastNDays, num, avg } from '../utils.js';

let viewDate = dateKey();

const BRISTOL = [
  { t: 1, label: 'Hard lumps', hint: 'Constipated — more water & fiber' },
  { t: 2, label: 'Lumpy sausage', hint: 'Slightly constipated' },
  { t: 3, label: 'Cracked sausage', hint: 'Normal' },
  { t: 4, label: 'Smooth & soft', hint: 'Ideal' },
  { t: 5, label: 'Soft blobs', hint: 'Lacking fiber' },
  { t: 6, label: 'Mushy', hint: 'Mild diarrhea' },
  { t: 7, label: 'Watery', hint: 'Diarrhea — hydrate!' },
];

const MOODS = ['😫', '😕', '😐', '🙂', '😄'];
const ENERGY = ['🪫', '😴', '⚡', '⚡⚡', '🚀'];

export function render(el, { query } = { query: new URLSearchParams() }) {
  if (query?.get('date')) { viewDate = query.get('date'); history.replaceState(null, '', '#/log'); }
  if (viewDate > dateKey()) viewDate = dateKey();
  const p = store.profile();
  const d = store.day(viewDate, false) || store.emptyDay();
  const u = unit();
  const prevWeight = store.latestWeight(viewDate);
  const week = lastNDays(7, viewDate);
  const stepsWeek = week.map(k => ({ key: k, value: store.peekDay(k)?.steps || 0 }));
  const sleepHours = d.sleep?.hours;
  const rhrSeries = lastNDays(30, viewDate).map(k => ({ key: k, value: store.peekDay(k)?.rhr })).filter(x => x.value);
  const bathroomToday = (d.bathroom?.log || []);

  el.innerHTML = `
    <header class="topbar"><h1 class="h-title">Body log</h1><div class="row gap-s"><button class="btn small ghost" onclick="fsGo('calendar')">📅</button><button class="btn small ghost" onclick="fsGo('progress')">📈 Charts</button></div></header>
    ${dateNav(viewDate)}
    <p class="muted small center" style="margin-top:-4px">Everything saves automatically. 🔒 Private — friends only ever see your steps.</p>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--accent-soft)">⚖️</span><h3>Weight</h3>
        ${d.weight ? '<span class="pill accent">Logged</span>' : ''}</div>
      <div class="row gap">
        <div class="input-unit grow big-input"><input type="number" inputmode="decimal" step="0.1" id="weight" value="${d.weight != null ? Math.round(w(d.weight, d.weightUnit) * 10) / 10 : ''}" placeholder="${prevWeight ? Math.round(w(prevWeight.value, prevWeight.unit) * 10) / 10 : '0.0'}"><em>${u}</em></div>
      </div>
      <div class="row gap" style="margin-top:8px">
        <label class="field grow mini"><span>Body fat %</span><input type="number" inputmode="decimal" step="0.1" id="bodyFat" value="${d.bodyFat ?? ''}" placeholder="opt."></label>
        <label class="field grow mini"><span>Waist (${u === 'kg' ? 'cm' : 'in'})</span><input type="number" inputmode="decimal" step="0.1" id="waist" value="${d.waist ?? ''}" placeholder="opt."></label>
      </div>
      <p class="muted small">Tip: weigh in every morning after the bathroom, before eating. Watch the weekly trend, not daily swings.</p>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--blue-soft)">👟</span><h3>Steps</h3>
        <span class="muted small">Goal ${fmtNum(p.stepGoal)}</span></div>
      <div class="input-unit big-input"><input type="number" inputmode="numeric" id="steps" value="${d.steps ?? ''}" placeholder="0"><em>steps</em></div>
      <div class="progress thick" style="margin-top:10px"><div style="width:${Math.min(100, ((d.steps || 0) / p.stepGoal) * 100)}%;background:var(--blue)"></div></div>
      <div class="row gap-s wrap" style="margin-top:8px">${[1000, 2500, 5000].map(n => `<button class="chip" data-add-steps="${n}">+${fmtNum(n)}</button>`).join('')}</div>
      ${barChart(stepsWeek, { height: 110, goal: p.stepGoal, color: 'var(--blue)', labelFn: k => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(k + 'T12:00').getDay()] })}
      <p class="muted small">Copy today's number from your phone's Health / Fitness app or watch.</p>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--red-soft)">❤️</span><h3>Resting heart rate</h3></div>
      <div class="input-unit big-input"><input type="number" inputmode="numeric" id="rhr" value="${d.rhr ?? ''}" placeholder="0"><em>bpm</em></div>
      ${rhrLabel(d.rhr)}
      ${rhrSeries.length >= 2 ? lineChart(rhrSeries, { height: 110, color: 'var(--red)', unit: 'bpm' }) : ''}
      <p class="muted small">Measure right after waking up, before getting out of bed. A falling resting HR means your fitness is improving.</p>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--purple-soft)">😴</span><h3>Sleep</h3>
        ${sleepHours ? `<span class="pill ${sleepHours >= p.sleepGoal ? 'accent' : ''}">${fmtNum(sleepHours, 1)} h</span>` : ''}</div>
      <div class="row gap">
        <label class="field grow mini"><span>Bedtime</span><input type="time" id="bed" value="${esc(d.sleep?.bed || '')}"></label>
        <label class="field grow mini"><span>Wake up</span><input type="time" id="wake" value="${esc(d.sleep?.wake || '')}"></label>
      </div>
      <div class="input-unit big-input" style="margin-top:8px"><input type="number" inputmode="decimal" step="0.25" id="sleepHours" value="${sleepHours ?? ''}" placeholder="0"><em>hours</em></div>
      <div class="field"><span>Sleep quality</span>
        <div class="stars" id="sleepQ">${[1, 2, 3, 4, 5].map(i => `<button data-q="${i}" class="${(d.sleep?.quality || 0) >= i ? 'on' : ''}" aria-label="${i} stars">★</button>`).join('')}</div></div>
      <p class="muted small">Sleep is when fat loss and muscle growth happen. Aim for ${p.sleepGoal}+ hours. This counts for the night ending this morning.</p>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--gold-soft)">🚽</span><h3>Bathroom</h3></div>
      <div class="bathroom-grid">
        <div class="counter">
          <div class="counter-label">💧 Number 1</div>
          <div class="counter-row"><button class="round" data-bath="n1" data-d="-1" aria-label="minus">−</button><b id="n1">${d.bathroom?.n1 || 0}</b><button class="round plus" data-bath="n1" data-d="1" aria-label="plus">+</button></div>
        </div>
        <div class="counter">
          <div class="counter-label">💩 Number 2</div>
          <div class="counter-row"><button class="round" data-bath="n2" data-d="-1" aria-label="minus">−</button><b id="n2">${d.bathroom?.n2 || 0}</b><button class="round plus" data-bath="n2" data-d="1" aria-label="plus">+</button></div>
        </div>
      </div>
      ${bathroomToday.length ? `<div class="bath-log">${bathroomToday.slice().reverse().map((b, i) => `<div class="bath-item"><span>${b.type === 'n1' ? '💧' : '💩'}</span><span>${esc(b.time)}</span>${b.bristol ? `<span class="muted small">Type ${b.bristol} · ${esc(BRISTOL[b.bristol - 1].label)}</span>` : ''}${b.color ? `<span class="muted small">${esc(b.color)}</span>` : ''}<button class="icon-btn tiny-x" data-rm-bath="${bathroomToday.length - 1 - i}" aria-label="Remove">✕</button></div>`).join('')}</div>` : ''}
      <p class="muted small">Tap + for a 💩 to optionally record the type (Bristol scale) — useful for spotting how diet changes affect digestion. Pale yellow 💧 = well hydrated.</p>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--cyan-soft)">💧</span><h3>Water</h3><span class="muted small">${d.water}/${p.waterGoal} glasses</span></div>
      <div class="counter-row center"><button class="round" id="water-minus">−</button><b class="xl">${d.water}</b><button class="round plus" id="water-plus">+</button></div>
    </section>

    <section class="card log-card">
      <div class="log-head"><span class="log-icon" style="background:var(--surface-3)">🧠</span><h3>Mood & energy</h3></div>
      <div class="field"><span>Mood</span><div class="emoji-pick" id="mood">${MOODS.map((m, i) => `<button data-v="${i + 1}" class="${d.mood === i + 1 ? 'on' : ''}">${m}</button>`).join('')}</div></div>
      <div class="field"><span>Energy</span><div class="emoji-pick" id="energy">${ENERGY.map((m, i) => `<button data-v="${i + 1}" class="${d.energy === i + 1 ? 'on' : ''}">${m}</button>`).join('')}</div></div>
      <label class="field"><span>Notes</span><textarea id="notes" rows="3" placeholder="Anything worth remembering about today…">${esc(d.notes || '')}</textarea></label>
      <label class="toggle-row"><input type="checkbox" id="restDay" ${d.restDay ? 'checked' : ''}><span>😴 Planned rest day</span></label>
    </section>

    <section class="card">
      <h3>This week at a glance</h3>
      <div class="stats-grid">
        <div class="stat"><b>${fmtNum(avg(week.map(k => store.peekDay(k)?.steps).filter(Boolean)) || 0)}</b><small>avg steps</small></div>
        <div class="stat"><b>${fmtNum(avg(week.map(k => store.peekDay(k)?.sleep?.hours).filter(Boolean)) || 0, 1)}</b><small>avg sleep h</small></div>
        <div class="stat"><b>${fmtNum(avg(week.map(k => store.peekDay(k)?.rhr).filter(Boolean)) || 0)}</b><small>avg RHR</small></div>
      </div>
    </section>
  `;

  bindDateNav(el, viewDate, k => { viewDate = k; window.fsRefresh(); });

  const save = (fn, xpKey, xp, reason) => {
    store.updateDay(viewDate, fn);
    if (xpKey) gamify.awardXP(xp, reason, `${xpKey}:${viewDate}`);
    window.fsAfterLog();
  };

  // Numeric fields: save on change (blur / enter), not every keystroke.
  const numField = (id, apply, xp) => {
    const inp = el.querySelector('#' + id);
    inp.addEventListener('change', () => {
      const v = num(inp.value);
      save(dd => apply(dd, v), v != null && xp ? id : null, xp, xp ? `Logged ${id}` : '');
      if (v != null) toast('Saved', { icon: '✅', ms: 1200 });
      if (id === 'weight' || id === 'steps') window.fsRefresh();
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  };
  numField('weight', (dd, v) => { dd.weight = v; dd.weightUnit = v != null ? u : null; }, 10);
  numField('bodyFat', (dd, v) => { dd.bodyFat = v; });
  numField('waist', (dd, v) => { dd.waist = v; });
  numField('steps', (dd, v) => { dd.steps = v != null ? Math.round(v) : null; }, 10);
  numField('rhr', (dd, v) => { dd.rhr = v != null ? Math.round(v) : null; }, 5);
  numField('sleepHours', (dd, v) => { dd.sleep.hours = v; }, 5);

  el.querySelectorAll('[data-add-steps]').forEach(b => b.onclick = () => {
    save(dd => { dd.steps = (dd.steps || 0) + Number(b.dataset.addSteps); }, 'steps', 10, 'Logged steps');
    window.fsRefresh();
  });

  const timeChange = () => {
    const bed = el.querySelector('#bed').value, wake = el.querySelector('#wake').value;
    save(dd => {
      dd.sleep.bed = bed; dd.sleep.wake = wake;
      if (bed && wake) {
        const [bh, bm] = bed.split(':').map(Number), [wh, wm] = wake.split(':').map(Number);
        let mins = (wh * 60 + wm) - (bh * 60 + bm);
        if (mins <= 0) mins += 1440;
        dd.sleep.hours = Math.round((mins / 60) * 4) / 4;
      }
    }, bed && wake ? 'sleepHours' : null, 5, 'Logged sleep');
    if (bed && wake) window.fsRefresh();
  };
  el.querySelector('#bed').addEventListener('change', timeChange);
  el.querySelector('#wake').addEventListener('change', timeChange);
  el.querySelectorAll('#sleepQ [data-q]').forEach(b => b.onclick = () => {
    save(dd => { dd.sleep.quality = Number(b.dataset.q); });
    el.querySelectorAll('#sleepQ [data-q]').forEach(x => x.classList.toggle('on', Number(x.dataset.q) <= Number(b.dataset.q)));
  });

  el.querySelectorAll('[data-bath]').forEach(b => b.onclick = async () => {
    const type = b.dataset.bath;
    const delta = Number(b.dataset.d);
    if (delta > 0) {
      const time = new Date().toTimeString().slice(0, 5);
      let entry = { type, time };
      if (type === 'n2') {
        const extra = await bristolPicker();
        if (extra === undefined) return; // closed sheet → cancel
        entry = { ...entry, ...extra };
      }
      save(dd => { dd.bathroom[type] = (dd.bathroom[type] || 0) + 1; dd.bathroom.log.push(entry); }, `bath-${type}`, 2, 'Logged bathroom');
    } else {
      save(dd => {
        if ((dd.bathroom[type] || 0) <= 0) return;
        dd.bathroom[type]--;
        const idx = dd.bathroom.log.map(x => x.type).lastIndexOf(type);
        if (idx >= 0) dd.bathroom.log.splice(idx, 1);
      });
    }
    window.fsRefresh();
  });
  el.querySelectorAll('[data-rm-bath]').forEach(b => b.onclick = () => {
    save(dd => {
      const [entry] = dd.bathroom.log.splice(Number(b.dataset.rmBath), 1);
      if (entry) dd.bathroom[entry.type] = Math.max(0, (dd.bathroom[entry.type] || 0) - 1);
    });
    window.fsRefresh();
  });

  el.querySelector('#water-plus').onclick = () => { save(dd => { dd.water++; }); window.fsRefresh(); };
  el.querySelector('#water-minus').onclick = () => { save(dd => { dd.water = Math.max(0, dd.water - 1); }); window.fsRefresh(); };

  ['mood', 'energy'].forEach(k => el.querySelectorAll(`#${k} [data-v]`).forEach(b => b.onclick = () => {
    const v = Number(b.dataset.v);
    save(dd => { dd[k] = dd[k] === v ? null : v; });
    el.querySelectorAll(`#${k} [data-v]`).forEach(x => x.classList.toggle('on', x === b && store.peekDay(viewDate)[k] === v));
  }));
  el.querySelector('#notes').addEventListener('change', e => save(dd => { dd.notes = e.target.value; }));
  el.querySelector('#restDay').addEventListener('change', e => save(dd => { dd.restDay = e.target.checked; }));
}

function rhrLabel(v) {
  if (!v) return '';
  let t = 'Average', c = '';
  if (v < 50) { t = 'Athlete level'; c = 'accent'; }
  else if (v < 60) { t = 'Excellent'; c = 'accent'; }
  else if (v < 70) { t = 'Good'; c = 'accent'; }
  else if (v < 80) { t = 'Average'; }
  else { t = 'Above average — cardio will help'; c = 'warn'; }
  return `<div style="margin-top:8px"><span class="pill ${c}">${t}</span></div>`;
}

function bristolPicker() {
  return sheet({
    title: 'Number 2 details (optional)',
    render(b, close) {
      b.innerHTML = `
        <p class="muted small" style="margin-top:0">Bristol stool scale — pick the closest match, or skip.</p>
        <div class="bristol">${BRISTOL.map(x => `<button data-t="${x.t}"><b>Type ${x.t}</b><span>${x.label}</span><small class="muted">${x.hint}</small></button>`).join('')}</div>
        <button class="btn ghost block" id="skip" style="margin-top:10px">Skip — just count it</button>`;
      b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => close({ bristol: Number(x.dataset.t) }));
      b.querySelector('#skip').onclick = () => close({});
    },
  });
}
