// Welcome screen + app lock (Face ID / Touch ID via passkey, with a PIN backup).
//
// Face ID uses WebAuthn: the phone creates a passkey for this site (saved in your iCloud
// Keychain) and asks for Face ID every time the app unlocks. It's free and needs no server.
// Note: this is a privacy lock for the screen; it stops people opening the app on your phone.

import * as store from './store.js';
import * as gamify from './gamify.js';
import { quoteOfDay } from './data/quotes.js';
import { esc, dateKey, greeting } from './utils.js';

const RELOCK_MINUTES = { 0: 0, 1: 1, 5: 5, 15: 15, 60: 60 };
let hiddenAt = null;
let overlay = null;

function cfg() {
  const s = store.get();
  if (!s.lock) s.lock = { enabled: false, faceId: false, credId: null, pinHash: null, salt: null, relock: 5 };
  return s.lock;
}

// ───────────── Crypto helpers ─────────────
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  return b64(await crypto.subtle.digest('SHA-256', data));
}

export function faceIdSupported() {
  return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
}

export async function faceIdAvailable() {
  try { return faceIdSupported() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
  catch { return false; }
}

/** Create the passkey (prompts Face ID). */
export async function enrollFaceId() {
  const s = store.get();
  const cred = await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'FitStreak', id: location.hostname },
      user: { id: new TextEncoder().encode(s.myId), name: s.profile.name || 'FitStreak user', displayName: s.profile.name || 'FitStreak' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
      attestation: 'none',
    },
  });
  if (!cred) throw new Error('Face ID setup was cancelled');
  const c = cfg();
  c.credId = b64(cred.rawId);
  c.faceId = true;
  store.save();
}

async function verifyFaceId() {
  const c = cfg();
  const res = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: c.credId ? [{ type: 'public-key', id: unb64(c.credId), transports: ['internal', 'hybrid'] }] : [],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  return !!res;
}

export async function setPin(pin) {
  const c = cfg();
  c.salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  c.pinHash = await hashPin(pin, c.salt);
  c.enabled = true;
  store.save();
}

async function checkPin(pin) {
  const c = cfg();
  return c.pinHash && (await hashPin(pin, c.salt)) === c.pinHash;
}

export function disableLock() {
  const s = store.get();
  s.lock = { enabled: false, faceId: false, credId: null, pinHash: null, salt: null, relock: cfg().relock };
  store.save();
}

export function lockEnabled() { return !!cfg().enabled; }
export function lockSettings() { return cfg(); }
export function setRelock(min) { cfg().relock = min; store.save(); }

// ───────────── Welcome / lock overlay ─────────────
function welcomeHTML(locked) {
  const s = store.get();
  const p = s.profile;
  const streak = gamify.dailyStreak();
  const lv = gamify.levelFromXp(s.xp);
  const first = !s.lastWelcome;
  const c = cfg();
  return `
    <div class="welcome-inner">
      <div class="welcome-avatar">${esc(p.avatar || '💪')}</div>
      <div class="welcome-greet">${esc(greeting())}</div>
      <h1 class="welcome-title">${first ? 'Welcome' : 'Welcome back'}${p.name ? `, ${esc(p.name)}` : ''}!</h1>
      <div class="welcome-stats">
        <div><b>🔥 ${streak.count}</b><small>day streak</small></div>
        <div><b>⭐ Lv ${lv.level}</b><small>${esc(lv.name)}</small></div>
        <div><b>${streak.todayDone ? '✅' : '⏳'}</b><small>${streak.todayDone ? 'today done' : 'today to-do'}</small></div>
      </div>
      <p class="welcome-quote">“${esc(quoteOfDay(dateKey()))}”</p>
      ${p.why ? `<p class="welcome-why">🎯 ${esc(p.why)}</p>` : ''}
      ${locked ? `
        <div class="lock-zone">
          <div class="lock-ico">🔒</div>
          ${c.faceId ? '<button class="btn primary block big" id="lk-face">Unlock with Face ID</button>' : ''}
          <div class="pin-wrap" ${c.faceId ? 'hidden' : ''}>
            <div class="pin-dots">${'<i></i>'.repeat(4)}</div>
            <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('')}</div>
          </div>
          ${c.faceId ? '<button class="link" id="lk-use-pin">Use PIN instead</button>' : ''}
          <div class="lock-err" id="lk-err"></div>
          <button class="link small muted" id="lk-forgot">Forgot PIN?</button>
        </div>` : `<button class="btn primary block big" id="wl-go">${streak.todayDone ? "Let's keep it going" : "Let's go"} 💪</button>`}
    </div>`;
}

