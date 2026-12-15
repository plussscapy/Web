// A visit is one active browser session. Internal navigation and reloads do not count.
const visitsKey = "trendlens.install.visits";
const sessionKey = "trendlens.install.session";
const snoozeKey = "trendlens.install.snooze";
const month = 30 * 86400000;

export function installReminderEligible(storage: Storage, session: Storage, dismissedKey: string, now: number) {
  if (storage.getItem(dismissedKey)) return false;
  let count = Number(storage.getItem(visitsKey)) || 0;
  if (!session.getItem(sessionKey)) {
    session.setItem(sessionKey, "1");
    storage.setItem(visitsKey, String(++count));
  }
  return count >= 3 && now >= Number(storage.getItem(snoozeKey));
}

export function snoozeInstallReminder(storage: Storage) {
  storage.setItem(snoozeKey, String(Date.now() + month));
}
