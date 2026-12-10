(() => {
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const next = (() => { const n = q.get('next') || '/app'; return n.startsWith('/') && !n.startsWith('//') ? n : '/app'; })();
  let up = q.get('mode') === 'up';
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
  window.sb.auth.getSession().then(({ data }) => { if (data.session) location.replace(next); });

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('email').value.trim(), password = $('pw').value;
    if (!email || password.length < 8) return msg('Use your email and a password of at least 8 characters.');
    $('go').disabled = true; msg('');
    try {
      if (up) {
        const name = $('name').value.trim().slice(0, 40);
        const { data, error } = await window.sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + '/app' } });
        if (error) throw error;
        if (!data.session) return msg('Check your inbox to confirm your email, then sign in.', true);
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
    const { error } = await window.sb.auth.signInAnonymously({ options: { data: { name: 'Guest' } } });
    if (error) return msg(error.message.includes('disabled') ? 'Guest access is switched off for this project. Create an account instead.' : error.message);
    location.replace(next);
  }
  $('guest').onclick = guest;
  if (q.get('guest')) guest();
})();
