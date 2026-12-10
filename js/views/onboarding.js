// First-launch onboarding: name, body stats, goal, program → personalized targets.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import { PROGRAMS, dayMinutes } from '../data/programs.js';
import { ACTIVITY, recommend } from '../nutrition.js';
import { sheet, confetti } from '../ui.js';
import { esc, fmtNum, dateKey } from '../utils.js';

const AVATARS = ['🙂', '😎', '💪', '🔥', '🦁', '🐺', '🦅', '🐻', '🦊', '🐯', '🏃', '🏋️', '⚡', '🌟', '👑', '🦄'];

export function runOnboarding() {
  const draft = {
    name: '', avatar: '💪', units: 'lb', sex: 'male', age: '', ft: '', inch: '', cm: '',
    weight: '', goalWeight: '', goal: 'lose', activity: 'moderate', workoutsPerWeek: 4, programId: 'ppl', weeklyRate: 1,
  };
  let step = 0;
  const STEPS = 5;

  return sheet({
    title: '',
    full: true,
    render(b, close) {
      const draw = () => {
        const dots = `<div class="ob-dots">${Array.from({ length: STEPS }, (_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
        let html = '';
        if (step === 0) html = `
          <div class="ob-hero"><div class="ob-flame">🔥</div><h1>Welcome to FitStreak</h1>
          <p class="muted">Your gym coach, food tracker and body log in one — built to keep you consistent, one day at a time.</p></div>
          <ul class="ob-features">
            <li>🏋️ Gym programs with sets, reps, rest timers & how-to videos</li>
            <li>📷 Scan barcodes to log calories & protein instantly</li>
            <li>⚖️ Track weight, steps, sleep, heart rate & bathroom</li>
            <li>🔥 Streaks, XP, levels & achievements</li>
            <li>🤝 Compete with friends on steps — everything else stays private</li>
          </ul>
          <button class="btn primary block big" data-next>Let's go</button>`;
        if (step === 1) html = `
          <h2>What should we call you?</h2>
          <label class="field"><span>Name</span><input id="ob-name" maxlength="30" value="${esc(draft.name)}" placeholder="Your first name"></label>
          <div class="field"><span>Pick an avatar</span><div class="avatar-pick">${AVATARS.map(a => `<button data-a="${a}" class="${a === draft.avatar ? 'on' : ''}">${a}</button>`).join('')}</div></div>
          <div class="field"><span>Units</span><div class="seg"><button data-u="lb" class="${draft.units === 'lb' ? 'on' : ''}">lb · ft/in</button><button data-u="kg" class="${draft.units === 'kg' ? 'on' : ''}">kg · cm</button></div></div>
          <button class="btn primary block big" data-next>Continue</button>`;
        if (step === 2) html = `
          <h2>About you</h2>
          <p class="muted small">Used only on your device to calculate your calorie and protein targets.</p>
          <div class="grid2">
            <label class="field"><span>Sex</span><select id="ob-sex"><option value="male" ${draft.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${draft.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
            <label class="field"><span>Age</span><input type="number" inputmode="numeric" id="ob-age" value="${esc(draft.age)}"></label>
          </div>
          ${draft.units === 'kg'
            ? `<label class="field"><span>Height</span><div class="input-unit"><input type="number" inputmode="decimal" id="ob-cm" value="${esc(draft.cm)}"><em>cm</em></div></label>`
            : `<label class="field"><span>Height</span><div class="row gap-s"><div class="input-unit grow"><input type="number" inputmode="numeric" id="ob-ft" value="${esc(draft.ft)}" placeholder="5"><em>ft</em></div><div class="input-unit grow"><input type="number" inputmode="numeric" id="ob-in" value="${esc(draft.inch)}" placeholder="10"><em>in</em></div></div></label>`}
          <div class="grid2">
            <label class="field"><span>Current weight</span><div class="input-unit"><input type="number" inputmode="decimal" step="0.1" id="ob-w" value="${esc(draft.weight)}"><em>${draft.units}</em></div></label>
            <label class="field"><span>Goal weight</span><div class="input-unit"><input type="number" inputmode="decimal" step="0.1" id="ob-gw" value="${esc(draft.goalWeight)}"><em>${draft.units}</em></div></label>
          </div>
          <label class="field"><span>Activity level (outside the gym)</span><select id="ob-act">${Object.entries(ACTIVITY).map(([k, a]) => `<option value="${k}" ${draft.activity === k ? 'selected' : ''}>${a.label} — ${a.desc}</option>`).join('')}</select></label>
          <button class="btn primary block big" data-next>Continue</button>`;
        if (step === 3) html = `
          <h2>Pick your gym program</h2>
          <p class="muted small">You can switch any time from the Train tab.</p>
          ${PROGRAMS.map(p => `<button class="card program-option ${p.id === draft.programId ? 'selected' : ''}" data-p="${p.id}">
            <div class="row between"><b>${p.emoji} ${esc(p.name)}</b><span class="pill">${p.perWeek}×/wk · ~${Math.round(p.days.reduce((a, d) => a + dayMinutes(d), 0) / p.days.length)} min</span></div>
            <div class="muted small">${esc(p.level)} · ${esc(p.goal)}</div></button>`).join('')}
          <label class="field"><span>How many days a week will you go?</span>
            <div class="chips">${[2, 3, 4, 5, 6].map(n => `<button class="chip ${draft.workoutsPerWeek === n ? 'on' : ''}" data-wpw="${n}">${n}</button>`).join('')}</div></label>
          <button class="btn primary block big" data-next>Continue</button>`;
        if (step === 4) {
          const prof = buildProfile();
          const rec = draft.weight ? recommend(prof, Number(draft.weight), draft.units) : null;
          html = `
            <div class="ob-hero"><div class="ob-flame">🎯</div><h2>Your daily plan</h2></div>
            ${rec ? `
              <div class="plan-grid">
                <div><b>${fmtNum(rec.cal)}</b><small>calories</small></div>
                <div><b>${rec.protein}g</b><small>protein</small></div>
                <div><b>${rec.carbs}g</b><small>carbs</small></div>
                <div><b>${rec.fat}g</b><small>fat</small></div>
                <div><b>${fmtNum(prof.stepGoal)}</b><small>steps</small></div>
                <div><b>${draft.workoutsPerWeek}×</b><small>gym / week</small></div>
              </div>
              <p class="muted small">Maintenance ≈ ${fmtNum(rec.tdee)} kcal/day. ${draft.goal === 'lose' ? `Eating ${fmtNum(rec.cal)} puts you on track to lose about ${draft.weeklyRate} ${draft.units}/week.` : ''} High protein protects your muscle while you lose fat.</p>`
            : '<p class="muted">Add your weight, height and age to get personalized targets. We\'ll use sensible defaults for now — you can change them any time in Profile.</p>'}
            <div class="field"><span>Weight-loss pace</span><div class="chips">${(draft.units === 'kg' ? [0.25, 0.5, 0.75, 1] : [0.5, 1, 1.5, 2]).map(r => `<button class="chip ${draft.weeklyRate === r ? 'on' : ''}" data-rate="${r}">${r} ${draft.units}/wk</button>`).join('')}</div></div>
            <div class="callout">🔥 <b>How streaks work:</b> each day, finish a workout <b>or</b> log 3 things (food, weight, steps, sleep, water…). Every 7 days earns a 🧊 freeze that saves your streak if you miss a day.</div>
            <button class="btn primary block big" id="ob-finish">Start my streak</button>`;
        }
        b.innerHTML = dots + `<div class="ob-step">${html}</div>` + (step > 0 ? '<button class="link block center" data-back style="margin-top:12px">Back</button>' : '');

        b.querySelector('[data-next]')?.addEventListener('click', () => { collect(); step++; draw(); });
        b.querySelector('[data-back]')?.addEventListener('click', () => { collect(); step--; draw(); });
        b.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { collect(); draft.avatar = x.dataset.a; draw(); });
        b.querySelectorAll('[data-u]').forEach(x => x.onclick = () => { collect(); draft.units = x.dataset.u; draft.weeklyRate = draft.units === 'kg' ? 0.5 : 1; draw(); });
        b.querySelectorAll('[data-p]').forEach(x => x.onclick = () => { draft.programId = x.dataset.p; const pr = PROGRAMS.find(p => p.id === draft.programId); draft.workoutsPerWeek = Math.min(pr.perWeek, 5); draw(); });
        b.querySelectorAll('[data-wpw]').forEach(x => x.onclick = () => { draft.workoutsPerWeek = Number(x.dataset.wpw); draw(); });
        b.querySelectorAll('[data-rate]').forEach(x => x.onclick = () => { draft.weeklyRate = Number(x.dataset.rate); draw(); });
        b.querySelector('#ob-finish')?.addEventListener('click', finish);
      };

      const collect = () => {
        const v = id => b.querySelector(id)?.value;
        if (b.querySelector('#ob-name')) draft.name = v('#ob-name').trim();
        if (b.querySelector('#ob-sex')) {
          draft.sex = v('#ob-sex'); draft.age = v('#ob-age'); draft.weight = v('#ob-w'); draft.goalWeight = v('#ob-gw'); draft.activity = v('#ob-act');
          if (b.querySelector('#ob-cm')) draft.cm = v('#ob-cm'); else { draft.ft = v('#ob-ft'); draft.inch = v('#ob-in'); }
          draft.goal = draft.goalWeight && draft.weight && Number(draft.goalWeight) > Number(draft.weight) ? 'gain' : draft.goalWeight && Number(draft.goalWeight) === Number(draft.weight) ? 'maintain' : 'lose';
        }
      };

      const buildProfile = () => {
        const heightCm = draft.units === 'kg' ? Number(draft.cm) || null : ((Number(draft.ft) || 0) * 12 + (Number(draft.inch) || 0)) * 2.54 || null;
        return {
          ...store.profile(),
          name: draft.name, avatar: draft.avatar, units: draft.units, sex: draft.sex, age: Number(draft.age) || null, heightCm,
          activity: draft.activity, goal: draft.goal, startWeight: Number(draft.weight) || null, goalWeight: Number(draft.goalWeight) || null,
          weeklyRate: draft.weeklyRate, workoutsPerWeek: draft.workoutsPerWeek, programId: draft.programId, programDayIndex: 0,
          stepGoal: draft.activity === 'sedentary' ? 7500 : 10000,
        };
      };

      const finish = () => {
        const prof = buildProfile();
        const rec = prof.startWeight ? recommend(prof, prof.startWeight, prof.units) : null;
        if (rec) Object.assign(prof, { calorieGoal: rec.cal, proteinGoal: rec.protein, carbGoal: rec.carbs, fatGoal: rec.fat });
        const s = store.get();
        s.profile = prof;
        s.onboarded = true;
        if (prof.startWeight) store.updateDay(dateKey(), d => { d.weight = prof.startWeight; d.weightUnit = prof.units; });
        store.save();
        gamify.awardXP(20, 'Profile set up', 'onboarding');
        confetti();
        close(true);
      };

      draw();
    },
  }).then(() => {
    // If dismissed early, still mark onboarded so it doesn't nag every launch.
    const s = store.get();
    if (!s.onboarded) { s.onboarded = true; store.save(); }
  });
}
