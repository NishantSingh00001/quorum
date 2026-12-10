(() => {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const next = (() => { const n = q.get('next') || '/app'; return n.startsWith('/') && !n.startsWith('//') ? n : '/app'; })();
  let up = q.get('mode') === 'up', guestUser = false;
  const msg = (t, ok) => { $('msg').textContent = t || ''; $('msg').className = ok ? 'ok' : 'err'; };
  function mode(u) {
    up = u;
    $('mIn').setAttribute('aria-pressed', String(!u)); $('mUp').setAttribute('aria-pressed', String(u));
    $('nameWrap').classList.toggle('hidden', !u);
    $('title').textContent = u ? 'Create your account' : 'Sign in';
    $('go').textContent = u ? 'Create account' : 'Sign in';
    $('pw').autocomplete = u ? 'new-password' : 'current-password';
    msg('');
  }
  $('mIn').onclick = () => mode(false); $('mUp').onclick = () => mode(true);
  mode(up);
  window.sb.auth.getSession().then(async ({ data }) => { let u = data.session && data.session.user; if (u) { const chk = await window.sb.auth.getUser(); if (chk.error || !chk.data.user) { await window.sb.auth.signOut({ scope: 'local' }); u = null; } else u = chk.data.user; } if (u && !u.is_anonymous) location.replace(next); else if (u) { guestUser = true; msg('You are a guest. Create an account to keep your rooms, or sign in to an existing one.', true); } });

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('email').value.trim(), password = $('pw').value;
    if (!email || password.length < 8) return msg('Use your email and a password of at least 8 characters.');
    $('go').disabled = true; msg('');
    try {
      if (up) {
        const name = $('name').value.trim().slice(0, 40);
        if (guestUser) {
          const { error } = await window.sb.auth.updateUser({ email, password, data: { name } });
          if (error) throw error;
          if (name) await window.sb.from('profiles').update({ name }).eq('id', (await window.sb.auth.getUser()).data.user.id);
          const { data: s } = await window.sb.auth.getSession();
          if (!s.session || s.session.user.is_anonymous) return msg('Check your inbox to confirm your email, then sign in.', true);
        } else {
          const { data, error } = await window.sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + '/app' } });
          if (error) throw error;
          if (!data.session) return msg('Check your inbox to confirm your email, then sign in.', true);
        }
      } else {
        const { error } = await window.sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      location.replace(next);
    } catch (err) { msg(err.message || 'Something went wrong.'); }
    finally { $('go').disabled = false; }
  });

  async function guest() {
    msg('');
    if (guestUser) return location.replace(next);
    const { error } = await window.sb.auth.signInAnonymously({ options: { data: { name: 'Guest' } } });
    if (error) return msg(error.message.includes('disabled') ? 'Guest access is switched off for this project. Create an account instead.' : error.message);
    location.replace(next);
  }
  document.querySelectorAll('.oauth button').forEach((b) => { b.onclick = async () => {
    msg('');
    const opts = { redirectTo: location.origin + '/login?next=' + encodeURIComponent(next), scopes: b.dataset.p === 'azure' ? 'email profile' : undefined };
    const { error } = guestUser ? await window.sb.auth.linkIdentity({ provider: b.dataset.p, options: opts }) : await window.sb.auth.signInWithOAuth({ provider: b.dataset.p, options: opts });
    if (error) msg(/not enabled|unsupported/i.test(error.message) ? b.textContent + ' sign in is not switched on for this project yet.' : error.message);
  }; });
  $('guest').onclick = guest;
  if (q.get('guest')) guest();
})();
