// Food tab: calories & macros by meal, barcode scanner, food search, custom foods, water.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { FOODS, FOOD_CATEGORIES, MEALS, defaultMeal, foodByBarcode } from '../data/foods.js';
import { foodTotals } from '../nutrition.js';
import { startScan, scanImageFile, lookupBarcode, searchFoods } from '../scanner.js';
import { ring, barChart } from '../charts.js';
import { sheet, toast, emptyState, dateNav, bindDateNav, dayChipsHTML, bindDayChips, daysLabel } from '../ui.js';
import { esc, fmtNum, dateKey, addDays, uid, debounce, lastNDays, num, friendlyDay } from '../utils.js';

const MAX_FUTURE = 14; // days ahead you can plan meals

let viewDate = dateKey();

export function render(el, { query }) {
  if (query.get('date')) { viewDate = query.get('date'); history.replaceState(null, '', '#/food'); }
  if (viewDate > addDays(dateKey(), MAX_FUTURE)) viewDate = dateKey();
  const isFuture = viewDate > dateKey();
  const p = store.profile();
  const d = store.peekDay(viewDate) || store.emptyDay();
  const t = foodTotals(d.foods);
  const left = p.calorieGoal - t.cal;
  const workoutsCal = gamify.workoutsOn(viewDate).reduce((a, w) => a + (w.calories || 0), 0);

  el.innerHTML = `
    <header class="topbar"><h1 class="h-title">Food</h1>
      <div class="row gap-s"><button class="btn small ghost" onclick="fsGo('calendar')">📅</button><button class="btn small ghost" id="history-btn">📊 Trends</button></div></header>
    ${dateNav(viewDate, { maxFuture: MAX_FUTURE })}
    ${isFuture ? `<div class="callout plan-banner">📅 <b>Planning ahead for ${esc(friendlyDay(viewDate))}.</b> Foods you add here are pre-logged and will count toward that day's calories. Tap the date to jump back to today.</div>` : ''}

    <section class="card cal-summary">
      ${ring(t.cal / p.calorieGoal, { size: 132, stroke: 13, color: left < 0 ? 'var(--danger)' : 'var(--orange)', inner: `<b class="xl">${fmtNum(Math.abs(left))}</b><small>${left < 0 ? 'kcal over' : 'kcal left'}</small>` })}
      <div class="cal-eq">
        <div><span class="muted small">Goal</span><b>${fmtNum(p.calorieGoal)}</b></div>
        <div><span class="muted small">Eaten</span><b>${fmtNum(t.cal)}</b></div>
        <div><span class="muted small">Workout</span><b>${workoutsCal ? '~' + fmtNum(workoutsCal) : '0'}</b></div>
      </div>
    </section>

    <section class="card macros">
      ${macroBar('Protein', t.protein, p.proteinGoal, 'var(--red)')}
      ${macroBar('Carbs', t.carbs, p.carbGoal, 'var(--blue)')}
      ${macroBar('Fat', t.fat, p.fatGoal, 'var(--gold)')}
      ${t.fiber ? `<div class="muted small" style="margin-top:6px">Fiber ${fmtNum(t.fiber, 1)} g · Sugar ${fmtNum(t.sugar, 1)} g${t.sodium ? ` · Sodium ${fmtNum(t.sodium)} mg` : ''}</div>` : ''}
    </section>

    <section class="food-actions">
      <button class="fa primary" id="scan-btn"><span>📷</span>Scan barcode</button>
      <button class="fa" id="search-btn"><span>🔍</span>Search food</button>
      <button class="fa" id="quick-btn"><span>⚡</span>Quick add</button>
    </section>

    ${MEALS.map(m => {
      const items = d.foods.filter(f => f.meal === m.id);
      const mt = foodTotals(items);
      return `<section class="card meal">
        <div class="row between meal-head">
          <h3>${m.emoji} ${m.name}</h3>
          <div class="muted small">${fmtNum(mt.cal)} kcal · ${fmtNum(mt.protein)}g P</div>
        </div>
        ${items.map(f => `
          <div class="food-row" data-id="${f.id}">
            ${f.image ? `<img src="${esc(f.image)}" alt="" loading="lazy" class="food-thumb">` : `<div class="food-thumb ph">${f.barcode ? '📦' : '🍴'}</div>`}
            <div class="grow"><div class="food-name">${esc(f.name)}</div>
              <div class="muted small">${f.brand ? esc(f.brand) + ' · ' : ''}${fmtNum(f.servings, 2)} × ${esc(f.serving || 'serving')}</div></div>
            <div class="food-cal"><b>${fmtNum(f.cal * f.servings)}</b><small>${fmtNum(f.protein * f.servings)}g P</small></div>
          </div>`).join('')}
        <button class="add-food" data-meal="${m.id}">+ Add ${m.name.toLowerCase()}</button>
      </section>`;
    }).join('')}

    <section class="card water-card">
      <div class="row between"><h3>💧 Water</h3><span class="muted">${d.water}/${p.waterGoal} glasses</span></div>
      <div class="glasses">${Array.from({ length: Math.max(p.waterGoal, d.water + 1) }, (_, i) => `<button class="glass ${i < d.water ? 'full' : ''}" data-g="${i}" aria-label="Glass ${i + 1}">${i < d.water ? '🥛' : '＋'}</button>`).join('')}</div>
    </section>
  `;

  bindDateNav(el, viewDate, k => { viewDate = k; window.fsRefresh(); }, { maxFuture: MAX_FUTURE });
  el.querySelector('#scan-btn').onclick = () => scanSheet(defaultMealFor(viewDate));
  el.querySelector('#search-btn').onclick = () => addFoodSheet(defaultMealFor(viewDate), 'search');
  el.querySelector('#quick-btn').onclick = () => quickAdd(defaultMealFor(viewDate));
  el.querySelector('#history-btn').onclick = trends;
  el.querySelectorAll('[data-meal]').forEach(b => b.onclick = () => addFoodSheet(b.dataset.meal));
  el.querySelectorAll('.food-row').forEach(r => r.onclick = () => editEntry(r.dataset.id));
  el.querySelectorAll('[data-g]').forEach(g => g.onclick = () => {
    const i = +g.dataset.g;
    store.updateDay(viewDate, dd => { dd.water = dd.water === i + 1 ? i : i + 1; });
    window.fsAfterLog(); window.fsRefresh();
  });

  if (query.get('scan')) { history.replaceState(null, '', '#/food'); setTimeout(() => scanSheet(defaultMealFor(viewDate)), 100); }
}

function defaultMealFor(key) { return key === dateKey() ? defaultMeal() : 'snacks'; }

function macroBar(label, val, goal, color) {
  const pct = goal ? Math.min(100, (val / goal) * 100) : 0;
  return `<div class="macro">
    <div class="row between small"><b>${label}</b><span><b>${fmtNum(val)}</b><span class="muted"> / ${fmtNum(goal)} g</span></span></div>
    <div class="progress"><div style="width:${pct}%;background:${color}"></div></div>
  </div>`;
}

// ─────────────────────────── Logging helpers ───────────────────────────
export function logFood(food, { meal, servings = 1, key = viewDate } = {}) {
  const entry = {
    id: uid('fe_'),
    name: food.name, brand: food.brand || '', serving: food.serving || '1 serving',
    servings: Number(servings) || 1,
    cal: Number(food.cal) || 0, protein: Number(food.protein) || 0, carbs: Number(food.carbs) || 0, fat: Number(food.fat) || 0,
    fiber: Number(food.fiber) || 0, sugar: Number(food.sugar) || 0, sodium: Number(food.sodium) || 0,
    meal: meal || defaultMeal(), barcode: food.barcode || null, image: food.image || '', source: food.source || 'manual',
    t: Date.now(),
  };
  store.updateDay(key, d => d.foods.push(entry));
  // Recent foods (unique by name+brand)
  const s = store.get();
  const sig = `${entry.name}|${entry.brand}|${entry.serving}`;
  const { id: _id, servings: _sv, meal: _m, t: _t, ...base } = entry;
  s.recentFoods = [{ ...base, sig }, ...s.recentFoods.filter(f => f.sig !== sig)].slice(0, 40);
  store.save();
  if (key <= dateKey()) {
    gamify.awardXP(5, 'Food logged', `food:${key}:${s.days[key].foods.length}`);
    window.fsAfterLog();
  }
  return entry;
}

function editEntry(id) {
  const d = store.day(viewDate);
  const f = d.foods.find(x => x.id === id);
  if (!f) return;
  sheet({
    title: f.name,
    render(b, close) {
      let servings = f.servings;
      const draw = () => {
        b.querySelector('#ee-nut').innerHTML = nutritionGrid(f, servings);
      };
      b.innerHTML = `
        ${f.brand ? `<p class="muted" style="margin-top:0">${esc(f.brand)}</p>` : ''}
        <div class="row gap">
          <label class="field grow"><span>Servings (${esc(f.serving)})</span>${stepper('ee-sv', servings)}</label>
          <label class="field grow"><span>Meal</span><select id="ee-meal">${MEALS.map(m => `<option value="${m.id}" ${m.id === f.meal ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        </div>
        <div id="ee-nut"></div>
        <div class="row gap" style="margin-top:16px">
          <button class="btn danger ghost" id="ee-del">Delete</button>
          <button class="btn ghost" id="ee-fav">☆</button>
          <button class="btn ghost" id="ee-copy">📅 Copy</button>
          <button class="btn primary grow" id="ee-save">Save</button>
        </div>`;
      bindStepper(b, 'ee-sv', v => { servings = v; draw(); });
      draw();
      b.querySelector('#ee-save').onclick = () => {
        f.servings = servings; f.meal = b.querySelector('#ee-meal').value;
        store.save(); close(); window.fsAfterLog(); window.fsRefresh();
      };
      b.querySelector('#ee-del').onclick = () => {
        d.foods = d.foods.filter(x => x.id !== id);
        store.save(); close(); window.fsRefresh();
        toast('Removed', { icon: '🗑' });
      };
      b.querySelector('#ee-fav').onclick = () => { addFavorite(f); toast('Added to favorites', { icon: '⭐' }); };
      b.querySelector('#ee-copy').onclick = () => { close(); copyEntry(f, servings); };
    },
  });
}