/** Show the welcome screen; if the lock is on, it doubles as the lock screen. Resolves when dismissed/unlocked. */
export function showWelcome({ force = false } = {}) {
  const s = store.get();
  if (!s.onboarded) return Promise.resolve();
  const locked = lockEnabled();
  if (!locked && !force && s.profile.welcomeScreen === false) return Promise.resolve();
  if (overlay) return Promise.resolve();
  return new Promise(resolve => {
    overlay = document.createElement('div');
    overlay.className = 'welcome' + (locked ? ' locked' : '');
    overlay.innerHTML = welcomeHTML(locked);
    document.body.appendChild(overlay);
    document.body.classList.add('no-scroll', 'app-locked');
    requestAnimationFrame(() => overlay.classList.add('show'));

    const done = () => {
      if (!overlay) return;
      const el = overlay;
      overlay = null;
      s.lastWelcome = Date.now(); store.save();
      el.classList.remove('show');
      document.body.classList.remove('app-locked');
      if (!document.querySelector('.sheet-backdrop')) document.body.classList.remove('no-scroll');
      setTimeout(() => el.remove(), 350);
      resolve();
    };

    if (!locked) {
      overlay.querySelector('#wl-go').onclick = done;
      const t = setTimeout(done, 4500);
      overlay.addEventListener('click', e => { if (!e.target.closest('#wl-go')) { clearTimeout(t); done(); } });
      return;
    }

    const err = overlay.querySelector('#lk-err');
    let pin = '';
    const dots = () => overlay.querySelectorAll('.pin-dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
    overlay.querySelectorAll('[data-k]').forEach(b => b.onclick = async () => {
      const k = b.dataset.k;
      if (k === '⌫') pin = pin.slice(0, -1);
      else if (pin.length < 4) pin += k;
      dots();
      if (pin.length === 4) {
        if (await checkPin(pin)) done();
        else {
          err.textContent = 'Wrong PIN — try again';
          overlay.querySelector('.pin-dots').classList.add('shake');
          setTimeout(() => { pin = ''; dots(); overlay?.querySelector('.pin-dots')?.classList.remove('shake'); }, 450);
        }
      }
    });
    const tryFace = async () => {
      err.textContent = '';
      try { if (await verifyFaceId()) done(); }
      catch (e) { err.textContent = e.name === 'NotAllowedError' ? 'Face ID cancelled — tap to try again or use your PIN' : 'Face ID unavailable — use your PIN'; }
    };
    overlay.querySelector('#lk-face')?.addEventListener('click', tryFace);
    overlay.querySelector('#lk-use-pin')?.addEventListener('click', () => {
      overlay.querySelector('.pin-wrap').hidden = false;
      overlay.querySelector('#lk-use-pin').hidden = true;
    });
    overlay.querySelector('#lk-forgot').onclick = () => {
      err.innerHTML = 'For your privacy the PIN can\'t be bypassed. If you forgot it, you can erase this app\'s data and restore from your backup file. <button class="link" id="lk-erase">Erase & start over</button>';
      overlay.querySelector('#lk-erase').onclick = () => {
        if (confirm('Erase ALL FitStreak data on this phone? You can restore a backup file afterwards from Profile.')) { store.resetAll(); location.reload(); }
      };
    };
  });
}

/** Re-show the lock (or welcome) when returning to the app after a while. */
export function setupRelock(onShown) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (!hiddenAt) return;
    const away = (Date.now() - hiddenAt) / 60000;
    hiddenAt = null;
    const relock = lockEnabled() ? (RELOCK_MINUTES[cfg().relock] ?? 5) : 30; // plain welcome after 30 min away
    if (away >= relock) showWelcome().then(onShown);
  });
}
