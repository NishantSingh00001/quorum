/* Break room: a shared third-person walk through the open world. Loads three.js and the world kit the first time the tab opens. */
window.initGame = ({ sb, room, user, prof }) => {
  const $ = (id) => document.getElementById(id);
  const view = $('breakView'), cv = $('arena'), board = $('scores'), pick = $('gpick');
  const LIB = ['/vendor/three.min.js', '/vendor/GLTFLoader.js', '/vendor/SkeletonUtils.js', '/kit.js', '/world.js', '/human.js'];
  const SKIN = [0xe9c4a0, 0xd9a77c, 0xc68c5e, 0xa56a43, 0x7a4a2c, 0x56331f, 0xf3d6c0, 0x8d5a3a];
  const HAIRC = [0x14100d, 0x3a2415, 0x7a4a24, 0xc9a05a, 0xe8d8a8, 0x9b2d20, 0x6b6f78, 0x2c4fd0];
  const ROBE = [0x1e233c, 0x2c2c30, 0x24402e, 0x4a2548, 0x7a331f, 0x2c4592, 0xd8d4c6, 0x4a4a22];
  const ACC = [0xb02a22, 0xe09a2a, 0x2aa59b, 0xece6d6, 0x3a3a3e, 0x8d4fd0];
  const ATTR = [
    ['sk', 'Skin', SKIN.length], ['hc', 'Hair colour', HAIRC.length], ['rb', 'Robe colour', ROBE.length], ['ac', 'Scarf and sash', ACC.length],
    ['ht', 'Hat', 2, ['Straw hat', 'None']], ['mn', 'Straw cape', 2, ['On', 'Off']], ['kt', 'Swords', 3, ['Katana', 'Katana and short', 'None']],
    ['hh', 'Height', 5, ['Shortest', 'Short', 'Average', 'Tall', 'Tallest']], ['ww', 'Build', 4, ['Slim', 'Lean', 'Average', 'Broad']],
  ];
  const PRESETS = { Wanderer: { sk: 1, hc: 0, rb: 0, ac: 0, ht: 0, mn: 0, kt: 1, hh: 2, ww: 2 } };
  const keys = new Set(), others = new Map(), gone = new Map();
  let ready = null, on = false, G = null, last = 0, lastSend = 0, lastCols = 0, cols = [], score = 0;
  const me = { ...PRESETS.Wanderer }; try { Object.assign(me, JSON.parse(localStorage.getItem('qr-avatar3') || '{}')); } catch (e) { /* ignore */ }
  const clean = (o) => { const r = {}; for (const [k, , n] of ATTR) r[k] = Math.max(0, Math.min(n - 1, +(o && o[k]) | 0)); return r; };
  Object.assign(me, clean(me));
  const name = prof.name || 'Guest', color = prof.color || '#d4ff3a';
  const tid = Math.random().toString(36).slice(2, 6);
  const coarse = matchMedia('(pointer:coarse)').matches || innerWidth < 700;

  const load = (srcs) => srcs.reduce((p, s) => p.then(() => new Promise((res, rej) => { const e = document.createElement('script'); e.src = s; e.onload = res; e.onerror = () => rej(new Error(s)); document.head.appendChild(e); })), Promise.resolve());

  function boot() {
    return load(LIB).then(() => {
      const K = window.QKit, T = K.T;
      const r = new T.WebGLRenderer({ canvas: cv, antialias: !coarse, powerPreference: 'high-performance' });
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.72; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      const scene = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 0.3, 1800);
      const world = K.buildWorld(scene, K.hashStr(room.code), { shadow: coarse ? 1024 : 2048, renderer: r, radius: coarse ? 5 : 8 });
      world.setMood('golden'); r.setClearColor(world.mood.fog);
      const S = world.stream;
      const ang = (K.hashStr(user.id) % 628) / 100, dist = 14 + (K.hashStr(user.id + 'd') % 8);
      const body = K.makeBody(Math.cos(ang) * dist, Math.sin(ang) * dist, world.wd);
      S.prime(body.x, body.z);
      const cam0 = { yaw: ang + Math.PI / 2, pitch: 0.35, dist: 5 };
      G = { K, T, r, scene, cam, world, S, body, cam0, avatars: null, tick: 0 };
      const fit = () => { const w = view.clientWidth, h = view.clientHeight; if (!w || !h) return; r.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 2)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
      new ResizeObserver(fit).observe(view); fit();
      return Promise.all([K.loadAssets(), K.loadProps(), K.loadManifests(), T.Human.load()]).then(() => { world.rescatter(); G.ready = true; });
    });
  }

  /* avatars: the Blender-built samurai, recoloured per group */
  const GROUPS = { hat: ['hat', 'hatRing'], mn: ['cape'], k: ['sayaK', 'tsukaK', 'goldK'], w: ['sayaW', 'tsukaW', 'goldW'] };
  function makeAvatar(ap) {
    const { T } = G, h = T.Human.make(), tint = { skin: SKIN[ap.sk], lip: 0xffffff, hair: HAIRC[ap.hc], robe: ROBE[ap.rb], accent: ACC[ap.ac], hat: 0xdcb866, cape: 0xdcb866 };
    for (const [n, m] of Object.entries(h.meshes)) {
      m.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: n === 'gold' ? 0.4 : 0.85, metalness: 0, color: new T.Color(tint[n] !== undefined ? tint[n] : 0xffffff).convertSRGBToLinear() });
      m.visible = !((GROUPS.hat.includes(n) && ap.ht) || (GROUPS.mn.includes(n) && ap.mn) || (GROUPS.k.includes(n) && ap.kt === 2) || (GROUPS.w.includes(n) && ap.kt !== 1));
    }
    const hh = [0.93, 0.97, 1, 1.04, 1.08][ap.hh], ww = [0.9, 0.96, 1, 1.1][ap.ww];
    const outer = new T.Group(); outer.add(h.root); outer.scale.set(ww * hh, hh, ww * hh);
    return { g: outer, h, tag: null, sig: '' };
  }
  const sigOf = (ap) => ATTR.map(([k]) => ap[k]).join(',');
  function addAvatar(p) {
    const a = makeAvatar(p.ap); a.sig = sigOf(p.ap); a.tag = G.K.nameSprite(p.name || 'Guest', p.color); a.tag.position.y = 2.05; a.g.add(a.tag); G.scene.add(a.g); p.a = a;
  }
  function setMine() {
    if (G.mine) G.scene.remove(G.mine.g);
    G.mine = makeAvatar(me); G.scene.add(G.mine.g); localStorage.setItem('qr-avatar3', JSON.stringify(me));
    if (ch.state === 'joined') ch.track({ name, color, ap: me });
  }

  /* network */
  const ch = sb.channel('game:' + room.id, { config: { private: true, presence: { key: user.id + ':' + tid }, broadcast: { self: false } } });
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  ch.on('broadcast', { event: 'pos' }, ({ payload: p }) => {
    if (!p || !fin(p.x) || !fin(p.y) || !fin(p.z) || !fin(p.r) || typeof p.k !== 'string' || p.k.length > 60) return;
    const o = others.get(p.k) || { name: 'Guest', color: '#59c3ff', ap: clean(PRESETS.Wanderer), sp: 0 };
    o.tx = Math.max(-5e6, Math.min(5e6, p.x)); o.ty = Math.max(-500, Math.min(5000, p.y)); o.tz = Math.max(-5e6, Math.min(5e6, p.z)); o.tr = p.r; o.sp = Math.max(0, Math.min(12, +p.v || 0)); o.air = p.a ? 1 : 0; o.score = p.s | 0;
    if (o.x === undefined) { o.x = o.tx; o.y = o.ty; o.z = o.tz; o.r = o.tr; }
    others.set(p.k, o);
  });
  ch.on('broadcast', { event: 'got' }, ({ payload: p }) => { if (p && typeof p.c === 'string' && p.c.length < 40) gone.set(p.c, performance.now()); });
  ch.on('presence', { event: 'sync' }, () => {
    const st = ch.presenceState();
    others.forEach((o, k) => { if (!st[k]) { if (o.a) G && G.scene.remove(o.a.g); others.delete(k); } });
    for (const [k, m] of Object.entries(st)) if (k !== user.id + ':' + tid) { const o = others.get(k) || { x: undefined, sp: 0, score: 0 }; const d = m[0]; o.name = String(d.name || 'Guest').slice(0, 24); o.color = /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : '#59c3ff'; o.ap = clean(d.ap); others.set(k, o); }
  });
  ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') await ch.track({ name, color, ap: me }); });

  /* input */
  const joy = { id: null, x: 0, z: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 };
  let jumpEdge = false;
  addEventListener('keydown', (e) => { if (!on) return; const k = e.key.toLowerCase(); if (e.target.closest && e.target.closest('input,textarea')) return; if (k === ' ') { jumpEdge = true; e.preventDefault(); } if ('wasdqex'.includes(k) && k.length === 1 || k.startsWith('arrow') || k === 'shift') { keys.add(k); e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch' && e.clientX - cv.getBoundingClientRect().left < cv.clientWidth * 0.45 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.z = 0; }
    else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; if (e.pointerType === 'mouse' && cv.requestPointerLock) { try { cv.requestPointerLock(); } catch (er) { /* ignore */ } } }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) { const dx = (e.clientX - joy.ox) / 50, dy = (e.clientY - joy.oy) / 50, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l) / l; joy.x = dx * k; joy.z = dy * k; }
    else if ((e.pointerId === look.id || document.pointerLockElement === cv) && G) { const dx = document.pointerLockElement === cv ? e.movementX : e.clientX - look.x, dy = document.pointerLockElement === cv ? e.movementY : e.clientY - look.y; G.cam0.yaw -= dx * 0.005; G.cam0.pitch = Math.max(-0.45, Math.min(1.45, G.cam0.pitch + dy * 0.004)); look.x = e.clientX; look.y = e.clientY; }
  });
  const up = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.z = 0; } if (e.pointerId === look.id) { look.id = null; if (document.pointerLockElement === cv) document.exitPointerLock(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (G) { G.cam0.dist = Math.max(2.5, Math.min(12, G.cam0.dist + e.deltaY * 0.005)); e.preventDefault(); } }, { passive: false });
  $('gjump').addEventListener('pointerdown', (e) => { jumpEdge = true; e.preventDefault(); });

  /* customisation panel: every part cycles, so no two players need to look alike */
  const labelOf = (def, v) => (def[3] ? def[3][v] : def[1] === 'Skin' || /colour|Top|Bottoms|Shoes/.test(def[1]) ? 'Tone ' + (v + 1) : String(v + 1));
  const rowBtn = (txt, cb, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ' + (cls || 'alt'); b.textContent = txt; b.onclick = cb; return b; };
  const refresh = () => { pick.querySelectorAll('button[data-k]').forEach((b) => { const d = ATTR.find((a) => a[0] === b.dataset.k); b.textContent = d[1] + ': ' + labelOf(d, me[d[0]]); }); };
  const apply = () => { if (G && G.ready) setMine(); refresh(); };
  const head = document.createElement('div'); head.className = 'gpresets';
  for (const n of Object.keys(PRESETS)) head.appendChild(rowBtn('Reset', () => { Object.assign(me, PRESETS[n]); apply(); }));
  head.appendChild(rowBtn('Randomise', () => { for (const [k, , n] of ATTR) me[k] = (Math.random() * n) | 0; apply(); }));
  pick.appendChild(head);
  const grid = document.createElement('div'); grid.className = 'ggrid';
  for (const d of ATTR) { const b = rowBtn('', () => { me[d[0]] = (me[d[0]] + 1) % d[2]; apply(); }); b.dataset.k = d[0]; grid.appendChild(b); }
  pick.appendChild(grid); refresh();
  const tog = $('gtoggle'); tog.addEventListener('click', () => { pick.hidden = !pick.hidden; tog.setAttribute('aria-expanded', String(!pick.hidden)); });

  const ghOf = (b, world, flat) => (lx, lz) => { if (flat) return 0; const c = Math.cos(b.ry), s = Math.sin(b.ry); return world.wd.height(b.x + lx * c + lz * s, b.z - lx * s + lz * c) - b.y; };
  const key = (x, z) => Math.round(x) + ':' + Math.round(z);
  function frame(t) {
    if (!on) return; requestAnimationFrame(frame);
    if (!G || !G.ready) return;
    const { K, T, r, scene, cam, world, S, body, cam0 } = G, dt = Math.min(0.05, (t - last) / 1000); last = t; if (dt <= 0) return;
    if (!G.mine) setMine();
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - joy.z, s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
    cam0.yaw += ((keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0)) * 2.2 * dt;
    const fx = -Math.sin(cam0.yaw), fz = -Math.cos(cam0.yaw), rx = -fz, rz = fx;
    let mx = fx * f + rx * s, mz = fz * f + rz * s; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    if (t - lastCols > 250) { lastCols = t; cols = world.colliders.concat(world.landCols()); }
    K.stepBody(body, { mx, mz, jump: jumpEdge, sprint: keys.has('shift') || Math.hypot(joy.x, joy.z) > 0.95, walk: keys.has('x'), face: Math.atan2(fx, fz) }, dt, world.wd, cols); jumpEdge = false;
    world.follow(body.x, body.y, body.z); world.tick(t / 1000, dt);
    const o = S.origin;
    /* coins */
    const now = performance.now();
    for (const [c, at] of gone) if (now - at > 120000) gone.delete(c);
    for (const c of world.stashes) {
      const k = key(c.x, c.z), taken = gone.has(k); c.obj.visible = !taken && !c.got;
      if (!taken && Math.hypot(c.x - body.x, c.z - body.z) < 1.3 && Math.abs(c.y + 0.5 - body.y) < 2.2) { gone.set(k, now); score++; ch.send({ type: 'broadcast', event: 'got', payload: { c: k } }); }
    }
    /* me */
    const m = G.mine; m.g.position.set(body.x - o.x, body.y, body.z - o.z); m.g.rotation.y = body.ry;
    m.h.pose(dt, { vx: body.vx, vz: body.vz, ry: body.ry, ax: body.ax, az: body.az, yawRate: body.yawRate, grounded: body.grounded, swim: body.swim, vy: body.vy, prep: body.prep > 0 ? 1 - body.prep / body.prepT : 0, landT: body.landT, landDur: body.landDur, impact: body.impact, stumble: body.stumble, jumpKind: body.jumpKind, slope: body.slope, gh: ghOf(body, world, body.onFloor) });
    /* others */
    others.forEach((p) => {
      if (p.x === undefined) return; 
      if (p.a && p.a.sig !== sigOf(p.ap)) { scene.remove(p.a.g); p.a = null; } if (!p.a) addAvatar(p);
      const k = 1 - Math.pow(0.001, dt); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; let d = p.tr - p.r; d = Math.atan2(Math.sin(d), Math.cos(d)); p.r += d * k;
      p.a.g.position.set(p.x - o.x, p.y, p.z - o.z); p.a.g.rotation.y = p.r; { const sp = p.sp, vy = p.py === undefined ? 0 : (p.y - p.py) / Math.max(dt, 0.001); p.py = p.y; p.a.h.pose(dt, { vx: Math.sin(p.r) * sp, vz: Math.cos(p.r) * sp, ry: p.r, grounded: !p.air, swim: world.wd.height(p.x, p.z) < K.WORLD.water - K.PHYS.swimDepth, vy, prep: 0, landT: 9, landDur: 0.1, jumpKind: sp > 4.5 ? 3 : sp > 1.2 ? 2 : 1, gh: ghOf({ x: p.x, y: p.y, z: p.z, ry: p.r }, world, false) }); }
    });
    /* camera */
    const cy = cam0.yaw, cp = cam0.pitch, hx = body.x - o.x, hz = body.z - o.z, hy = body.y + 1.5;
    let cx = hx + Math.sin(cy) * Math.cos(cp) * cam0.dist, cz = hz + Math.cos(cy) * Math.cos(cp) * cam0.dist, cyy = hy + Math.sin(cp) * cam0.dist;
    const gh = world.wd.height(cx + o.x, cz + o.z) + 0.8; if (cyy < gh) cyy = gh;
    cam.position.set(cx, cyy, cz); cam.lookAt(hx, hy - 0.1, hz);
    /* network */
    if (t - lastSend > 66) { lastSend = t; ch.send({ type: 'broadcast', event: 'pos', payload: { k: user.id + ':' + tid, x: +body.x.toFixed(2), y: +body.y.toFixed(2), z: +body.z.toFixed(2), r: +body.ry.toFixed(3), v: +Math.hypot(body.vx, body.vz).toFixed(2), a: body.grounded ? 0 : 1, s: score } }); }
    const rows = [[name + ' (you)', score]].concat([...others.values()].map((p) => [p.name, p.score | 0])).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => n + '  ' + v).join('\n');
    if (board.textContent !== rows) board.textContent = rows;
    r.render(scene, cam);
  }

  window.QGame = () => G;
  window.gameShow = (v) => {
    on = v; if (!v) { keys.clear(); return; }
    last = performance.now();
    if (!ready) { board.textContent = 'Loading the world'; ready = boot().then(() => { board.textContent = ''; }).catch((e) => { ready = null; board.textContent = 'Could not load the world'; console.error(e); }); }
    requestAnimationFrame(frame);
  };
  addEventListener('beforeunload', () => sb.removeChannel(ch));
};