function copyEntry(f, servings) {
  sheet({
    title: `Copy “${f.name}”`,
    render(b, close) {
      b.innerHTML = `<p class="muted small" style="margin-top:0">Pick the days to add this to — great for meal prep like overnight oats.</p>
        ${dayChipsHTML('cp-days', addDays(viewDate, 1) <= addDays(dateKey(), MAX_FUTURE) ? addDays(viewDate, 1) : dateKey())}
        <label class="field"><span>Meal</span><select id="cp-meal">${MEALS.map(m => `<option value="${m.id}" ${m.id === f.meal ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        <button class="btn primary block big" id="cp-go">Copy</button>`;
      const getDays = bindDayChips(b, 'cp-days');
      b.querySelector('#cp-go').onclick = () => {
        const days = getDays();
        days.forEach(k => logFood(f, { meal: b.querySelector('#cp-meal').value, servings, key: k }));
        toast(`Copied to ${daysLabel(days)}`, { icon: '📅' });
        close(); window.fsRefresh();
      };
    },
  });
}

function addFavorite(f) {
  const s = store.get();
  const sig = `${f.name}|${f.brand || ''}|${f.serving}`;
  if (s.favoriteFoods.some(x => x.sig === sig)) return;
  const { id: _i, servings: _s, meal: _m, t: _t, ...base } = f;
  s.favoriteFoods.unshift({ ...base, sig });
  store.save();
}

function stepper(id, val) {
  return `<div class="stepper" id="${id}"><button type="button" data-d="-0.25">−</button><input type="number" inputmode="decimal" step="0.25" min="0" value="${val}"><button type="button" data-d="0.25">+</button></div>`;
}
function bindStepper(root, id, onChange) {
  const el = root.querySelector('#' + id);
  const inp = el.querySelector('input');
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    const step = Number(inp.value) >= 2 ? 0.5 : 0.25;
    const v = Math.max(0.25, Math.round((Number(inp.value || 0) + Math.sign(Number(b.dataset.d)) * step) * 100) / 100);
    inp.value = v; onChange(v);
  });
  inp.oninput = () => onChange(Math.max(0, Number(inp.value) || 0));
}

function nutritionGrid(f, servings = 1) {
  const r = (v) => fmtNum((v || 0) * servings, 1);
  return `<div class="nut-grid">
    <div class="nut big"><b>${fmtNum((f.cal || 0) * servings)}</b><small>kcal</small></div>
    <div class="nut p"><b>${r(f.protein)}g</b><small>protein</small></div>
    <div class="nut c"><b>${r(f.carbs)}g</b><small>carbs</small></div>
    <div class="nut f"><b>${r(f.fat)}g</b><small>fat</small></div>
  </div>
  ${(f.fiber || f.sugar || f.sodium) ? `<div class="muted small center">Fiber ${r(f.fiber)}g · Sugar ${r(f.sugar)}g · Sodium ${fmtNum((f.sodium || 0) * servings)}mg</div>` : ''}`;
}

/** Confirm sheet for a product/food before logging. */
export function productSheet(food, { meal = defaultMeal(), title = 'Add food' } = {}) {
  return sheet({
    title,
    render(b, close) {
      let servings = 1;
      let mode = 'serving';
      const hasPer100 = food.per100 && food.per100.cal != null && food.servingG !== 100;
      const current = () => {
        if (mode === 'grams') {
          const g = Number(b.querySelector('#ps-g').value) || 0;
          const k = g / 100;
          return { ...food, serving: `${g} g`, cal: Math.round(food.per100.cal * k), protein: +(food.per100.protein * k).toFixed(1), carbs: +(food.per100.carbs * k).toFixed(1), fat: +(food.per100.fat * k).toFixed(1), fiber: 0, sugar: 0, sodium: 0 };
        }
        return food;
      };
      const draw = () => { b.querySelector('#ps-nut').innerHTML = nutritionGrid(current(), mode === 'grams' ? 1 : servings); };
      b.innerHTML = `
        <div class="product-head">
          ${food.image ? `<img src="${esc(food.image)}" alt="" class="product-img">` : `<div class="product-img ph">${food.barcode ? '📦' : '🍴'}</div>`}
          <div><h3 style="margin:0">${esc(food.name)}</h3>
            <div class="muted small">${food.brand ? esc(food.brand) + ' · ' : ''}${esc(food.serving || '')}${food.quantity ? ' · pack ' + esc(food.quantity) : ''}</div>
            ${food.nutriscore ? `<span class="nutriscore ns-${esc(food.nutriscore)}">Nutri-Score ${esc(food.nutriscore.toUpperCase())}</span>` : ''}
            ${food.barcode ? `<div class="muted small">Barcode ${esc(food.barcode)}</div>` : ''}</div>
        </div>
        ${hasPer100 ? `<div class="seg small-seg"><button class="on" data-mode="serving">Servings</button><button data-mode="grams">Grams</button></div>` : ''}
        <div class="row gap">
          <label class="field grow" id="ps-sv-wrap"><span>Servings (${esc(food.serving || '1 serving')})</span>${stepper('ps-sv', 1)}</label>
          <label class="field grow" id="ps-g-wrap" hidden><span>Amount</span><div class="input-unit"><input type="number" inputmode="decimal" id="ps-g" value="${food.servingG || 100}"><em>g</em></div></label>
          <label class="field grow"><span>Meal</span><select id="ps-meal">${MEALS.map(m => `<option value="${m.id}" ${m.id === meal ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        </div>
        <div id="ps-nut"></div>
        ${dayChipsHTML('ps-days', viewDate)}
        <button class="btn primary block big" id="ps-add" style="margin-top:14px">Add to log</button>`;
      const getDays = bindDayChips(b, 'ps-days');
      const updBtn = () => { const n = getDays().length; b.querySelector('#ps-add').textContent = n > 1 ? `Add to ${n} days` : 'Add to log'; };
      b.querySelector('#ps-days').addEventListener('click', () => setTimeout(updBtn));
      bindStepper(b, 'ps-sv', v => { servings = v; draw(); });
      b.querySelector('#ps-g').oninput = draw;
      b.querySelectorAll('[data-mode]').forEach(btn => btn.onclick = () => {
        mode = btn.dataset.mode;
        b.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('on', x === btn));
        b.querySelector('#ps-sv-wrap').hidden = mode !== 'serving';
        b.querySelector('#ps-g-wrap').hidden = mode !== 'grams';
        draw();
      });
      draw();
      b.querySelector('#ps-add').onclick = () => {
        const f = current();
        const days = getDays();
        let e;
        days.forEach(k => { e = logFood(f, { meal: b.querySelector('#ps-meal').value, servings: mode === 'grams' ? 1 : servings, key: k }); });
        toast(days.length > 1 || days[0] !== dateKey() ? `Added ${e.name} to ${daysLabel(days)}` : `Added ${e.name} · ${fmtNum(e.cal * e.servings)} kcal`, { icon: '✅' });
        close(true);
        window.fsRefresh();
      };
    },
  });
}

// ─────────────────────────── Add food sheet ───────────────────────────
function addFoodSheet(meal, startTab = 'recent') {
  let tab = startTab;
  let q = '';
  let onlineResults = null;
  let onlineLoading = false;
  let cat = 'all';
  sheet({
    title: `Add to ${MEALS.find(m => m.id === meal)?.name || 'log'}`,
    full: true,
    render(b, close) {
      b.innerHTML = `
        <div class="search-box"><input type="search" id="af-q" placeholder="Search foods, brands…" autocomplete="off"></div>
        <div class="row gap-s" style="margin-bottom:10px">
          <button class="btn small primary grow" id="af-scan">📷 Scan</button>
          <button class="btn small ghost grow" id="af-quick">⚡ Quick add</button>
          <button class="btn small ghost grow" id="af-custom">＋ Create food</button>
        </div>
        <div class="seg small-seg" id="af-tabs">
          <button data-t="recent">Recent</button><button data-t="favs">Favorites</button><button data-t="mine">My foods</button><button data-t="common">Common</button><button data-t="search">Online</button>
        </div>
        <div id="af-list"></div>`;
      const list = b.querySelector('#af-list');
      const qInput = b.querySelector('#af-q');
      const s = store.get();

      const row = (f, i) => `<div class="food-row pick" data-i="${i}">
        ${f.image ? `<img src="${esc(f.image)}" class="food-thumb" alt="" loading="lazy">` : `<div class="food-thumb ph">${f.barcode ? '📦' : '🍴'}</div>`}
        <div class="grow"><div class="food-name">${esc(f.name)}</div><div class="muted small">${f.brand ? esc(f.brand) + ' · ' : ''}${esc(f.serving || '')} · ${fmtNum(f.protein, 1)}g P</div></div>
        <div class="food-cal"><b>${fmtNum(f.cal)}</b><small>kcal</small></div>
        <button class="icon-btn add-plus" data-quick="${i}" aria-label="Quick add">＋</button></div>`;

      let current = [];
      const draw = () => {
        b.querySelectorAll('#af-tabs button').forEach(x => x.classList.toggle('on', x.dataset.t === tab));
        const ql = q.toLowerCase();
        const match = f => !ql || f.name.toLowerCase().includes(ql) || (f.brand || '').toLowerCase().includes(ql);
        let html = '';
        if (tab === 'recent') { current = s.recentFoods.filter(match); html = current.length ? current.map(row).join('') : emptyState('🕓', 'No recent foods', 'Foods you log will appear here for 1-tap adding.'); }
        if (tab === 'favs') { current = s.favoriteFoods.filter(match); html = current.length ? current.map(row).join('') : emptyState('⭐', 'No favorites', 'Tap a logged food and press ☆ Favorite.'); }
        if (tab === 'mine') {
          current = s.customFoods.filter(match);
          html = current.length ? current.map(row).join('') : emptyState('🧑‍🍳', 'No custom foods', 'Create foods and recipes you eat often — or scan a barcode that isn\'t in the database.');
        }
        if (tab === 'common') {
          current = FOODS.filter(f => match(f) && (cat === 'all' || f.cat === cat));
          html = `<div class="chips scroll-x">${['all', ...FOOD_CATEGORIES].map(c => `<button class="chip ${c === cat ? 'on' : ''}" data-cat="${c}">${c === 'all' ? 'All' : c}</button>`).join('')}</div>` + current.map(row).join('');
        }
        if (tab === 'search') {
          if (onlineLoading) html = '<div class="loading">Searching the Open Food Facts database…</div>';
          else if (onlineResults === null) html = `<p class="muted small center">Type a food or brand above and we'll search 3M+ products from Open Food Facts.</p>`;
          else if (onlineResults instanceof Error) html = `<p class="error-text">${esc(onlineResults.message)} — check your connection.</p>`;
          else { current = onlineResults; html = current.length ? current.map(row).join('') : emptyState('🤷', 'No results', 'Try a simpler search, or create the food yourself.'); }
        }
        list.innerHTML = html;
        list.querySelectorAll('[data-cat]').forEach(c => c.onclick = () => { cat = c.dataset.cat; draw(); });
        list.querySelectorAll('.food-row.pick').forEach(r => r.onclick = async (ev) => {
          const f = current[+r.dataset.i];
          if (ev.target.closest('[data-quick]')) {
            logFood(f, { meal, servings: 1 });
            toast(`Added ${f.name}`, { icon: '✅' });
            window.fsRefresh();
            return;
          }
          const added = await productSheet(f, { meal });
          if (added) close();
        });
      };
      const runOnline = debounce(async () => {
        if (tab !== 'search' || q.trim().length < 2) return;
        onlineLoading = true; draw();
        try { onlineResults = await searchFoods(q.trim()); } catch (e) { onlineResults = e; }
        onlineLoading = false; draw();
      }, 500);
      qInput.oninput = () => {
        q = qInput.value;
        // Auto-jump to "Common" if nothing local matches
        if (tab === 'recent' && q && !s.recentFoods.some(f => f.name.toLowerCase().includes(q.toLowerCase()))) tab = 'common';
        draw(); runOnline();
      };
      qInput.addEventListener('keydown', e => { if (e.key === 'Enter' && q.trim()) { tab = 'search'; draw(); runOnline(); } });
      b.querySelectorAll('#af-tabs button').forEach(x => x.onclick = () => { tab = x.dataset.t; draw(); if (tab === 'search') runOnline(); });
      b.querySelector('#af-scan').onclick = () => { close(); scanSheet(meal); };
      b.querySelector('#af-quick').onclick = () => { close(); quickAdd(meal); };
      b.querySelector('#af-custom').onclick = () => { close(); customFoodSheet({ meal }); };
      if (!s.recentFoods.length && tab === 'recent') tab = 'common';
      draw();
      if (startTab === 'search') setTimeout(() => qInput.focus(), 300);
    },
  });
}

function quickAdd(meal) {
  sheet({
    title: 'Quick add calories',
    render(b, close) {
      b.innerHTML = `
        <label class="field"><span>Name (optional)</span><input id="qa-name" placeholder="e.g. Lunch at work"></label>
        <div class="grid2">
          <label class="field"><span>Calories</span><input type="number" inputmode="numeric" id="qa-cal" placeholder="0"></label>
          <label class="field"><span>Protein (g)</span><input type="number" inputmode="decimal" id="qa-p" placeholder="0"></label>
          <label class="field"><span>Carbs (g)</span><input type="number" inputmode="decimal" id="qa-c" placeholder="0"></label>
          <label class="field"><span>Fat (g)</span><input type="number" inputmode="decimal" id="qa-f" placeholder="0"></label>
        </div>
        <label class="field"><span>Meal</span><select id="qa-meal">${MEALS.map(m => `<option value="${m.id}" ${m.id === meal ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        ${dayChipsHTML('qa-days', viewDate)}
        <button class="btn primary block big" id="qa-add">Add</button>`;
      const getDays = bindDayChips(b, 'qa-days');
      setTimeout(() => b.querySelector('#qa-cal').focus(), 250);
      b.querySelector('#qa-add').onclick = () => {
        const cal = num(b.querySelector('#qa-cal').value);
        if (!cal && !num(b.querySelector('#qa-p').value)) return toast('Enter calories', { icon: '✏️' });
        const p = num(b.querySelector('#qa-p').value) || 0, c = num(b.querySelector('#qa-c').value) || 0, f = num(b.querySelector('#qa-f').value) || 0;
        const qf = { name: b.querySelector('#qa-name').value.trim() || 'Quick add', serving: '1 entry', cal: cal ?? Math.round(p * 4 + c * 4 + f * 9), protein: p, carbs: c, fat: f, source: 'quick' };
        const days = getDays();
        days.forEach(k => logFood(qf, { meal: b.querySelector('#qa-meal').value, key: k }));
        if (days.length > 1 || days[0] !== dateKey()) toast(`Added to ${daysLabel(days)}`, { icon: '📅' });
        close(); window.fsRefresh();
      };
    },
  });
}

/** Create (or edit) a custom food. If a barcode is given, future scans will find it instantly. */
export function customFoodSheet({ meal = defaultMeal(), barcode = '', name = '', logAfter = true } = {}) {
  return sheet({
    title: barcode ? 'Add this product' : 'Create food',
    full: true,
    render(b, close) {
      b.innerHTML = `
        ${barcode ? `<p class="muted" style="margin-top:0">Barcode <b>${esc(barcode)}</b> isn't in the database yet. Enter the info from the nutrition label once — next time you scan it, it'll fill in automatically.</p>` : ''}
        <label class="field"><span>Food name</span><input id="cf-name" value="${esc(name)}" placeholder="e.g. Mom's lasagna"></label>
        <label class="field"><span>Brand (optional)</span><input id="cf-brand"></label>
        <label class="field"><span>Serving size</span><input id="cf-serving" placeholder="e.g. 1 cup, 2 pieces, 100 g" value="1 serving"></label>
        <div class="grid2">
          <label class="field"><span>Calories</span><input type="number" inputmode="numeric" id="cf-cal"></label>
          <label class="field"><span>Protein (g)</span><input type="number" inputmode="decimal" id="cf-p"></label>
          <label class="field"><span>Carbs (g)</span><input type="number" inputmode="decimal" id="cf-c"></label>
          <label class="field"><span>Fat (g)</span><input type="number" inputmode="decimal" id="cf-f"></label>
          <label class="field"><span>Fiber (g)</span><input type="number" inputmode="decimal" id="cf-fi"></label>
          <label class="field"><span>Sugar (g)</span><input type="number" inputmode="decimal" id="cf-su"></label>
        </div>
        <label class="field"><span>Barcode (optional)</span><input id="cf-bc" inputmode="numeric" value="${esc(barcode)}"></label>
        <button class="btn primary block big" id="cf-save">${logAfter ? 'Save & add to log' : 'Save food'}</button>`;
      b.querySelector('#cf-save').onclick = async () => {
        const v = id => b.querySelector(id).value.trim();
        const food = {
          id: uid('cf_'), name: v('#cf-name'), brand: v('#cf-brand'), serving: v('#cf-serving') || '1 serving',
          cal: num(v('#cf-cal')) || 0, protein: num(v('#cf-p')) || 0, carbs: num(v('#cf-c')) || 0, fat: num(v('#cf-f')) || 0,
          fiber: num(v('#cf-fi')) || 0, sugar: num(v('#cf-su')) || 0, barcode: v('#cf-bc').replace(/\D/g, '') || null, source: 'custom',
        };
        if (!food.name) return toast('Give it a name', { icon: '✏️' });
        const s = store.get();
        s.customFoods = [food, ...s.customFoods.filter(f => !(food.barcode && f.barcode === food.barcode))];
        store.save();
        close(true);
        if (logAfter) await productSheet(food, { meal });
        window.fsRefresh();
      };
    },
  });
}

// ─────────────────────────── Barcode scanner ───────────────────────────
export function scanSheet(meal = defaultMeal()) {
  let ctrl = null;
  let torchOn = false;
  sheet({
    title: 'Scan barcode',
    full: true,
    onClose: () => ctrl?.stop(),
    render(b, close) {
      b.innerHTML = `
        <div class="scanner">
          <video id="sc-video" playsinline muted autoplay></video>
          <div class="scan-frame"><i></i></div>
          <div class="scan-status" id="sc-status">Starting camera…</div>
          <button class="icon-btn torch" id="sc-torch" aria-label="Flashlight">🔦</button>
        </div>
        <p class="muted small center">Point your camera at the barcode on the package. Hold steady — it scans automatically.</p>
        <div class="row gap">
          <input class="grow" id="sc-manual" inputmode="numeric" placeholder="Or type the barcode number">
          <button class="btn primary" id="sc-go">Look up</button>
        </div>
        <label class="btn ghost block" style="margin-top:10px">📁 Scan from a photo<input type="file" accept="image/*" capture="environment" id="sc-file" hidden></label>`;
      const video = b.querySelector('#sc-video');
      const status = b.querySelector('#sc-status');

      const handle = async (code) => {
        ctrl?.stop();
        status.textContent = `Found ${code} — looking it up…`;
        status.classList.add('ok');
        try { navigator.vibrate?.(60); } catch { /* noop */ }
        // 1) Your own saved foods first
        const s = store.get();
        const mine = s.customFoods.find(f => f.barcode === code) || s.recentFoods.find(f => f.barcode === code) || foodByBarcode(code);
        let product = mine || null;
        if (!product) {
          try { product = await lookupBarcode(code); } catch (e) {
            status.textContent = 'Lookup failed — are you offline?';
            toast('Could not reach the food database. You can enter it manually.', { icon: '📡' });
          }
        }
        close();
        if (product) {
          await productSheet(product, { meal, title: 'Scanned product' });
        } else {
          await customFoodSheet({ meal, barcode: code });
        }
        gamify.checkAchievements();
      };

      b.querySelector('#sc-go').onclick = () => {
        const code = b.querySelector('#sc-manual').value.replace(/\D/g, '');
        if (code.length < 6) return toast('Enter the full barcode number', { icon: '✏️' });
        handle(code);
      };
      b.querySelector('#sc-manual').addEventListener('keydown', e => { if (e.key === 'Enter') b.querySelector('#sc-go').click(); });
      b.querySelector('#sc-file').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        status.textContent = 'Reading photo…';
        const code = await scanImageFile(file);
        if (code) handle(code);
        else { status.textContent = 'No barcode found in that photo. Try again closer and in good light.'; }
      };
      b.querySelector('#sc-torch').onclick = async () => {
        torchOn = !torchOn;
        const ok = await ctrl?.torch(torchOn);
        if (!ok) { torchOn = false; toast('Flashlight not supported on this device/browser', { icon: '🔦' }); }
      };

      startScan(video, handle, (err) => {
        status.textContent = err.message;
        status.classList.add('err');
      }).then(c => {
        ctrl = c;
        if (!status.classList.contains('err') && !status.classList.contains('ok')) status.textContent = 'Scanning…';
      });
    },
  });
}

// ─────────────────────────── Trends ───────────────────────────
function trends() {
  const p = store.profile();
  const keys = lastNDays(14);
  const data = keys.map(k => ({ key: k, ...foodTotals(store.peekDay(k)?.foods || []) }));
  const logged = data.filter(d => d.cal > 0);
  const avg = (k) => logged.length ? logged.reduce((a, d) => a + d[k], 0) / logged.length : 0;
  sheet({
    title: 'Nutrition trends',
    full: true,
    render(b) {
      b.innerHTML = `
        <div class="stats-grid">
          <div class="card stat"><b>${fmtNum(avg('cal'))}</b><small>avg kcal</small></div>
          <div class="card stat"><b>${fmtNum(avg('protein'))}g</b><small>avg protein</small></div>
          <div class="card stat"><b>${logged.length}/14</b><small>days logged</small></div>
        </div>
        <h3>Calories (14 days)</h3>${barChart(data.map(d => ({ key: d.key, value: Math.round(d.cal) })), { goal: p.calorieGoal, goalIsMax: true, color: 'var(--orange)' })}
        <h3>Protein (14 days)</h3>${barChart(data.map(d => ({ key: d.key, value: Math.round(d.protein) })), { goal: p.proteinGoal, color: 'var(--red)' })}
        <p class="muted small">Bars turn red when you go over your calorie goal and gold when you hit your protein goal.</p>`;
    },
  });
}

// ─────────────────────────── Food links ───────────────────────────
// A link like  …/#addfood=<code>&days=2026-12-10,2026-12-11  opens a confirm screen
// that adds the food to those days with one tap.
export function addFoodFromLink(food, days) {
  const t = dateKey();
  const valid = days.filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k) && k >= addDays(t, -7) && k <= addDays(t, MAX_FUTURE));
  const first = valid[0] || t;
  sheet({
    title: 'Add this food?',
    render(b, close) {
      b.innerHTML = `
        <div class="product-head"><div class="product-img ph">🥣</div>
          <div><h3 style="margin:0">${esc(food.name)}</h3><div class="muted small">${food.brand ? esc(food.brand) + ' · ' : ''}${esc(food.serving)}</div></div></div>
        ${nutritionGrid(food, 1)}
        <label class="field"><span>Meal</span><select id="lf-meal">${MEALS.map(m => `<option value="${m.id}" ${m.id === (food.meal || 'breakfast') ? 'selected' : ''}>${m.name}</option>`).join('')}</select></label>
        ${dayChipsHTML('lf-days', first)}
        <button class="btn primary block big" id="lf-add">Add</button>`;
      const wrap = b.querySelector('#lf-days');
      valid.forEach(k => wrap.querySelector(`[data-day="${k}"]`)?.classList.add('on'));
      const getDays = bindDayChips(b, 'lf-days');
      const upd = () => { const n = getDays().length; b.querySelector('#lf-add').textContent = n > 1 ? `Add to ${n} days` : 'Add'; };
      wrap.addEventListener('click', () => setTimeout(upd)); upd();
      b.querySelector('#lf-add').onclick = () => {
        const ds = getDays();
        ds.forEach(k => logFood(food, { meal: b.querySelector('#lf-meal').value, key: k }));
        toast(`Added ${food.name} to ${daysLabel(ds)}`, { icon: '✅', ms: 3500 });
        close(); window.fsRefresh();
      };
    },
  });
}
