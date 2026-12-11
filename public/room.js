(async () => {
  const $ = (id) => document.getElementById(id);
  const sb = window.sb;
  const user = await window.requireUser();
  const prof = await window.myProfile(user);
  if (!prof.name || prof.name === 'Guest') prof.name = 'Guest ' + user.id.slice(0, 3).toUpperCase();
  const params = new URLSearchParams(location.search);
  const code = (params.get('c') || '').toUpperCase();
  const toast = (t) => { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2200); };
  if (!/^[A-Z0-9]{6,12}$/.test(code)) { location.replace('/app'); return; }
  const joined = await sb.rpc('join_room', { room_code: code });
  if (joined.error || !joined.data || !joined.data.code) { toast(joined.error ? joined.error.message : 'No room with that code'); setTimeout(() => location.replace('/app'), 1800); return; }
  const room = joined.data;
  document.title = room.name + ' | Quorum';
  $('rname').textContent = room.name;
  $('code').textContent = room.code;
  $('code').onclick = async () => {
    const url = location.origin + '/room?c=' + room.code;
    try { await navigator.clipboard.writeText(url); toast('Invite link copied'); } catch { toast(url); }
  };

  const COLORS = ['#d4ff3a', '#ffffff', '#ff6b4a', '#59c3ff', '#ffd24a', '#7b8cff'];
  const NOTE_TEXT = '#0a0c14';
  const canvas = $('board'), ctx = canvas.getContext('2d');
  const items = new Map();
  const peers = new Map();
  const live = new Map();
  let cam = { x: -400, y: -250, s: 1 };
  let tool = 'select', color = COLORS[0];
  let selected = null, editing = null, drag = null, dirty = true, space = false;
  const undo = [];
  const pointers = new Map();
  let zTop = 1;

  /* ---------- data ---------- */
  const { data: rows, error: loadErr } = await sb.from('canvas_items').select('id,kind,data,z,created_by').eq('room_id', room.id).limit(3000);
  if (loadErr) toast(loadErr.message);
  for (const r of rows || []) { items.set(r.id, r); zTop = Math.max(zTop, r.z + 1); }
  if (items.size) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const it of items.values()) { const b = bounds(it); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    const w = canvas.clientWidth || 1000, h = canvas.clientHeight || 600;
    cam.s = Math.min(1.2, Math.max(0.2, Math.min(w / (x1 - x0 + 200), h / (y1 - y0 + 200))));
    cam.x = (x0 + x1) / 2 - w / 2 / cam.s; cam.y = (y0 + y1) / 2 - h / 2 / cam.s;
  }

  const timers = new Map();
  function persist(id) {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(async () => {
      const it = items.get(id); if (!it) return;
      const { error } = await sb.from('canvas_items').update({ data: it.data, z: it.z }).eq('id', id);
      if (error) toast(error.message);
    }, 200));
  }
  async function addItem(kind, data, push = true) {
    const it = { id: crypto.randomUUID(), kind, data, z: zTop++, created_by: user.id };
    items.set(it.id, it); dirty = true;
    const { error } = await sb.from('canvas_items').insert({ id: it.id, room_id: room.id, kind, data, z: it.z });
    if (error) { items.delete(it.id); dirty = true; toast(error.message); return null; }
    if (push) undo.push({ t: 'create', id: it.id });
    return it;
  }
  window.QRoom = { addNote: (text) => addItem('note', { x: Math.round(-300 + Math.random() * 500), y: Math.round(-200 + Math.random() * 300), w: 200, h: 160, text: String(text).slice(0, 500), color }), toast, room, user };
  async function removeItem(id, push = true) {
    const it = items.get(id); if (!it) return;
    items.delete(id); if (selected === id) selected = null; dirty = true;
    if (push) undo.push({ t: 'delete', it });
    const { error } = await sb.from('canvas_items').delete().eq('id', id);
    if (error) toast(error.message);
  }

  /* ---------- realtime ---------- */
  const ch = sb.channel('room:' + room.id, { config: { private: true, presence: { key: user.id }, broadcast: { self: false } } });
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'canvas_items', filter: 'room_id=eq.' + room.id }, (p) => {
    if (p.eventType === 'DELETE') { items.delete(p.old.id); live.delete(p.old.id); if (selected === p.old.id) selected = null; }
    else {
      const r = p.new;
      if (p.eventType === 'UPDATE' && drag && drag.id === r.id) return;
      items.set(r.id, { id: r.id, kind: r.kind, data: r.data, z: r.z, created_by: r.created_by });
      live.delete(r.id); zTop = Math.max(zTop, r.z + 1);
    }
    dirty = true;
  });
  ch.on('broadcast', { event: 'cur' }, ({ payload }) => { const p = peers.get(payload.u) || {}; p.x = payload.x; p.y = payload.y; p.t = performance.now(); peers.set(payload.u, p); dirty = true; });
  ch.on('broadcast', { event: 'live' }, ({ payload }) => {
    const it = items.get(payload.id) || live.get(payload.id);
    if (items.has(payload.id)) { it.data = payload.data; if (payload.z != null) it.z = payload.z; }
    else live.set(payload.id, { id: payload.id, kind: payload.kind, data: payload.data, z: payload.z ?? 1e9, created_by: payload.u });
    dirty = true;
  });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState(); peers.forEach((p, k) => { if (!st[k]) peers.delete(k); });
    const who = $('who'); who.replaceChildren();
    for (const [k, metas] of Object.entries(st)) {
      const m = metas[0]; const pe = peers.get(k) || {}; pe.name = m.name; pe.color = m.color; if (k !== user.id) peers.set(k, pe);
      const a = document.createElement('div'); a.className = 'av'; a.style.background = m.color; a.title = m.name + (k === user.id ? ' (you)' : '');
      a.textContent = (m.name || '?').slice(0, 1).toUpperCase(); who.append(a);
    }
    here = Object.keys(st).length; dirty = true;
  });
  ch.subscribe(async (s) => {
    if (s === 'SUBSCRIBED') await ch.track({ name: prof.name, color: prof.color || COLORS[0] });
    else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') $('st').textContent = 'Reconnecting';
  });
  let here = 1, lastLive = 0, lastCur = 0, lastCount = -1;
  const sendLive = (it, force) => { const n = performance.now(); if (!force && n - lastLive < 50) return; lastLive = n; ch.send({ type: 'broadcast', event: 'live', payload: { id: it.id, kind: it.kind, data: it.data, z: it.z, u: user.id } }); };
  const sendCur = (w) => { const n = performance.now(); if (n - lastCur < 40) return; lastCur = n; ch.send({ type: 'broadcast', event: 'cur', payload: { u: user.id, x: Math.round(w.x), y: Math.round(w.y) } }); };

  /* ---------- geometry ---------- */
  const w2s = (x, y) => ({ x: (x - cam.x) * cam.s, y: (y - cam.y) * cam.s });
  const s2w = (x, y) => ({ x: x / cam.s + cam.x, y: y / cam.s + cam.y });
  function textLines(it) {
    const d = it.data; ctx.font = d.size + 'px Archivo, sans-serif';
    const out = []; for (const para of String(d.text || '').split('\n')) out.push(para);
    return out;
  }
  function wrap(text, maxW, font) {
    ctx.font = font; const out = [];
    for (const para of String(text || '').split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
      }
      out.push(line);
    }
    return out;
  }
  function bounds(it) {
    const d = it.data;
    if (it.kind === 'stroke') { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < d.pts.length; i += 2) { x0 = Math.min(x0, d.pts[i]); x1 = Math.max(x1, d.pts[i]); y0 = Math.min(y0, d.pts[i + 1]); y1 = Math.max(y1, d.pts[i + 1]); } return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    if (it.kind === 'text') { const ls = textLines(it); let w = 20; for (const l of ls) w = Math.max(w, ctx.measureText(l).width); return { x: d.x, y: d.y, w, h: ls.length * d.size * 1.25 }; }
    return { x: d.x, y: d.y, w: d.w, h: d.h };
  }
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy; let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  function hit(w) {
    const arr = [...items.values()].sort((a, b) => b.z - a.z);
    for (const it of arr) {
      if (it.kind === 'stroke') { const p = it.data.pts, r = it.data.width / 2 + 6 / cam.s; for (let i = 0; i + 3 < p.length; i += 2) if (distSeg(w.x, w.y, p[i], p[i + 1], p[i + 2], p[i + 3]) < r) return it; if (p.length === 2 && Math.hypot(w.x - p[0], w.y - p[1]) < r) return it; }
      else { const b = bounds(it); if (w.x >= b.x && w.x <= b.x + b.w && w.y >= b.y && w.y <= b.y + b.h) return it; }
    }
    return null;
  }
  const onHandle = (it, w) => { if (!it || (it.kind !== 'note' && it.kind !== 'shape')) return false; const b = bounds(it), r = 14 / cam.s; return Math.abs(w.x - (b.x + b.w)) < r && Math.abs(w.y - (b.y + b.h)) < r; };

  /* ---------- draw ---------- */
  function resize() {
    const r = $('wrap').getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); dirty = true;
  }
  function drawItem(it) {
    const d = it.data;
    if (it.kind === 'stroke') {
      ctx.strokeStyle = d.color; ctx.lineWidth = d.width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
      ctx.moveTo(d.pts[0], d.pts[1]); if (d.pts.length === 2) ctx.lineTo(d.pts[0] + 0.01, d.pts[1]);
      for (let i = 2; i < d.pts.length; i += 2) ctx.lineTo(d.pts[i], d.pts[i + 1]); ctx.stroke();
    } else if (it.kind === 'shape') {
      ctx.lineWidth = 3; ctx.strokeStyle = d.color; ctx.fillStyle = d.color + '22'; ctx.beginPath();
      if (d.shape === 'ellipse') ctx.ellipse(d.x + d.w / 2, d.y + d.h / 2, Math.abs(d.w / 2), Math.abs(d.h / 2), 0, 0, Math.PI * 2); else ctx.rect(d.x, d.y, d.w, d.h);
      ctx.fill(); ctx.stroke();
    } else if (it.kind === 'note') {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5; ctx.fillStyle = d.color; ctx.fillRect(d.x, d.y, d.w, d.h); ctx.restore();
      if (editing !== it.id) { ctx.fillStyle = NOTE_TEXT; ctx.textBaseline = 'top'; const font = '18px Archivo, sans-serif'; const ls = wrap(d.text, d.w - 24, font); ctx.font = font; ls.forEach((l, i) => { if (12 + i * 23 < d.h - 8) ctx.fillText(l, d.x + 12, d.y + 12 + i * 23); }); }
    } else if (it.kind === 'text') {
      if (editing === it.id) return; ctx.fillStyle = d.color; ctx.textBaseline = 'top'; ctx.font = d.size + 'px Archivo, sans-serif';
      String(d.text || '').split('\n').forEach((l, i) => ctx.fillText(l, d.x, d.y + i * d.size * 1.25));
    }
  }
  function render() {
    const dpr = canvas.width / canvas.clientWidth;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    const gap = 40 * cam.s; if (gap > 8) {
      ctx.fillStyle = '#26262b'; const ox = (-cam.x * cam.s) % gap, oy = (-cam.y * cam.s) % gap;
      for (let x = ox; x < canvas.clientWidth; x += gap) for (let y = oy; y < canvas.clientHeight; y += gap) ctx.fillRect(x, y, 2, 2);
    }
    ctx.setTransform(dpr * cam.s, 0, 0, dpr * cam.s, -cam.x * cam.s * dpr, -cam.y * cam.s * dpr);
    const all = [...items.values(), ...live.values()].sort((a, b) => a.z - b.z);
    for (const it of all) drawItem(it);
    if (selected && items.has(selected)) {
      const b = bounds(items.get(selected)), it = items.get(selected);
      ctx.strokeStyle = '#d4ff3a'; ctx.lineWidth = 2 / cam.s; ctx.setLineDash([6 / cam.s, 4 / cam.s]); ctx.strokeRect(b.x - 4 / cam.s, b.y - 4 / cam.s, b.w + 8 / cam.s, b.h + 8 / cam.s); ctx.setLineDash([]);
      if (it.kind === 'note' || it.kind === 'shape') { ctx.fillStyle = '#d4ff3a'; ctx.fillRect(b.x + b.w - 6 / cam.s, b.y + b.h - 6 / cam.s, 12 / cam.s, 12 / cam.s); }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = performance.now();
    for (const [k, p] of peers) {
      if (p.x == null || now - p.t > 8000) continue; const s = w2s(p.x, p.y);
      ctx.fillStyle = p.color || '#d4ff3a'; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + 14, s.y + 5); ctx.lineTo(s.x + 5, s.y + 14); ctx.closePath(); ctx.fill();
      ctx.font = '700 12px Archivo, sans-serif'; const nm = p.name || 'Guest', tw = ctx.measureText(nm).width;
      ctx.fillRect(s.x + 12, s.y + 14, tw + 12, 20); ctx.fillStyle = '#0a0c14'; ctx.textBaseline = 'middle'; ctx.fillText(nm, s.x + 18, s.y + 24);
    }
    $('zv').textContent = Math.round(cam.s * 100) + '%';
    const sig = here * 10000 + items.size; if (sig !== lastCount && $('st').textContent !== 'Reconnecting') { lastCount = sig; $('st').textContent = 'Live, ' + here + ' here, ' + items.size + ' items'; }
  }
  (function loop() { requestAnimationFrame(loop); const now = performance.now(); let busy = dirty; for (const p of peers.values()) if (p.t && now - p.t < 8200) busy = true; if (busy) { dirty = false; render(); } })();
  new ResizeObserver(resize).observe($('wrap')); resize();

  /* ---------- editor overlay ---------- */
  function edit(it) {
    commitEdit(); editing = it.id; selected = it.id; dirty = true;
    const d = it.data, ta = document.createElement('textarea'); ta.className = 'editor'; ta.maxLength = 2000; ta.value = d.text || '';
    const place = () => {
      const s = w2s(d.x, d.y); ta.style.left = s.x + 'px'; ta.style.top = s.y + 'px';
      if (it.kind === 'note') { ta.style.width = d.w * cam.s + 'px'; ta.style.height = d.h * cam.s + 'px'; ta.style.fontSize = 18 * cam.s + 'px'; ta.style.padding = 12 * cam.s + 'px'; ta.style.background = d.color; ta.style.color = NOTE_TEXT; ta.style.lineHeight = '23px'; }
      else { ta.style.width = Math.max(200, bounds(it).w + 40) * cam.s + 'px'; ta.style.height = Math.max(d.size * 1.4, bounds(it).h + 20) * cam.s + 'px'; ta.style.fontSize = d.size * cam.s + 'px'; ta.style.color = d.color; ta.style.background = '#0d101b'; ta.style.lineHeight = '1.25'; }
    };
    place(); $('wrap').append(ta); ta.focus(); ta.select();
    ta.addEventListener('input', () => { d.text = ta.value; if (it.kind === 'text') place(); sendLive(it); });
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) commitEdit(); });
    ta.addEventListener('blur', commitEdit); edit.ta = ta;
  }
  function commitEdit() {
    if (!editing) return; const id = editing, ta = edit.ta; editing = null; edit.ta = null;
    const it = items.get(id); if (ta) { const v = ta.value; ta.remove(); if (it) it.data.text = v; }
    if (it) { if (it.kind === 'text' && !String(it.data.text).trim()) removeItem(id, false); else persist(id); }
    dirty = true;
  }

  /* ---------- pointer ---------- */
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); const sp = pos(e); pointers.set(e.pointerId, sp);
    commitEdit();
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; drag = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; return; }
    const w = s2w(sp.x, sp.y);
    if (e.button === 1 || space || tool === 'hand') { drag = { mode: 'pan', sx: sp.x, sy: sp.y, cx: cam.x, cy: cam.y }; return; }
    if (tool === 'select') {
      const cur = selected && items.get(selected);
      if (cur && onHandle(cur, w)) { drag = { mode: 'resize', id: cur.id, w0: cur.data.w, h0: cur.data.h, sx: w.x, sy: w.y }; return; }
      const it = hit(w);
      if (it) { selected = it.id; dirty = true; drag = { mode: 'move', id: it.id, sx: w.x, sy: w.y, before: JSON.parse(JSON.stringify(it.data)), moved: false }; }
      else { selected = null; dirty = true; drag = { mode: 'pan', sx: sp.x, sy: sp.y, cx: cam.x, cy: cam.y }; }
      return;
    }
    if (tool === 'eraser') { drag = { mode: 'erase' }; const it = hit(w); if (it) removeItem(it.id); return; }
    if (tool === 'note') { addItem('note', { x: Math.round(w.x - 100), y: Math.round(w.y - 80), w: 200, h: 160, text: '', color }).then((it) => { if (it) { tool = 'select'; syncTools(); edit(it); } }); return; }
    if (tool === 'text') { addItem('text', { x: Math.round(w.x), y: Math.round(w.y), text: '', size: 28, color }).then((it) => { if (it) { tool = 'select'; syncTools(); edit(it); } }); return; }
    if (tool === 'rect' || tool === 'ellipse') {
      const it = { id: crypto.randomUUID(), kind: 'shape', data: { x: Math.round(w.x), y: Math.round(w.y), w: 1, h: 1, shape: tool === 'rect' ? 'rect' : 'ellipse', color }, z: zTop++, created_by: user.id };
      items.set(it.id, it); drag = { mode: 'shape', id: it.id, sx: w.x, sy: w.y }; selected = null; dirty = true; return;
    }
    if (tool === 'pen') {
      const it = { id: crypto.randomUUID(), kind: 'stroke', data: { pts: [Math.round(w.x), Math.round(w.y)], color, width: 4 }, z: zTop++, created_by: user.id };
      items.set(it.id, it); drag = { mode: 'pen', id: it.id }; dirty = true;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const sp = pos(e), w = s2w(sp.x, sp.y); pointers.set(e.pointerId, sp); sendCur(w);
    if (!drag) { canvas.style.cursor = tool === 'select' ? (hit(w) ? 'move' : 'default') : tool === 'hand' ? 'grab' : 'crosshair'; return; }
    if (drag.mode === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const before = s2w(drag.cx, drag.cy); cam.s = Math.min(4, Math.max(0.1, cam.s * d / drag.d)); const after = s2w(cx, cy);
      cam.x += before.x - after.x + (drag.cx - cx) / cam.s; cam.y += before.y - after.y + (drag.cy - cy) / cam.s; drag.d = d; drag.cx = cx; drag.cy = cy; dirty = true; return;
    }
    if (drag.mode === 'pan') { cam.x = drag.cx - (sp.x - drag.sx) / cam.s; cam.y = drag.cy - (sp.y - drag.sy) / cam.s; dirty = true; return; }
    const it = items.get(drag.id);
    if (drag.mode === 'move' && it) {
      const dx = w.x - drag.sx, dy = w.y - drag.sy; drag.moved = drag.moved || Math.hypot(dx, dy) > 2 / cam.s; if (!drag.moved) return;
      if (it.kind === 'stroke') it.data.pts = drag.before.pts.map((v, i) => Math.round(v + (i % 2 ? dy : dx))); else { it.data.x = Math.round(drag.before.x + dx); it.data.y = Math.round(drag.before.y + dy); }
      sendLive(it); dirty = true;
    } else if (drag.mode === 'resize' && it) { it.data.w = Math.max(60, Math.round(drag.w0 + w.x - drag.sx)); it.data.h = Math.max(40, Math.round(drag.h0 + w.y - drag.sy)); sendLive(it); dirty = true; }
    else if (drag.mode === 'shape' && it) { const d = it.data; d.w = Math.round(w.x - drag.sx); d.h = Math.round(w.y - drag.sy); sendLive(it); dirty = true; }
    else if (drag.mode === 'pen' && it) {
      const p = it.data.pts, lx = p[p.length - 2], ly = p[p.length - 1];
      if (Math.hypot(w.x - lx, w.y - ly) > 2 && p.length < 2000) { p.push(Math.round(w.x), Math.round(w.y)); sendLive(it); dirty = true; }
    } else if (drag.mode === 'erase') { const h = hit(w); if (h) removeItem(h.id); }
  });
  async function finish(e) {
    pointers.delete(e.pointerId); if (!drag) return; const d = drag; if (d.mode === 'pinch' && pointers.size) return; drag = null;
    const it = items.get(d.id);
    if (d.mode === 'move' && it && d.moved) { undo.push({ t: 'update', id: it.id, before: d.before }); persist(it.id); }
    else if (d.mode === 'resize' && it) { undo.push({ t: 'update', id: it.id, before: { ...it.data, w: d.w0, h: d.h0 } }); persist(it.id); }
    else if ((d.mode === 'shape' || d.mode === 'pen') && it) {
      items.delete(it.id); live.delete(it.id);
      if (d.mode === 'shape') { const x = it.data; if (Math.abs(x.w) < 6 && Math.abs(x.h) < 6) { dirty = true; return; } if (x.w < 0) { x.x += x.w; x.w = -x.w; } if (x.h < 0) { x.y += x.h; x.h = -x.h; } }
      const saved = await addItem(it.kind, it.data); if (saved && d.mode === 'shape') { selected = saved.id; tool = 'select'; syncTools(); }
    }
    dirty = true;
  }
  canvas.addEventListener('pointerup', finish); canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('dblclick', (e) => { const sp = pos(e), it = hit(s2w(sp.x, sp.y)); if (it && (it.kind === 'note' || it.kind === 'text')) edit(it); });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); const sp = pos(e), before = s2w(sp.x, sp.y);
    cam.s = Math.min(4, Math.max(0.1, cam.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
    const after = s2w(sp.x, sp.y); cam.x += before.x - after.x; cam.y += before.y - after.y; dirty = true;
  }, { passive: false });
  function zoomBy(f) { const c = s2w(canvas.clientWidth / 2, canvas.clientHeight / 2); cam.s = Math.min(4, Math.max(0.1, cam.s * f)); const n = s2w(canvas.clientWidth / 2, canvas.clientHeight / 2); cam.x += c.x - n.x; cam.y += c.y - n.y; dirty = true; }
  $('zi').onclick = () => zoomBy(1.25); $('zo').onclick = () => zoomBy(0.8);

  /* ---------- toolbar ---------- */
  const TOOLS = [
    ['select', 'Select (V)', 'M5 3l14 7-6 2-2 6z'], ['hand', 'Pan (H)', 'M8 12V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v8c0 4-2.5 6-6 6-3 0-4-2-6-5l-1.5-3a1.5 1.5 0 012.3-1.6L8 14'],
    ['note', 'Note (N)', 'M4 4h16v11l-5 5H4zM15 20v-5h5'], ['text', 'Text (T)', 'M5 6V4h14v2M12 4v16M9 20h6'],
    ['rect', 'Rectangle (R)', 'M4 5h16v14H4z'], ['ellipse', 'Ellipse (E)', 'M12 4a8 8 0 100 16 8 8 0 000-16z'],
    ['pen', 'Pen (P)', 'M4 20l1-4L16 5l3 3L8 19z'], ['eraser', 'Eraser (X)', 'M5 16l9-10 6 6-6 6H9zM9 20h11']
  ];
  const tb = $('tools');
  for (const [id, label, d] of TOOLS) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.tool = id; b.title = label; b.setAttribute('aria-label', label);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); svg.append(p); b.append(svg);
    b.onclick = () => { tool = id; syncTools(); }; tb.append(b);
    if (id === 'hand') tb.append(document.createElement('hr'));
  }
  function syncTools() { tb.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool))); canvas.style.cursor = tool === 'select' ? 'default' : tool === 'hand' ? 'grab' : 'crosshair'; }
  syncTools();
  const swEl = $('sw');
  function syncSw() { swEl.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === color))); }
  for (const c of COLORS) { const b = document.createElement('button'); b.type = 'button'; b.dataset.c = c; b.style.background = c; b.setAttribute('aria-label', 'Colour ' + c); b.onclick = () => { color = c; const it = selected && items.get(selected); if (it && it.kind !== 'text') { it.data.color = c; persist(it.id); } else if (it && it.kind === 'text') { it.data.color = c; persist(it.id); } syncSw(); dirty = true; }; swEl.append(b); }
  syncSw();

  /* ---------- keyboard ---------- */
  addEventListener('keydown', async (e) => {
    if (editing || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { space = true; e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault(); const op = undo.pop(); if (!op) return;
      if (op.t === 'create') await removeItem(op.id, false);
      else if (op.t === 'delete') { items.set(op.it.id, op.it); dirty = true; await sb.from('canvas_items').insert({ id: op.it.id, room_id: room.id, kind: op.it.kind, data: op.it.data, z: op.it.z }); }
      else if (op.t === 'update') { const it = items.get(op.id); if (it) { it.data = op.before; sendLive(it, true); persist(op.id); dirty = true; } }
      return;
    }
    if (k === 'delete' || k === 'backspace') { if (selected) { e.preventDefault(); removeItem(selected); } return; }
    if (k === 'escape') { selected = null; tool = 'select'; syncTools(); dirty = true; return; }
    const map = { v: 'select', h: 'hand', n: 'note', t: 'text', r: 'rect', e: 'ellipse', p: 'pen', x: 'eraser' };
    if (map[k] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); tool = map[k]; syncTools(); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') space = false; });
  addEventListener('beforeunload', () => { sb.removeChannel(ch); });
  window.initGame({ sb, room, user, prof: { name: prof.name, color: prof.color || COLORS[0] } });
  window.initDecide({ sb, room, user, toast });
  window.initCode({ sb, ch, room, user, prof, toast, peerColor: (u) => { const p = peers.get(u) || {}; return { name: p.name || 'Guest', color: p.color || '#59c3ff' }; } });
})();
