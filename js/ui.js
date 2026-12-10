// UI primitives: toasts, bottom sheets, confirm dialogs, confetti, unit display.

import * as store from './store.js';
import { $, esc, fromKg, toKg, fmtNum, dateKey, addDays, friendlyDay } from './utils.js';

export function toast(msg, { icon = '', type = '', ms = 2600 } = {}) {
  const host = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${icon ? `<span class="toast-icon">${icon}</span>` : ''}<span>${esc(msg)}</span>`;
  host.appendChild(el);
  while (host.children.length > 3) host.firstElementChild.remove();
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, ms);
}

/**
 * Bottom sheet. `render(body, close)` fills the body. Returns a promise resolved on close with the value passed to close().
 */
export function sheet({ title = '', render, full = false, onClose }) {
  return new Promise(resolve => {
    const back = document.createElement('div');
    back.className = 'sheet-backdrop';
    back.innerHTML = `<div class="sheet ${full ? 'full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-grab"></div>
      <div class="sheet-head"><h2>${esc(title)}</h2><button class="icon-btn sheet-close" aria-label="Close">✕</button></div>
      <div class="sheet-body"></div></div>`;
    document.body.appendChild(back);
    document.body.classList.add('no-scroll');
    const body = back.querySelector('.sheet-body');
    let closed = false;
    const close = (val) => {
      if (closed) return;
      closed = true;
      back.classList.remove('open');
      onClose?.(val);
      setTimeout(() => {
        back.remove();
        if (!document.querySelector('.sheet-backdrop')) document.body.classList.remove('no-scroll');
      }, 250);
      resolve(val);
    };
    back.addEventListener('click', e => { if (e.target === back) close(); });
    back.querySelector('.sheet-close').onclick = () => close();
    render(body, close);
    requestAnimationFrame(() => back.classList.add('open'));
  });
}

export function confirmDialog(message, { ok = 'OK', cancel = 'Cancel', danger = false, title = 'Are you sure?' } = {}) {
  return sheet({
    title,
    render(body, close) {
      body.innerHTML = `<p class="muted" style="margin:0 0 18px">${esc(message)}</p>
        <div class="row gap"><button class="btn ghost grow" data-x="no">${esc(cancel)}</button>
        <button class="btn ${danger ? 'danger' : 'primary'} grow" data-x="yes">${esc(ok)}</button></div>`;
      body.querySelector('[data-x=no]').onclick = () => close(false);
      body.querySelector('[data-x=yes]').onclick = () => close(true);
    },
  }).then(v => !!v);
}

export function promptNumber({ title, label, value = '', unit = '', step = 'any', min = 0, placeholder = '' }) {
  return sheet({
    title,
    render(body, close) {
      body.innerHTML = `<label class="field"><span>${esc(label)}</span>
        <div class="input-unit"><input type="number" inputmode="decimal" step="${step}" min="${min}" value="${esc(value ?? '')}" placeholder="${esc(placeholder)}" autofocus><em>${esc(unit)}</em></div></label>
        <button class="btn primary block" style="margin-top:16px">Save</button>`;
      const input = body.querySelector('input');
      setTimeout(() => input.focus(), 250);
      const done = () => close(input.value === '' ? null : Number(input.value));
      body.querySelector('button').onclick = done;
      input.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    },
  });
}

// ───────────── Celebration ─────────────
export function confetti(count = 90) {
  const host = document.createElement('div');
  host.className = 'confetti';
  const colors = ['#58cc02', '#ffc800', '#ff4b4b', '#1cb0f6', '#ce82ff', '#ff9600'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.4 + 's';
    p.style.animationDuration = 1.6 + Math.random() * 1.4 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    p.style.width = 6 + Math.random() * 6 + 'px';
    p.style.height = 8 + Math.random() * 8 + 'px';
    host.appendChild(p);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 3500);
}

export function celebrate({ icon = '🎉', title, subtitle = '', xp = 0, button = 'Continue' }) {
  confetti();
  return sheet({
    title: '',
    render(body, close) {
      body.innerHTML = `<div class="celebrate">
        <div class="celebrate-icon">${icon}</div>
        <h2>${esc(title)}</h2>
        ${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ''}
        ${xp ? `<div class="xp-pill big">+${xp} XP</div>` : ''}
        <button class="btn primary block" style="margin-top:20px">${esc(button)}</button></div>`;
      body.querySelector('button').onclick = () => close(true);
    },
  });
}

// ───────────── Units ─────────────
export function unit() { return store.profile().units; }

/** Convert a stored weight (value, storedUnit) to the user's current unit. */
export function w(value, storedUnit) {
  if (value === null || value === undefined) return null;
  const u = unit();
  if (!storedUnit || storedUnit === u) return value;
  return fromKg(toKg(value, storedUnit), u);
}

export function wFmt(value, storedUnit, digits = 1) {
  const v = w(value, storedUnit);
  return v === null ? '–' : `${fmtNum(v, digits)} ${unit()}`;
}

export function heightDisplay(cm) {
  if (!cm) return '–';
  if (unit() === 'kg') return `${Math.round(cm)} cm`;
  const inches = cm / 2.54;
  return `${Math.floor(inches / 12)}′${Math.round(inches % 12)}″`;
}

export function emptyState(icon, title, text, actionHtml = '') {
  return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>${actionHtml}</div>`;
}

