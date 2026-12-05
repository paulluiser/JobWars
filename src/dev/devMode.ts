// Developer mode: unlocked with a code in Settings. The code ships in the bundle, so it hides, not secures.
const KEY = 'jobwars-dev-mode';
const CODE = 'Dev.me.123';

export function devMode(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setDevMode(on: boolean) {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
}

/** true if the code was right (dev mode is now on) */
export function tryDevCode(code: string) {
  if (code.trim() !== CODE) return false;
  setDevMode(true);
  return true;
}

/** Settings block: a code field when off, a status line and Turn off button when on. */
export function devSettingsHtml() {
  return devMode()
    ? '<div class="dev-settings"><b>Developer mode on</b> <button data-act="devoff">Turn off</button></div>'
    : '<div class="dev-settings"><label>Developer <input id="dev-code" type="password" autocomplete="off" placeholder="code"></label> <button data-act="devcode">OK</button></div>';
}
