(() => {
  const { createClient } = window.supabase;
  window.sb = createClient(window.QUORUM.url, window.QUORUM.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    realtime: { params: { eventsPerSecond: 30 } }
  });
  window.requireUser = async () => {
    const { data } = await window.sb.auth.getSession();
    if (data.session) return data.session.user;
    location.replace('/login?next=' + encodeURIComponent(location.pathname + location.search));
    return new Promise(() => {});
  };
  window.myProfile = async (user) => {
    const { data } = await window.sb.from('profiles').select('name,color').eq('id', user.id).maybeSingle();
    return data || { name: 'Guest', color: '#ff5a1f' };
  };
})();
