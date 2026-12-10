window.initDecide = ({ sb, room, user, toast }) => {
  const $ = (id) => document.getElementById(id);
  const view = $('decideView'), list = $('polls'), form = $('pollForm');
  const polls = new Map(), votes = new Map();
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function render() {
    list.replaceChildren();
    const all = [...polls.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (!all.length) list.append(el('p', 'empty', 'No polls yet. Ask the room something.'));
    for (const p of all) {
      const v = votes.get(p.id) || new Map(), total = v.size, mine = v.get(user.id);
      const counts = p.options.map((_, i) => [...v.values()].filter((x) => x === i).length);
      const top = Math.max(...counts);
      const card = el('article', 'poll' + (p.closed ? ' closed' : ''));
      const head = el('header');
      head.append(el('h3', '', p.question));
      const meta = el('span', 'pm', total + (total === 1 ? ' vote' : ' votes') + (p.closed ? ', closed' : ''));
      head.append(meta); card.append(head);
      p.options.forEach((o, i) => {
        const b = el('button', 'opt' + (mine === i ? ' mine' : '') + (p.closed && counts[i] === top && top > 0 ? ' win' : ''));
        b.type = 'button'; b.disabled = p.closed;
        const bar = el('i'); bar.style.width = (total ? (counts[i] / total) * 100 : 0) + '%';
        b.append(bar, el('span', 'ot', o), el('span', 'oc', String(counts[i])));
        b.onclick = () => vote(p, i);
        card.append(b);
      });
      if (p.created_by === user.id) {
        const row = el('div', 'prow');
        const c = el('button', 'lnk', p.closed ? 'Reopen' : 'Close poll'); c.type = 'button'; c.onclick = () => setClosed(p, !p.closed);
        const d = el('button', 'lnk', 'Delete'); d.type = 'button'; d.onclick = () => remove(p);
        row.append(c, d); card.append(row);
      }
      list.append(card);
    }
  }
  async function vote(p, i) {
    const m = votes.get(p.id) || new Map(); votes.set(p.id, m);
    const prev = m.get(user.id); m.set(user.id, i); render();
    const { error } = await sb.from('votes').upsert({ poll_id: p.id, room_id: room.id, opt: i, user_id: user.id });
    if (error) { prev == null ? m.delete(user.id) : m.set(user.id, prev); render(); toast(error.message); }
  }
  async function setClosed(p, closed) {
    p.closed = closed; render();
    const { error } = await sb.from('polls').update({ closed }).eq('id', p.id); if (error) toast(error.message);
  }
  async function remove(p) {
    polls.delete(p.id); render();
    const { error } = await sb.from('polls').delete().eq('id', p.id); if (error) toast(error.message);
  }

  form.addEventListener('keydown', (e) => e.stopPropagation());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = $('pq').value.trim();
    const opts = $('po').value.split('\n').map((s) => s.trim().slice(0, 80)).filter(Boolean).slice(0, 8);
    if (!q || opts.length < 2) { toast('Add a question and at least two options'); return; }
    const { data, error } = await sb.from('polls').insert({ room_id: room.id, question: q.slice(0, 140), options: opts }).select().single();
    if (error) { toast(error.message); return; }
    polls.set(data.id, data); $('pq').value = ''; $('po').value = ''; render();
  });

  const ch = sb.channel('decide:' + room.id, { config: { private: true } });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'polls', filter: 'room_id=eq.' + room.id }, (p) => {
    if (p.eventType === 'DELETE') polls.delete(p.old.id); else polls.set(p.new.id, p.new);
    render();
  });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: 'room_id=eq.' + room.id }, (p) => {
    const r = p.eventType === 'DELETE' ? p.old : p.new; const m = votes.get(r.poll_id) || new Map(); votes.set(r.poll_id, m);
    if (p.eventType === 'DELETE') m.delete(r.user_id); else m.set(r.user_id, r.opt);
    render();
  });
  ch.subscribe();

  (async () => {
    const [a, b] = await Promise.all([sb.from('polls').select('*').eq('room_id', room.id), sb.from('votes').select('poll_id,user_id,opt').eq('room_id', room.id)]);
    if (a.error || b.error) toast((a.error || b.error).message);
    (a.data || []).forEach((p) => polls.set(p.id, p));
    (b.data || []).forEach((r) => { const m = votes.get(r.poll_id) || new Map(); votes.set(r.poll_id, m); m.set(r.user_id, r.opt); });
    render();
  })();
  addEventListener('beforeunload', () => sb.removeChannel(ch));
};
