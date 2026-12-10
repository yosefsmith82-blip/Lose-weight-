// App shell: router, bottom nav, global listeners, service worker.

import * as store from './store.js';
import * as gamify from './gamify.js';
import { $, $$, dateKey } from './utils.js';
import { toast, celebrate } from './ui.js';
import { addFriend } from './friends.js';
import { friendAddedPrompt } from './views/friends.js';
import { addFoodFromLink } from './views/food.js';
import { FOODS } from './data/foods.js';

/** A food link carries either a built-in food id, or base64url JSON with the label values. */
function parseFoodLink(v) {
  const builtin = FOODS.find(f => f.id === v);
  if (builtin) return builtin;
  try {
    const d = JSON.parse(decodeURIComponent(escape(atob(v.replace(/-/g, '+').replace(/_/g, '/')))));
    const n = x => (Number.isFinite(Number(x)) && Number(x) >= 0 && Number(x) < 10000 ? Number(x) : 0);
    if (!d.name) return null;
    return { name: String(d.name).slice(0, 80), brand: String(d.brand || '').slice(0, 40), serving: String(d.serving || '1 serving').slice(0, 40),
      cal: n(d.cal), protein: n(d.protein), carbs: n(d.carbs), fat: n(d.fat), fiber: n(d.fiber), sugar: n(d.sugar), sodium: n(d.sodium), source: 'link' };
  } catch { return null; }
}

import * as home from './views/home.js';
import * as train from './views/train.js';
import * as session from './views/session.js';
import * as food from './views/food.js';
import * as log from './views/log.js';
import * as friends from './views/friends.js';
import * as profile from './views/profile.js';
import * as progress from './views/progress.js';
import * as calendar from './views/calendar.js';
import { runOnboarding } from './views/onboarding.js';
import { showWelcome, setupRelock } from './lock.js';

const ROUTES = {
  home: { view: home, nav: 'home', title: 'Home' },
  train: { view: train, nav: 'train', title: 'Train' },
  workout: { view: session, nav: null, title: 'Workout', immersive: true },
  food: { view: food, nav: 'food', title: 'Food' },
  log: { view: log, nav: 'log', title: 'Body' },
  friends: { view: friends, nav: 'friends', title: 'Friends' },
  profile: { view: profile, nav: null, title: 'Profile' },
  progress: { view: progress, nav: null, title: 'Progress' },
  calendar: { view: calendar, nav: null, title: 'Calendar' },
};

let current = null;

export function go(path) {
  if (location.hash === '#/' + path) render();
  else location.hash = '#/' + path;
}
window.fsGo = go;

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = h.split('?');
  const [name, ...rest] = path.split('/');
  return { name: name || 'home', params: rest, query: new URLSearchParams(query) };
}

function render() {
  // Friend invite links: index.html#add=CODE
  if (location.hash.startsWith('#add=')) {
    const code = decodeURIComponent(location.hash.slice(5));
    history.replaceState(null, '', location.pathname + location.search + '#/friends');
    try {
      const { friend, isNew } = addFriend(code);
      gamify.checkAchievements();
      // New users finish setup first, then see the "send yours back" prompt.
      if (store.get().onboarded) setTimeout(() => friendAddedPrompt(friend, isNew), 300);
      else { store.get().pendingFriendPrompt = { id: friend.id, isNew }; store.save(); }
    } catch (e) { toast(e.message, { type: 'error', icon: '⚠️' }); }
  }

  // Food links: #addfood=<id or base64 json>&days=YYYY-MM-DD,YYYY-MM-DD
  if (location.hash.startsWith('#addfood=')) {
    const qs = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname + location.search + '#/food');
    const food = parseFoodLink(qs.get('addfood') || '');
    const days = (qs.get('days') || '').split(',').filter(Boolean);
    if (food) setTimeout(() => (store.get().onboarded ? addFoodFromLink(food, days) : toast('Finish setup, then open the food link again', { icon: 'ℹ️' })), 300);
    else toast("That food link didn't work", { icon: '⚠️', type: 'error' });
  }

  const { name, params, query } = parseHash();
  const route = ROUTES[name] || ROUTES.home;
  try { current?.view.unmount?.(); } catch (e) { console.error(e); }
  current = route;

  document.body.classList.toggle('immersive', !!route.immersive);
  $$('.nav-item').forEach(a => a.classList.toggle('active', a.dataset.nav === route.nav));
  document.title = `${route.title} · FitStreak`;

  const main = $('#view');
  main.innerHTML = '';
  main.className = `view view-${name}`;
  route.view.render(main, { params, query });
  window.scrollTo(0, 0);
  updateNavBadges();
}

