(async () => {
  const $ = (id) => document.getElementById(id);
  const user = await window.requireUser();
  const prof = await window.myProfile(user);
  $('hello').textContent = 'Hello, ' + prof.name;
  const msg = (t) => { $('msg').textContent = t || ''; };
  const al = document.getElementById('authlink'); if (al) { if (user.is_anonymous) { al.textContent = 'Save your account'; al.href = '/login?mode=up'; } else { al.textContent = 'Account'; al.href = '/app'; } }

  async function load() {
    const { data, error } = await window.sb.from('rooms').select('id,code,name,created_at').order('created_at', { ascending: false });
    const list = $('list'); list.replaceChildren();
    if (error) return msg(error.message);
    if (!data.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'No rooms yet. Start one or join with a code.'; list.append(p); return; }
    const frag = document.createDocumentFragment();
    for (const r of data) {
      const a = document.createElement('a'); a.className = 'room-card'; a.href = '/room?c=' + encodeURIComponent(r.code);
      const b = document.createElement('b'); b.textContent = r.name;
      const c = document.createElement('span'); c.className = 'mono'; c.textContent = r.code;
      a.append(b, c); frag.append(a);
    }
    list.append(frag);
  }
  $('newForm').addEventListener('submit', async (e) => {
    e.preventDefault(); msg('');
    const { data, error } = await window.sb.rpc('create_room', { room_name: $('roomName').value });
    if (error) return msg(error.message);
    location.href = '/room?c=' + encodeURIComponent(data.code);
  });
  $('joinForm').addEventListener('submit', async (e) => {
    e.preventDefault(); msg('');
    const code = $('joinCode').value.trim().toUpperCase();
    if (!/^[A-Z0-9]{6,12}$/.test(code)) return msg('Codes have six to twelve letters or digits.');
    const { data, error } = await window.sb.rpc('join_room', { room_code: code });
    if (error) return msg(error.message);
    if (!data || !data.code) return msg('No room with that code.');
    location.href = '/room?c=' + encodeURIComponent(data.code);
  });
  $('out').onclick = async () => { await window.sb.auth.signOut(); location.href = '/'; };
  load();
})();
