// Profile & settings: body stats, goals, auto-calculated calories/macros, units, install help, backup.

import * as store from '../store.js';
import { go, applyTheme, promptInstall, isStandalone } from '../app.js';
import { ACTIVITY, recommend, bmi, bmiLabel } from '../nutrition.js';
import { editMe } from './friends.js';
import { exportBackup, daysSinceBackup } from '../backup.js';
import { lockSettings, setPin, enrollFaceId, faceIdAvailable, disableLock, setRelock, showWelcome } from '../lock.js';
import { sheet, toast, confirmDialog, unit, w, heightDisplay } from '../ui.js';
import { esc, fmtNum, toKg, fromKg, dateKey } from '../utils.js';

export function render(el) {
  const s = store.get();
  const p = s.profile;
  const lw = store.latestWeight();
  const curW = lw ? w(lw.value, lw.unit) : null;
  const rec = lw ? recommend(p, lw.value, lw.unit) : null;
  const b = lw && p.heightCm ? bmi(toKg(lw.value, lw.unit), p.heightCm) : null;
  const u = p.units;

  el.innerHTML = `
    <header class="topbar"><button class="icon-btn" id="back" aria-label="Back">‹</button><h1 class="h-title">Profile</h1><span></span></header>

    <section class="card me-card">
      <div class="row between">
        <div class="row gap"><div class="avatar lg">${esc(p.avatar || '🙂')}</div>
          <div><h2 style="margin:0">${esc(p.name || 'Set your name')}</h2><div class="muted small">Member since ${new Date(s.createdAt).toLocaleDateString()}</div></div></div>
        <button class="btn small ghost" id="edit-me">Edit</button>
      </div>
      <div class="stats-grid">
        <div class="stat"><b>${curW !== null ? fmtNum(curW, 1) : '–'}</b><small>${u} now</small></div>
        <div class="stat"><b>${p.goalWeight ? fmtNum(p.goalWeight, 1) : '–'}</b><small>${u} goal</small></div>
        <div class="stat"><b>${b ? fmtNum(b, 1) : '–'}</b><small>BMI ${b ? bmiLabel(b) : ''}</small></div>
      </div>
    </section>

    <section class="card">
      <h3>Body & goal</h3>
      <div class="grid2">
        <label class="field"><span>Units</span><select id="units"><option value="lb" ${u === 'lb' ? 'selected' : ''}>lb / in</option><option value="kg" ${u === 'kg' ? 'selected' : ''}>kg / cm</option></select></label>
        <label class="field"><span>Sex (for calorie math)</span><select id="sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
        <label class="field"><span>Age</span><input type="number" inputmode="numeric" id="age" value="${p.age ?? ''}"></label>
        ${u === 'kg'
          ? `<label class="field"><span>Height (cm)</span><input type="number" inputmode="decimal" id="heightCm" value="${p.heightCm ? Math.round(p.heightCm) : ''}"></label>`
          : `<label class="field"><span>Height</span><div class="row gap-s"><div class="input-unit"><input type="number" inputmode="numeric" id="hFt" value="${p.heightCm ? Math.floor(p.heightCm / 2.54 / 12) : ''}"><em>ft</em></div><div class="input-unit"><input type="number" inputmode="numeric" id="hIn" value="${p.heightCm ? Math.round((p.heightCm / 2.54) % 12) : ''}"><em>in</em></div></div></label>`}
        <label class="field"><span>Goal</span><select id="goal"><option value="lose" ${p.goal === 'lose' ? 'selected' : ''}>Lose weight</option><option value="maintain" ${p.goal === 'maintain' ? 'selected' : ''}>Maintain</option><option value="gain" ${p.goal === 'gain' ? 'selected' : ''}>Build muscle</option></select></label>
        <label class="field"><span>Pace (${u}/week)</span><select id="weeklyRate">${(u === 'kg' ? [0.25, 0.5, 0.75, 1] : [0.5, 1, 1.5, 2]).map(r => `<option value="${r}" ${Number(p.weeklyRate) === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="field"><span>Start weight (${u})</span><input type="number" inputmode="decimal" step="0.1" id="startWeight" value="${p.startWeight ?? ''}"></label>
        <label class="field"><span>Goal weight (${u})</span><input type="number" inputmode="decimal" step="0.1" id="goalWeight" value="${p.goalWeight ?? ''}"></label>
      </div>
      <label class="field"><span>🎯 My why — the reason I started (shown on Home every day)</span><textarea id="why" rows="2" maxlength="200" placeholder="e.g. I want to keep up with my kids and feel confident at the beach">${esc(p.why || '')}</textarea></label>
      <label class="field"><span>Activity level</span><select id="activity">${Object.entries(ACTIVITY).map(([k, a]) => `<option value="${k}" ${p.activity === k ? 'selected' : ''}>${a.label} — ${a.desc}</option>`).join('')}</select></label>
    </section>

    <section class="card">
      <div class="row between"><h3>Daily targets</h3>${rec ? '<button class="btn small primary" id="auto">✨ Auto-calculate</button>' : ''}</div>
      ${rec ? `<p class="muted small">Based on your stats: BMR ${fmtNum(rec.bmr)} kcal · maintenance ≈ ${fmtNum(rec.tdee)} kcal. Recommended: <b>${fmtNum(rec.cal)} kcal</b>, ${rec.protein} g protein, ${rec.carbs} g carbs, ${rec.fat} g fat.${rec.unsafe ? ' (Capped at a safe minimum — consider a slower pace.)' : ''}</p>` : '<p class="muted small">Add your age, height and a weigh-in to get personalized calorie & macro recommendations.</p>'}
      <div class="grid2">
        <label class="field"><span>Calories</span><input type="number" inputmode="numeric" id="calorieGoal" value="${p.calorieGoal}"></label>
        <label class="field"><span>Protein (g)</span><input type="number" inputmode="numeric" id="proteinGoal" value="${p.proteinGoal}"></label>
        <label class="field"><span>Carbs (g)</span><input type="number" inputmode="numeric" id="carbGoal" value="${p.carbGoal}"></label>
        <label class="field"><span>Fat (g)</span><input type="number" inputmode="numeric" id="fatGoal" value="${p.fatGoal}"></label>
        <label class="field"><span>Steps</span><input type="number" inputmode="numeric" step="500" id="stepGoal" value="${p.stepGoal}"></label>
        <label class="field"><span>Water (glasses)</span><input type="number" inputmode="numeric" id="waterGoal" value="${p.waterGoal}"></label>
        <label class="field"><span>Sleep (hours)</span><input type="number" inputmode="decimal" step="0.5" id="sleepGoal" value="${p.sleepGoal}"></label>
        <label class="field"><span>Workouts / week</span><input type="number" inputmode="numeric" min="1" max="7" id="workoutsPerWeek" value="${p.workoutsPerWeek}"></label>
      </div>
    </section>

    <section class="card">
      <h3>Workout settings</h3>
      <label class="field"><span>Rest timer</span><select id="restSeconds"><option value="">Use each exercise's recommended rest</option>${[45, 60, 90, 120, 180].map(r => `<option value="${r}" ${p.restSeconds === r ? 'selected' : ''}>Always ${r}s</option>`).join('')}</select></label>
      <label class="toggle-row"><input type="checkbox" id="sound" ${p.sound ? 'checked' : ''}><span>🔔 Beep when rest is over</span></label>
      <label class="toggle-row"><input type="checkbox" id="vibrate" ${p.vibrate ? 'checked' : ''}><span>📳 Vibrate</span></label>
      <label class="toggle-row"><input type="checkbox" id="theme" ${p.theme === 'light' ? 'checked' : ''}><span>☀️ Light theme</span></label>
    </section>

    <section class="card">
      <h3>🔐 Privacy & lock</h3>
      <label class="toggle-row"><input type="checkbox" id="welcomeScreen" ${p.welcomeScreen !== false ? 'checked' : ''}><span>👋 Show welcome screen when I open the app</span></label>
      <button class="btn ghost small" id="preview-welcome">Preview welcome screen</button>
      ${lockSettings().enabled ? `
        <p class="accent-text">🔒 App lock is ON${lockSettings().faceId ? ' — Face ID + PIN' : ' — PIN'}</p>
        ${lockSettings().faceId ? '' : '<button class="btn primary block" id="lock-face">🙂 Add Face ID unlock</button>'}
        <label class="field"><span>Lock again after the app is closed for</span><select id="relock">${[[0, 'Immediately'], [1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [60, '1 hour']].map(([v, l]) => `<option value="${v}" ${lockSettings().relock === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div class="row gap"><button class="btn ghost grow" id="lock-change">Change PIN</button><button class="btn danger ghost grow" id="lock-off">Turn off lock</button></div>
      ` : `
        <p class="muted small">Lock FitStreak so only you can open it. Uses <b>Face ID</b> (a passkey saved in your Apple ID's iCloud Keychain) with a 4-digit PIN as backup. Free — no account needed.</p>
        <button class="btn primary block" id="lock-on">🔒 Turn on app lock</button>
      `}
    </section>

    <section class="card">
      <h3>📲 Install the app</h3>
      ${isStandalone() ? '<p class="accent-text">✅ You\'re using the installed app.</p>' : `
        <button class="btn primary block install-only" id="install">Install FitStreak</button>
        <div class="install-steps">
          <p><b>iPhone (Safari):</b> tap the Share button <span class="kbd">⬆︎</span> → <b>Add to Home Screen</b> → Add.</p>
          <p><b>Android (Chrome):</b> tap the menu <span class="kbd">⋮</span> → <b>Install app</b> (or Add to Home screen).</p>
          <p><b>Computer (Chrome/Edge):</b> click the install icon in the address bar.</p>
        </div>`}
      <p class="muted small">Once installed it opens full-screen like a normal app and works offline (barcode lookups and video links need internet).</p>
    </section>

    <section class="card">
      <h3>🛟 Your data is safe</h3>
      <ul class="safety">
        <li>✅ Saved instantly on this phone every time you enter something — closing the app never loses data.</li>
        <li>✅ A second backup copy is kept on the phone and restores automatically if the first is ever cleared.</li>
        <li>${daysSinceBackup() === null ? '⚠️ <b>No backup file yet.</b> Save one to iCloud Drive / Files so you\'re covered if you lose or switch phones.' : `✅ Last backup file: <b>${daysSinceBackup() === 0 ? 'today' : daysSinceBackup() + ' day' + (daysSinceBackup() > 1 ? 's' : '') + ' ago'}</b>`}</li>
      </ul>
      <p class="muted small">⚠️ Don't use Safari's "Clear History and Website Data" — it erases website data. Using FitStreak from your home screen icon keeps it safest.</p>
      <button class="btn primary block" id="export">🛟 Save backup to iCloud / Files</button>
      <div class="row gap wrap">
        <label class="btn ghost grow">⬆️ Restore from backup file<input type="file" accept="application/json,.json" id="import" hidden></label>
      </div>
      <button class="btn ghost block" id="csv" style="margin-top:8px">📄 Export daily log as CSV (spreadsheet)</button>
      <button class="btn danger ghost block" id="reset" style="margin-top:8px">Erase all data</button>
    </section>
    <p class="muted small center">FitStreak · made for consistency 🔥</p>
  `;

  el.querySelector('#back').onclick = () => history.length > 1 ? history.back() : go('home');
  el.querySelector('#edit-me').onclick = editMe;

  const numIds = ['age', 'startWeight', 'goalWeight', 'calorieGoal', 'proteinGoal', 'carbGoal', 'fatGoal', 'stepGoal', 'waterGoal', 'sleepGoal', 'workoutsPerWeek', 'heightCm'];
  numIds.forEach(id => el.querySelector('#' + id)?.addEventListener('change', e => {
    const v = e.target.value === '' ? null : Number(e.target.value);
    store.updateProfile({ [id]: v });
    toast('Saved', { icon: '✅', ms: 1000 });
  }));
  const hChange = () => {
    const ft = Number(el.querySelector('#hFt').value) || 0, inch = Number(el.querySelector('#hIn').value) || 0;
    store.updateProfile({ heightCm: ft || inch ? (ft * 12 + inch) * 2.54 : null });
    toast('Saved', { icon: '✅', ms: 1000 });
  };
  el.querySelector('#hFt')?.addEventListener('change', hChange);
  el.querySelector('#hIn')?.addEventListener('change', hChange);

  el.querySelector('#welcomeScreen').addEventListener('change', e => store.updateProfile({ welcomeScreen: e.target.checked }));
  el.querySelector('#preview-welcome').onclick = () => showWelcome({ force: true });
  el.querySelector('#lock-on')?.addEventListener('click', async () => {
    const pin = await askNewPin();
    if (!pin) return;
    await setPin(pin);
    toast('App lock on — PIN set', { icon: '🔒' });
    if (await faceIdAvailable()) await offerFaceId();
    window.fsRefresh();
  });
  el.querySelector('#lock-face')?.addEventListener('click', async () => { await offerFaceId(true); window.fsRefresh(); });
  el.querySelector('#relock')?.addEventListener('change', e => setRelock(Number(e.target.value)));
  el.querySelector('#lock-change')?.addEventListener('click', async () => {
    const pin = await askNewPin('Choose a new PIN');
    if (pin) { const keepFace = lockSettings().faceId, cred = lockSettings().credId; await setPin(pin); Object.assign(lockSettings(), { faceId: keepFace, credId: cred }); store.save(); toast('PIN changed', { icon: '🔒' }); }
  });
  el.querySelector('#lock-off')?.addEventListener('click', async () => {
    if (await confirmDialog('Turn off the app lock? Anyone with your phone will be able to open FitStreak.', { ok: 'Turn off' })) { disableLock(); toast('App lock off', { icon: '🔓' }); window.fsRefresh(); }
  });
  el.querySelector('#why').addEventListener('change', e => { store.updateProfile({ why: e.target.value.trim() }); toast('Saved', { icon: '✅', ms: 1000 }); });
  ['sex', 'goal', 'activity'].forEach(id => el.querySelector('#' + id).addEventListener('change', e => { store.updateProfile({ [id]: e.target.value }); window.fsRefresh(); }));
  el.querySelector('#weeklyRate').addEventListener('change', e => { store.updateProfile({ weeklyRate: Number(e.target.value) }); window.fsRefresh(); });
  el.querySelector('#restSeconds').addEventListener('change', e => store.updateProfile({ restSeconds: e.target.value ? Number(e.target.value) : null }));
  ['sound', 'vibrate'].forEach(id => el.querySelector('#' + id).addEventListener('change', e => store.updateProfile({ [id]: e.target.checked })));
  el.querySelector('#theme').addEventListener('change', e => { store.updateProfile({ theme: e.target.checked ? 'light' : 'dark' }); applyTheme(); });

  el.querySelector('#units').addEventListener('change', e => {
    const nu = e.target.value;
    const old = p.units;
    if (nu === old) return;
    const conv = v => v == null ? v : Math.round(fromKg(toKg(v, old), nu) * 10) / 10;
    store.updateProfile({ units: nu, startWeight: conv(p.startWeight), goalWeight: conv(p.goalWeight), weeklyRate: nu === 'kg' ? Math.min(1, Math.round(p.weeklyRate * 0.45 * 4) / 4 || 0.5) : Math.min(2, Math.round(p.weeklyRate * 2.2 * 2) / 2 || 1) });
    window.fsRefresh();
  });

  el.querySelector('#auto')?.addEventListener('click', () => {
    store.updateProfile({ calorieGoal: rec.cal, proteinGoal: rec.protein, carbGoal: rec.carbs, fatGoal: rec.fat });
    toast('Targets updated', { icon: '✨' });
    window.fsRefresh();
  });

  el.querySelector('#install')?.addEventListener('click', async () => {
    if (!(await promptInstall())) toast('Use the steps below to add it to your home screen', { icon: '📲' });
  });

  el.querySelector('#export').onclick = async () => { if (await exportBackup()) window.fsRefresh(); };
  el.querySelector('#csv').onclick = () => download(`fitstreak-log-${dateKey()}.csv`, toCSV(), 'text/csv');
  el.querySelector('#import').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || !data.profile || !data.days) throw new Error('Not a FitStreak backup');
      if (await confirmDialog('This replaces all data on this device with the backup. Continue?', { ok: 'Import', danger: true })) {
        store.replaceAll(data);
        applyTheme();
        toast('Backup restored', { icon: '✅' });
        go('home');
      }
    } catch (err) { toast(`Import failed: ${err.message}`, { icon: '⚠️', type: 'error' }); }
  };
  el.querySelector('#reset').onclick = async () => {
    if (await confirmDialog('Erase every workout, weigh-in, food log, streak and friend from this device? This cannot be undone.', { ok: 'Erase everything', danger: true })) {
      if (await confirmDialog('Really erase everything?', { ok: 'Yes, erase', danger: true, title: 'Last chance' })) {
        store.resetAll(); location.hash = '#/home'; location.reload();
      }
    }
  };
}

function download(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('Downloaded ' + name, { icon: '⬇️' });
}

function toCSV() {
  const s = store.get();
  const u = s.profile.units;
  const rows = [['date', `weight_${u}`, 'body_fat', 'steps', 'resting_hr', 'sleep_hours', 'sleep_quality', 'bathroom_1', 'bathroom_2', 'water', 'calories', 'protein_g', 'carbs_g', 'fat_g', 'workouts', 'workout_minutes', 'mood', 'energy', 'notes']];
  const keys = [...new Set([...Object.keys(s.days), ...s.workouts.map(x => x.date)])].sort();
  for (const k of keys) {
    const d = s.days[k] || store.emptyDay();
    const f = (d.foods || []).reduce((a, x) => { const n = x.servings || 1; a.c += x.cal * n; a.p += x.protein * n; a.cb += x.carbs * n; a.f += x.fat * n; return a; }, { c: 0, p: 0, cb: 0, f: 0 });
    const ws = s.workouts.filter(x => x.date === k);
    rows.push([k, d.weight != null ? (Math.round(w(d.weight, d.weightUnit) * 10) / 10) : '', d.bodyFat ?? '', d.steps ?? '', d.rhr ?? '', d.sleep?.hours ?? '', d.sleep?.quality ?? '', d.bathroom?.n1 || 0, d.bathroom?.n2 || 0, d.water || 0,
      Math.round(f.c), Math.round(f.p), Math.round(f.cb), Math.round(f.f), ws.length, ws.reduce((a, x) => a + x.durationMin, 0), d.mood ?? '', d.energy ?? '', d.notes || '']);
  }
  return rows.map(r => r.map(v => { const t = String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\n');
}

void unit; void heightDisplay;

// ───────────── Lock setup helpers ─────────────
function askNewPin(title = 'Create a 4-digit PIN') {
  return sheet({
    title,
    render(b, close) {
      b.innerHTML = `<p class="muted small" style="margin-top:0">This PIN unlocks FitStreak if Face ID doesn't work. Pick something you won't forget — it can't be recovered.</p>
        <label class="field"><span>PIN</span><input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" id="pin1" autocomplete="off"></label>
        <label class="field"><span>Repeat PIN</span><input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" id="pin2" autocomplete="off"></label>
        <button class="btn primary block" id="pin-save">Save PIN</button>`;
      setTimeout(() => b.querySelector('#pin1').focus(), 250);
      b.querySelector('#pin-save').onclick = () => {
        const a = b.querySelector('#pin1').value, c = b.querySelector('#pin2').value;
        if (!/^\d{4}$/.test(a)) return toast('PIN must be 4 digits', { icon: '✏️' });
        if (a !== c) return toast("PINs don't match", { icon: '⚠️' });
        close(a);
      };
    },
  });
}

async function offerFaceId(direct = false) {
  if (!direct) {
    const yes = await confirmDialog('Use Face ID to unlock FitStreak? Your iPhone will ask to save a passkey — tap Continue.', { ok: 'Use Face ID', cancel: 'Just PIN', title: 'Add Face ID?' });
    if (!yes) return;
  }
  try {
    await enrollFaceId();
    toast('Face ID unlock is on', { icon: '🙂' });
  } catch (e) {
    toast(e.name === 'NotAllowedError' ? 'Face ID setup cancelled' : `Face ID not available here (${e.message})`, { icon: '⚠️', ms: 4000 });
  }
}