function updateNavBadges() {
  const s = store.get();
  const badge = $('#nav-workout-badge');
  if (badge) badge.hidden = !s.activeWorkout;
}

/** Re-render the current view (used after data changes from sheets). */
export function refresh() {
  if (!current) return;
  const { params, query } = parseHash();
  const main = $('#view');
  const y = window.scrollY;
  try { current.view.unmount?.(); } catch (e) { console.error(e); }
  main.innerHTML = '';
  current.view.render(main, { params, query });
  window.scrollTo(0, y);
  updateNavBadges();
}
window.fsRefresh = refresh;

// ───────────── Global XP / achievements feedback ─────────────
gamify.onXp(({ amount, reason, levelUp }) => {
  if (amount >= 5 && !reason.startsWith('Achievement') && !reason.startsWith('Daily quest') && !reason.startsWith('Hit') && !reason.startsWith('Walk') && !reason.startsWith('Drink')) toast(`+${amount} XP · ${reason}`, { icon: '⭐', ms: 2000 });
  if (levelUp) {
    const lv = gamify.levelFromXp(store.get().xp);
    setTimeout(() => celebrate({ icon: '🆙', title: `Level ${levelUp}!`, subtitle: `You're now a ${lv.name}. Keep stacking wins.` }), 600);
  }
});

/** Call after any logging action: settles quests, achievements, streak freezes. */
export function afterLog() {
  gamify.settleQuests();
  const newly = gamify.checkAchievements();
  newly.forEach((a, i) => setTimeout(() => toast(`Achievement unlocked: ${a.name}`, { icon: a.icon, ms: 3500 }), 400 + i * 700));
  gamify.reconcile();
}
window.fsAfterLog = afterLog;

// ───────────── Boot ─────────────
async function boot() {
  const restored = await store.restoreFromMirror();
  store.requestPersistence();
  applyTheme();
  window.addEventListener('hashchange', render);
  gamify.reconcile();
  const s = store.get();
  render();

  if (restored) toast('Your data was restored from the backup copy on this phone', { icon: '🛟', ms: 4500 });
  if (s._freezeNotice) {
    toast(`Streak freeze used for ${s._freezeNotice} missed day${s._freezeNotice > 1 ? 's' : ''}. Your streak is safe! 🧊`, { icon: '🧊', ms: 4500 });
    delete s._freezeNotice; store.save();
  }
  if (s._freezeEarned) {
    toast('You earned a streak freeze for your 7-day run! 🧊', { icon: '🧊', ms: 4000 });
    delete s._freezeEarned; store.save();
  }

  if (s.onboarded) showWelcome();
  setupRelock(() => refresh());
  if (!s.onboarded) runOnboarding().then(() => {
    refresh();
    const pend = store.get().pendingFriendPrompt;
    if (pend) {
      delete store.get().pendingFriendPrompt; store.save();
      const f = store.get().friends.find(x => x.id === pend.id);
      if (f) setTimeout(() => friendAddedPrompt(f, pend.isNew), 400);
    }
  });

  // Re-check streaks when the app comes back to the foreground on a new day.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && store.get().lastSeen !== dateKey()) { gamify.reconcile(); refresh(); }
  });

  setupInstallPrompt();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(e => console.warn('SW registration failed', e));
  }
}

export function applyTheme() {
  const t = store.profile().theme || 'dark';
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f7f7f7' : '#131f24');
}

// ───────────── Install prompt (Android / desktop Chrome) ─────────────
let deferredPrompt = null;
function setupInstallPrompt() {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    document.body.classList.add('can-install');
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    document.body.classList.remove('can-install');
    toast('FitStreak installed! Find it on your home screen.', { icon: '📲' });
  });
}

export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  return true;
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

boot();
