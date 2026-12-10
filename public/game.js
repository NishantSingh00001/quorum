window.initGame = ({ sb, room, user, prof }) => {
  const $ = (id) => document.getElementById(id);
  const view = $('breakView'), cv = $('arena'), ctx = cv.getContext('2d'), board = $('scores');
  const W = 800, H = 500, R = 14, SPEED = 280;
  const me = { x: W / 2 + (Math.random() - 0.5) * 200, y: H / 2 + (Math.random() - 0.5) * 120, score: 0 };
  const others = new Map(), keys = new Set();
  let coinN = 0, myClaim = -1, target = null, on = false, last = 0, lastSend = 0, dpr = 1, sc = 1;
  const color = prof.color || '#d4ff3a', name = prof.name || 'Guest';

  const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seed = [...room.code].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
  const coin = () => { const r = rng(seed + coinN * 7919); return { x: 40 + r() * (W - 80), y: 40 + r() * (H - 80) }; };

  const ch = sb.channel('game:' + room.id, { config: { private: true, presence: { key: user.id }, broadcast: { self: false } } });
  ch.on('broadcast', { event: 'pos' }, ({ payload: p }) => {
    if (typeof p.x !== 'number' || typeof p.y !== 'number') return;
    const o = others.get(p.u) || { name: 'Guest', color: '#59c3ff' };
    o.x = Math.max(0, Math.min(W, p.x)); o.y = Math.max(0, Math.min(H, p.y)); o.score = p.s | 0; others.set(p.u, o);
    if (p.n > coinN) coinN = p.n;
  });
  ch.on('broadcast', { event: 'got' }, ({ payload: p }) => {
    if (p.n === myClaim && p.u < user.id) { me.score = Math.max(0, me.score - 1); myClaim = -1; }
    if (p.n >= coinN) coinN = p.n + 1;
  });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState();
    others.forEach((_, k) => { if (!st[k]) others.delete(k); });
    for (const [k, m] of Object.entries(st)) if (k !== user.id) { const o = others.get(k) || { x: W / 2, y: H / 2, score: 0 }; o.name = m[0].name; o.color = m[0].color; others.set(k, o); }
  });
  ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') await ch.track({ name, color }); });

  function fit() {
    const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return;
    sc = Math.min(w / W, h / H); dpr = Math.min(2, devicePixelRatio || 1);
    cv.style.width = W * sc + 'px'; cv.style.height = H * sc + 'px'; cv.width = W * sc * dpr; cv.height = H * sc * dpr;
  }
  function frame(t) {
    if (!on) return; requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (!dx && !dy && target) { const vx = target.x - me.x, vy = target.y - me.y, d = Math.hypot(vx, vy); if (d > 6) { dx = vx / d; dy = vy / d; } }
    const m = Math.hypot(dx, dy) || 1;
    me.x = Math.max(R, Math.min(W - R, me.x + (dx / m) * SPEED * dt * (dx || dy ? 1 : 0)));
    me.y = Math.max(R, Math.min(H - R, me.y + (dy / m) * SPEED * dt * (dx || dy ? 1 : 0)));
    const c = coin();
    if (Math.hypot(c.x - me.x, c.y - me.y) < R + 12) { me.score++; myClaim = coinN; ch.send({ type: 'broadcast', event: 'got', payload: { u: user.id, n: coinN } }); coinN++; }
    if (t - lastSend > 50) { lastSend = t; ch.send({ type: 'broadcast', event: 'pos', payload: { u: user.id, x: Math.round(me.x), y: Math.round(me.y), s: me.score, n: coinN } }); }
    draw(t);
  }
  function draw(t) {
    ctx.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
    ctx.fillStyle = '#0d101b'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#171c2e'; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 0; x <= W; x += 50) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = 0; y <= H; y += 50) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    const c = coin(), pulse = 1 + Math.sin(t / 160) * 0.12;
    ctx.fillStyle = '#d4ff3a'; ctx.beginPath(); ctx.arc(c.x, c.y, 12 * pulse, 0, 7); ctx.fill();
    const all = [[user.id, { ...me, name, color }], ...others];
    for (const [, p] of all) {
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 7); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#0a0c14'; ctx.stroke();
      ctx.font = '700 12px Archivo, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(p.name, p.x, p.y - R - 8);
    }
    const rows = all.sort((a, b) => b[1].score - a[1].score).slice(0, 6).map(([, p]) => p.name + '  ' + p.score).join('\n');
    if (board.textContent !== rows) board.textContent = rows;
  }

  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); target = pt(e); });
  cv.addEventListener('pointermove', (e) => { if (target) target = pt(e); });
  cv.addEventListener('pointerup', () => { target = null; });
  addEventListener('keydown', (e) => { if (!on) return; const k = e.key.toLowerCase(); if ('wasd'.includes(k) && k.length === 1 || k.startsWith('arrow')) { keys.add(k); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('resize', fit);
  window.gameShow = (v) => { on = v; if (v) { fit(); last = performance.now(); requestAnimationFrame(frame); } else keys.clear(); };
  addEventListener('beforeunload', () => sb.removeChannel(ch));
};
