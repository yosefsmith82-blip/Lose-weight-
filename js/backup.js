// One-tap backup: saves a file you can keep in iCloud Drive / Google Drive / Files.

import * as store from './store.js';
import { toast } from './ui.js';
import { dateKey } from './utils.js';

export async function exportBackup() {
  const name = `fitstreak-backup-${dateKey()}.json`;
  const json = store.exportJSON();
  const file = new File([json], name, { type: 'application/json' });
  // iPhone/Android: open the share sheet so you can tap "Save to Files" (iCloud Drive) or Drive.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'FitStreak backup' });
      store.markBackup();
      toast('Backup saved 👍 Keep it in iCloud Drive / Files', { icon: '🛟', ms: 3500 });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  store.markBackup();
  toast('Backup downloaded: ' + name, { icon: '🛟' });
  return true;
}

export function daysSinceBackup() {
  const t = store.get().lastBackup;
  return t ? Math.floor((Date.now() - t) / 86400000) : null;
}

/** Show a reminder once you have a few days of data and no backup in the last 7 days. */
export function needsBackupReminder() {
  const s = store.get();
  const amount = Object.keys(s.days).length + s.workouts.length;
  const d = daysSinceBackup();
  return amount >= 3 && (d === null || d >= 7);
}
