// Friends: share steps only, leaderboard, everything else locked.

import * as store from '../store.js';
import * as gamify from '../gamify.js';
import * as fr from '../friends.js';
import { sheet, toast, confirmDialog, emptyState } from '../ui.js';
import { barChart } from '../charts.js';
import { esc, fmtNum, dateKey, lastNDays } from '../utils.js';

let board = 'today';

const LOCKED = [
  ['⚖️', 'Weight'], ['🍽️', 'Food & calories'], ['🏋️', 'Workouts'], ['😴', 'Sleep'],
  ['❤️', 'Heart rate'], ['🚽', 'Bathroom'], ['📝', 'Notes & mood'], ['🔥', 'Streak & XP'],
];

export function render(el) {
  const s = store.get();
  const me = fr.me();
  const today = dateKey();
  const people = [me, ...s.friends];
  const score = (pp) => board === 'today' ? fr.stepsOn(pp, today) : fr.weekSteps(pp);
  const ranked = people.slice().sort((a, b) => score(b) - score(a));
  const myRank = ranked.findIndex(pp => pp.isMe) + 1;

  el.innerHTML = `
    <header class="topbar"><h1 class="h-title">Friends</h1><button class="btn small primary" id="add-friend">+ Add friend</button></header>

    <section class="card privacy-card">
      <div class="row gap"><div class="lock-big">🔒</div>
        <div><h3 style="margin:0">Friends only see your steps</h3>
        <p class="muted small" style="margin:4px 0 0">Everything else stays locked on your phone. It's never put in your share code, so there's no way for anyone to see it.</p></div></div>
      <div class="share-scope">
        <div class="scope-item shared"><span>👟</span>Steps <b>✓ shared</b></div>
        ${LOCKED.map(([i, n]) => `<div class="scope-item locked"><span>${i}</span>${n} <b>🔒</b></div>`).join('')}
      </div>
    </section>

    <section class="card me-card">
      <div class="row between">
        <div class="row gap"><div class="avatar">${esc(me.emoji)}</div><div><b>${esc(me.name)}</b> <span class="muted small">(you)</span><div class="muted small">${fmtNum(fr.stepsOn(me, today))} steps today</div></div></div>
        <button class="btn small ghost" id="edit-me">Edit</button>
      </div>
      <button class="btn primary block" id="share">📤 Invite a friend (send my link)</button>
      <p class="muted small" style="margin-bottom:0">Text your link to a friend — tapping it adds you to their leaderboard. Ask them to send theirs back so you see them too. Re-send your link any time to update your step count on their phone.</p>
    </section>

    ${s.friends.length ? `
    <section class="card">
      <div class="row between"><h3>🏆 Leaderboard</h3>
        <div class="seg tiny-seg"><button data-b="today" class="${board === 'today' ? 'on' : ''}">Today</button><button data-b="week" class="${board === 'week' ? 'on' : ''}">7 days</button></div></div>
      <ol class="leaderboard">
        ${ranked.map((pp, i) => {
          const v = score(pp);
          const goal = board === 'today' ? pp.goal || 10000 : (pp.goal || 10000) * 7;
          return `<li class="${pp.isMe ? 'me' : ''}" ${pp.isMe ? '' : `data-friend="${esc(pp.id)}"`}>
            <span class="rank r${i + 1}">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
            <span class="avatar sm">${esc(pp.emoji)}</span>
            <div class="grow"><div><b>${esc(pp.name)}</b>${pp.isMe ? ' <span class="muted small">(you)</span>' : ''}</div>
              <div class="progress"><div style="width:${Math.min(100, (v / goal) * 100)}%;background:var(--blue)"></div></div></div>
            <b class="lb-steps">${fmtNum(v)}</b></li>`;
        }).join('')}
      </ol>
      <p class="muted small" style="margin-bottom:0">You're #${myRank} of ${ranked.length}. Friends' numbers are as of the last time they shared.</p>
    </section>

    ${s.friends.map(f => `
      <section class="card friend-card" data-friend="${esc(f.id)}">
        <div class="row between">
          <div class="row gap"><div class="avatar">${esc(f.emoji)}</div>
            <div><b>${esc(f.name)}</b><div class="muted small">Updated ${timeAgo(f.updatedAt)}</div></div></div>
          <div class="friend-steps"><b>${fmtNum(fr.stepsOn(f, today))}</b><small>today</small></div>
        </div>
        ${barChart(lastNDays(7).map(k => ({ key: k, value: f.steps?.[k] || 0 })), { height: 90, goal: f.goal, color: 'var(--blue)', labelFn: k => ['S', 'M', 'T', 'W', 'T', 'F', 'S'][new Date(k + 'T12:00').getDay()] })}
        <div class="locked-row">${LOCKED.slice(0, 6).map(([i, n]) => `<span title="${n} is private">${i}🔒</span>`).join('')}</div>
      </section>`).join('')}
    ` : `<section class="card">${emptyState('🤝', 'No friends yet', 'Share your link with a friend and ask them to share theirs with you. Compete on steps — nothing else is shared.')}</section>`}
  `;

  el.querySelector('#add-friend').onclick = addFriendSheet;
  el.querySelector('#share').onclick = shareMine;
  el.querySelector('#edit-me').onclick = editMe;
  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { board = b.dataset.b; window.fsRefresh(); });
  el.querySelectorAll('[data-friend]').forEach(c => c.onclick = () => friendMenu(c.dataset.friend));
}