// ───────────── Date navigator ─────────────
export function dateNav(key, { maxFuture = 0 } = {}) {
  const max = addDays(dateKey(), maxFuture);
  return `<div class="date-nav">
    <button class="icon-btn" data-dn="-1" aria-label="Previous day">‹</button>
    <button class="date-label ${key > dateKey() ? 'future' : ''}" data-dn="0">${key > dateKey() ? '📅 ' : ''}${esc(friendlyDay(key))}</button>
    <button class="icon-btn" data-dn="1" ${key >= max ? 'disabled' : ''} aria-label="Next day">›</button>
  </div>`;
}

export function bindDateNav(el, key, onChange, { maxFuture = 0 } = {}) {
  const max = addDays(dateKey(), maxFuture);
  el.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => {
    const n = Number(b.dataset.dn);
    if (n === 0) { if (key !== dateKey()) onChange(dateKey()); return; }
    const next = addDays(key, n);
    if (next <= max) onChange(next);
  });
}

// ───────────── Multi-day picker (log food for today, tomorrow, Thursday…) ─────────────
function chipLabel(k) {
  const t = dateKey();
  if (k === t) return 'Today';
  if (k === addDays(t, 1)) return 'Tomorrow';
  if (k === addDays(t, -1)) return 'Yesterday';
  return new Date(k + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'numeric', day: 'numeric' });
}

/** Chips for today + the next 13 days (plus `initial` if it's in the past). Returns HTML. */
export function dayChipsHTML(id, initial) {
  const t = dateKey();
  const keys = Array.from({ length: 14 }, (_, i) => addDays(t, i));
  if (initial < t) keys.unshift(initial);
  return `<div class="field"><span>Which day(s)? <em class="muted" style="text-transform:none;font-style:normal">— tap more than one to plan ahead</em></span>
    <div class="chips scroll-x day-chips" id="${id}">${keys.map(k => `<button type="button" class="chip ${k === initial ? 'on' : ''}" data-day="${k}">${esc(chipLabel(k))}</button>`).join('')}</div></div>`;
}

/** Wire up chips; returns a function giving the selected date keys (sorted). */
export function bindDayChips(root, id) {
  const wrap = root.querySelector('#' + id);
  wrap.querySelectorAll('[data-day]').forEach(c => c.onclick = () => {
    c.classList.toggle('on');
    if (!wrap.querySelector('.on')) c.classList.add('on'); // always keep at least one day
  });
  return () => [...wrap.querySelectorAll('.on')].map(c => c.dataset.day).sort();
}

export function daysLabel(keys) {
  const names = keys.map(chipLabel);
  return names.length <= 2 ? names.join(' & ') : `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}
