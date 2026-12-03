import { authReady, authUser, clearRecoveryMode, recoveryMode, supabase } from './client';
import { storySyncError } from './storySync';
import { ratingError } from './rating';
import { normalizeDisplayName } from '../net/roomWire';

const esc = (value: string) => value.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
const redirectTo = location.origin + location.pathname;

export function showAccount(panel: HTMLElement, back: () => void) {
  let notice = new URLSearchParams(location.hash.slice(1)).get('error_description') ?? new URLSearchParams(location.search).get('error_description') ?? '';
  let busy = false;
  let name = '';

  const draw = () => {
    panel.classList.add('show', 'wide');
    panel.innerHTML = `<section class="desk-screen account-screen">
      <header class="desk-head"><button data-auth="back" class="back">← Menu</button><h2>Account</h2></header>
      <div class="desk-sheet">
      ${!supabase ? '<p>Account features are unavailable. Guest play still works.</p>' : !authReady ? '<p role="status">Loading account…</p>' : authUser ? `
        <p>Signed in as <b>${esc(authUser.email ?? 'Player')}</b></p>
        <label>Display name <input id="account-name" maxlength="24" value="${esc(name)}" autocomplete="nickname"></label>
        <button data-auth="name" ${busy ? 'disabled' : ''}>Save name</button>
        ${recoveryMode ? `<label>New password <input id="account-password" type="password" minlength="6" autocomplete="new-password"></label><button data-auth="password" ${busy ? 'disabled' : ''}>Set new password</button>` : ''}
        <button data-auth="signout" ${busy ? 'disabled' : ''}>Sign out</button>
      ` : `
        <h3>Sign in to Job Wars</h3>
        <p>Sync your story progress and play ranked matches.</p>
        <button class="primary account-google" data-auth="google" ${busy ? 'disabled' : ''}>Continue with Google</button>
        <p class="account-divider">or sign in with email</p>
        <label>Email <input id="account-email" type="email" autocomplete="email" required></label>
        <label>Password <input id="account-password" type="password" minlength="6" autocomplete="current-password" required></label>
        <button data-auth="signin" ${busy ? 'disabled' : ''}>Sign in</button>
        <button data-auth="signup" ${busy ? 'disabled' : ''}>Create account</button>
        <button data-auth="reset" ${busy ? 'disabled' : ''}>Reset password</button>
      `}
      ${storySyncError ? `<p role="alert">Story sync: ${esc(storySyncError)}</p>` : ''}
      ${ratingError ? `<p role="alert">Rating: ${esc(ratingError)}</p>` : ''}
      ${notice ? `<p role="status">${esc(notice)}</p>` : ''}
      </div></section>`;
  };

  const loadName = async () => {
    if (!supabase || !authUser) return;
    const { data } = await supabase.from('profiles').select('display_name').eq('user_id', authUser.id).maybeSingle();
    if (data && panel.querySelector('.account-screen')) { name = data.display_name ?? ''; draw(); }
  };

  panel.onclick = async (event) => {
    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-auth]')?.dataset.auth;
    if (!action || busy) return;
    if (action === 'back') { back(); return; }
    if (!supabase) return;
    const email = panel.querySelector<HTMLInputElement>('#account-email')?.value.trim() ?? '';
    const password = panel.querySelector<HTMLInputElement>('#account-password')?.value ?? '';
    const displayName = panel.querySelector<HTMLInputElement>('#account-name')?.value.trim() ?? '';
    if (['signin', 'signup', 'reset'].includes(action) && !email) { notice = 'Enter your email address.'; draw(); return; }
    if (['signin', 'signup', 'password'].includes(action) && !password) { notice = 'Enter a password.'; draw(); return; }
    busy = true;
    notice = 'Please wait…';
    draw();
    try {
      if (action === 'google') {
        const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
        if (error) throw error;
        return;
      }
      if (action === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        notice = 'Signed in.';
      } else if (action === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        notice = data.session ? 'Account created.' : 'Check your email to confirm your account.';
      } else if (action === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) throw error;
        notice = 'If this email has an account, a reset link has been sent.';
      } else if (action === 'password') {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        clearRecoveryMode();
        notice = 'Password updated.';
      } else if (action === 'name') {
        const normalized = normalizeDisplayName(displayName);
        if (!normalized) throw new Error('Enter a display name of 1–24 characters.');
        const { error } = await supabase.from('profiles').update({ display_name: normalized }).eq('user_id', authUser!.id);
        if (error) throw error;
        name = normalized;
        notice = 'Name saved.';
      } else if (action === 'signout') {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        notice = 'Signed out.';
      }
    } catch (error) { notice = error instanceof Error ? error.message : 'Could not complete the request.'; }
    busy = false;
    draw();
  };
  draw();
  void loadName();
}