function timeAgo(t) {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}

export async function shareMine() {
  const p = store.profile();
  if (!p.name) { await editMe(); if (!store.profile().name) return; }
  const link = fr.myShareLink();
  const code = fr.myShareCode();
  const text = `Add me on FitStreak and let's compete on steps! 👟\nTap the link to add me (only steps are shared). On iPhone, open it in Safari and tap Share → Add to Home Screen to install the app.`;
  if (navigator.share) {
    try { await navigator.share({ title: 'Add me on FitStreak', text, url: link }); toast('Link sent! They\'ll be added when you open theirs.', { icon: '🤝' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  sheet({
    title: 'Invite a friend',
    render(b) {
      b.innerHTML = `
        <p class="muted small" style="margin-top:0">Text this link to a friend. When they tap it, you're added to their friends list automatically — even if they've never used FitStreak. It contains <b>only</b> your name, avatar and daily steps.</p>
        <label class="field"><span>Your invite link</span><textarea readonly rows="3" id="sh-link">${esc(link)}</textarea></label>
        <button class="btn primary block" id="sh-copy-link">📋 Copy link</button>
        <a class="btn ghost block" href="sms:?&body=${encodeURIComponent(text + '\n' + link)}">💬 Send as text message</a>
        <details style="margin-top:12px"><summary class="muted small">Show code instead</summary>
        <textarea readonly rows="3" id="sh-code">${esc(code)}</textarea>
        <button class="btn ghost block" id="sh-copy-code">📋 Copy code</button></details>`;
      const copy = async (txt) => {
        try { await navigator.clipboard.writeText(txt); toast('Copied! Paste it in a text to your friend.', { icon: '📋' }); }
        catch { b.querySelector('#sh-link').select(); toast('Select the text and copy it manually', { icon: '✏️' }); }
      };
      b.querySelector('#sh-copy-link').onclick = () => copy(`${text}\n${link}`);
      b.querySelector('#sh-copy-code').onclick = () => copy(code);
    },
  });
}

/** Shown after opening a friend's link: confirm and ask to send your link back. */
export function friendAddedPrompt(friend, isNew) {
  sheet({
    title: '',
    render(b, close) {
      b.innerHTML = `<div class="celebrate">
        <div class="celebrate-icon">${esc(friend.emoji)}</div>
        <h2>${isNew ? `${esc(friend.name)} is now your friend!` : `${esc(friend.name)}'s steps updated`}</h2>
        <p class="muted">You can see ${esc(friend.name)}'s steps on your leaderboard.${isNew ? ` To show up on <b>their</b> leaderboard too, send your link back.` : ''}</p>
        ${isNew ? '<button class="btn primary block big" id="fa-back">📤 Send my link back</button>' : ''}
        <button class="btn ghost block" id="fa-later">${isNew ? 'Maybe later' : 'Got it'}</button></div>`;
      b.querySelector('#fa-back')?.addEventListener('click', () => { close(); shareMine(); });
      b.querySelector('#fa-later').onclick = () => { close(); window.fsRefresh(); };
    },
  });
}

function addFriendSheet() {
  sheet({
    title: 'Add a friend',
    render(b, close) {
      b.innerHTML = `
        <p class="muted small" style="margin-top:0">Ask your friend to tap <b>Share my steps</b> in their FitStreak app and send you the link or code. Opening the link adds them automatically — or paste it here.</p>
        <label class="field"><span>Friend's link or code</span><textarea id="af-code" rows="4" placeholder="FS1.eyJ2Ijox…"></textarea></label>
        <div class="row gap">
          <button class="btn ghost" id="af-paste">📋 Paste</button>
          <button class="btn primary grow" id="af-add">Add friend</button>
        </div>`;
      const ta = b.querySelector('#af-code');
      b.querySelector('#af-paste').onclick = async () => {
        try { ta.value = await navigator.clipboard.readText(); } catch { toast('Long-press the box and choose Paste', { icon: '✏️' }); }
      };
      b.querySelector('#af-add').onclick = () => {
        try {
          const { friend, isNew } = fr.addFriend(ta.value);
          toast(isNew ? `${friend.name} added!` : `${friend.name}'s steps updated`, { icon: '🤝' });
          gamify.checkAchievements();
          close(); window.fsRefresh();
        } catch (e) { toast(e.message, { icon: '⚠️', type: 'error' }); }
      };
    },
  });
}

function friendMenu(id) {
  const f = store.get().friends.find(x => x.id === id);
  if (!f) return;
  sheet({
    title: `${f.emoji} ${f.name}`,
    render(b, close) {
      const week = fr.weekSteps(f);
      b.innerHTML = `
        <div class="stats-grid">
          <div class="stat"><b>${fmtNum(fr.stepsOn(f))}</b><small>today</small></div>
          <div class="stat"><b>${fmtNum(week)}</b><small>last 7 days</small></div>
          <div class="stat"><b>${fmtNum(Math.round(week / 7))}</b><small>daily avg</small></div>
        </div>
        <p class="muted small">🔒 You can only see ${esc(f.name)}'s steps. Their weight, food, workouts and everything else are private.</p>
        <p class="muted small">To see newer numbers, ask ${esc(f.name)} to share their link again.</p>
        <button class="btn danger ghost block" id="rm">Remove friend</button>`;
      b.querySelector('#rm').onclick = async () => {
        if (await confirmDialog(`Remove ${f.name} from your friends?`, { ok: 'Remove', danger: true })) {
          fr.removeFriend(id); close(); window.fsRefresh();
        }
      };
    },
  });
}

const AVATARS = ['🙂', '😎', '💪', '🔥', '🦁', '🐺', '🦅', '🐻', '🦊', '🐯', '🏃', '🚴', '🏋️', '⚡', '🌟', '👑', '🦄', '🐸', '🐼', '🤖'];

export function editMe() {
  const p = store.profile();
  return sheet({
    title: 'Your public profile',
    render(b, close) {
      let emoji = p.avatar || '🙂';
      b.innerHTML = `
        <p class="muted small" style="margin-top:0">This name and avatar are what friends see next to your steps.</p>
        <label class="field"><span>Display name</span><input id="em-name" maxlength="30" value="${esc(p.name)}" placeholder="Your name"></label>
        <div class="field"><span>Avatar</span><div class="avatar-pick">${AVATARS.map(a => `<button data-a="${a}" class="${a === emoji ? 'on' : ''}">${a}</button>`).join('')}</div></div>
        <button class="btn primary block" id="em-save">Save</button>`;
      b.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { emoji = x.dataset.a; b.querySelectorAll('[data-a]').forEach(y => y.classList.toggle('on', y === x)); });
      b.querySelector('#em-save').onclick = () => {
        store.updateProfile({ name: b.querySelector('#em-name').value.trim(), avatar: emoji });
        close(); window.fsRefresh();
      };
    },
  });
}
