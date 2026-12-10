(() => {
  const K = window.QKit, T = K.T, $ = (id) => document.getElementById(id);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const stages = [];
  function stage(canvas, o = {}) {
    const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = o.exposure || 1;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(o.fov || 50, 1, 0.5, 1800);
    const s = { r, scene, cam, on: false, fn: null, cv: canvas };
    const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    new ResizeObserver(fit).observe(canvas); fit();
    new IntersectionObserver((e) => { s.on = e[0].isIntersecting; }, { threshold: 0.01 }).observe(canvas);
    stages.push(s); return s;
  }
  function drag(canvas, st) {
    let d = null;
    canvas.addEventListener('pointerdown', (e) => { d = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
    canvas.addEventListener('pointermove', (e) => { if (!d) return; st.yaw -= (e.clientX - d.x) * 0.008; st.pitch = K.clamp(st.pitch + (e.clientY - d.y) * 0.006, -0.2, 1.2); d = { x: e.clientX, y: e.clientY }; st.idle = 0; });
    const up = () => { d = null; canvas.style.cursor = 'grab'; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }

  /* ---------- hero world ---------- */
  const sw = stage($('cvWorld'), { fov: 58, exposure: 0.72 });
  const world = K.buildWorld(sw.scene, K.hashStr('LOWLAND'), { shadow: 2048, renderer: sw.r });
  const hv = { yaw: 0.6, pitch: 0.42, idle: 0 }; drag($('cvWorld'), hv);
  const fx = K.makeFx(sw.scene);
  Promise.all([K.loadAssets(), K.loadProps(), K.loadManifests()]).then(() => world.rescatter());
  function setMood(m) { world.setMood(m); sw.r.setClearColor(world.mood.fog); document.querySelectorAll('#mood button').forEach((b) => { b.className = 'btn sm' + (b.dataset.m === m ? '' : ' alt'); }); }
  document.querySelectorAll('#mood button').forEach((b) => (b.onclick = () => setMood(b.dataset.m))); setMood('golden');
  const focus = new T.Vector3(0, 4, 0), wp = { x: 0, z: 0 }, fly = { on: false, a: 0.6 }, S = world.stream; let ro = 0;
  const readout = $('readout'), km = (v) => (Math.abs(v) < 1000 ? Math.round(v) + ' m' : (Math.abs(v) / 1000).toFixed(Math.abs(v) < 1e5 ? 1 : 0) + ' km');
  const go = (dist) => { fly.a = (K.hashStr('go' + dist) % 628) / 100; wp.x = Math.cos(fly.a) * dist; wp.z = Math.sin(fly.a) * dist; S.prime(wp.x, wp.z); };
  window.QW = { world, wp, go };
  document.querySelectorAll('#tele button').forEach((b) => (b.onclick = () => { if (b.dataset.d === 'fly') { fly.on = !fly.on; b.textContent = fly.on ? 'Stop flying' : 'Fly over it'; } else go(+b.dataset.d); }));
  sw.fn = (t, dt) => {
    hv.idle += dt; if (hv.idle > 2) hv.yaw += dt * 0.07;
    if (fly.on) { fly.a += Math.sin(t * 0.07) * dt * 0.12; wp.x += Math.cos(fly.a) * 140 * dt; wp.z += Math.sin(fly.a) * 140 * dt; }
    const gy = Math.max(world.wd.height(wp.x, wp.z), K.WORLD.water); focus.y += (gy + 4 - focus.y) * Math.min(1, dt * 2);
    world.follow(wp.x, focus.y, wp.z); focus.x = wp.x - S.origin.x; focus.z = wp.z - S.origin.z;
    const d = 96, h = focus.y + 22 + hv.pitch * 60;
    sw.cam.position.set(focus.x + Math.sin(hv.yaw) * d * Math.cos(hv.pitch), h, focus.z + Math.cos(hv.yaw) * d * Math.cos(hv.pitch));
    sw.cam.lookAt(focus); world.tick(t, dt);
    if (Math.random() < 0.3) fx.emit(1, focus.x + (Math.random() - 0.5) * 20, focus.y + 3, focus.z + (Math.random() - 0.5) * 20, { color: K.PAL.lime, up: 3, g: -0.5, life: 3, size: 2.2, speed: 0.5 });
    fx.update(dt, sw.r.domElement.height * 0.5);
    ro += dt; if (ro > 0.3) { ro = 0; readout.textContent = km(wp.x) + ' east, ' + km(wp.z) + ' south of spawn. ' + S.chunks.size + ' chunks loaded, ' + (S.tris / 1e6).toFixed(2) + ' million triangles.'; }
  };

  /* ---------- biomes ---------- */
  const BI = [['Meadow', 0x7fd66b, 'spawn, flowers, round trees'], ['Pine forest', 0x3f9d63, 'dense, easy to hide in'], ['Autumn grove', 0xe0a23a, 'amber leaves, open paths'], ['Shore', 0xf0dba0, 'sand, rocks, the lake'], ['Highlands', 0x8d93a8, 'stone, ruins, steep'], ['Snow peaks', 0xf4f8ff, 'the high ground']];
  BI.forEach(([n, c, s]) => { const d = el('div', '', n); d.style.background = '#' + c.toString(16).padStart(6, '0'); d.style.color = [0xf4f8ff, 0xf0dba0, 0x7fd66b, 0xe0a23a].includes(c) ? '#0a0c14' : '#fff'; d.append(el('small', '', s)); $('biomes').append(d); });

  /* ---------- character customiser ---------- */
  const sa = stage($('cvAvatar'), { fov: 32, exposure: 0.85 });
  const studio = (st, bg) => {
    st.scene.background = new T.Color(bg); st.scene.fog = null;
    const hemi = new T.HemisphereLight(0xdfe8ff, 0x303a70, 0.5); const sun = new T.DirectionalLight(0xfff0d0, 1.5); sun.position.set(4, 8, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -4; c.right = c.top = 4;
    const rim = new T.DirectionalLight(0x59c3ff, 0.9); rim.position.set(-5, 3, -6);
    const floor = new T.Mesh(new T.CircleGeometry(30, 48), K.toon(0x2338ff, { fresh: true })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    const ring = new T.Mesh(new T.RingGeometry(1.5, 1.6, 48), new T.MeshBasicMaterial({ color: K.PAL.lime })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01;
    st.scene.add(hemi, sun, rim, floor, ring);
  };
  studio(sa, 0x1b2150);
  const av = K.makeAvatar({}); sa.scene.add(av.object);
  let cfg = { ...K.AV_DEFAULT }, anim = 'Idle', av2 = { yaw: 0.5, pitch: 0.12, idle: 0 }; drag($('cvAvatar'), av2);
  const ANIMS = ['Idle', 'Walk', 'Run', 'Jump', 'Swim', 'Wave', 'Dance', 'Cheer', 'Sit'];
  const ctl = $('ctl'), refs = {};
  function group(title, key, kind) {
    const g = el('div', 'grp'); g.append(el('h3', '', title)); const row = el('div', 'opts'); g.append(row);
    const n = K.AV_COUNTS[key];
    for (let i = 0; i < n; i++) {
      const b = el('button'); b.type = 'button';
      if (kind === 'swatch') { b.className = 'sw'; b.style.background = '#' + K.PAL[kind === 'swatch' ? (key === 'skin' ? 'skins' : key === 'hairColor' ? 'hair' : 'cloth') : 'cloth'][i].toString(16).padStart(6, '0'); b.setAttribute('aria-label', title + ' ' + (i + 1)); }
      else b.textContent = (K.AV_NAMES[key] || [])[i] || String(i + 1);
      b.onclick = () => { cfg[key] = i; apply(); }; row.append(b); (refs[key] = refs[key] || []).push(b);
    }
    ctl.append(g);
  }
  group('Body', 'body'); group('Skin', 'skin', 'swatch'); group('Hair', 'hair'); group('Hair colour', 'hairColor', 'swatch'); group('Face', 'face');
  group('Top', 'top'); group('Top colour', 'topColor', 'swatch'); group('Trousers', 'bottomColor', 'swatch'); group('Shoes', 'shoeColor', 'swatch'); group('Headwear', 'hat'); group('Back item', 'pack');
  const rnd = el('button', 'btn sm', 'Randomise'); rnd.type = 'button'; rnd.onclick = () => { for (const k in K.AV_COUNTS) cfg[k] = (Math.random() * K.AV_COUNTS[k]) | 0; apply(); }; ctl.append(rnd);
  function apply() { av.rebuild(cfg); for (const k in refs) refs[k].forEach((b, i) => b.setAttribute('aria-pressed', String(cfg[k] === i))); }
  apply();
  ANIMS.forEach((a) => { const b = el('button', '', a); b.type = 'button'; b.onclick = () => { anim = a; document.querySelectorAll('#anims button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; b.setAttribute('aria-pressed', String(a === anim)); $('anims').append(b); });
  const state = () => ({ Idle: {}, Walk: { speed: 1 }, Run: { speed: 1.6, run: true }, Jump: { grounded: false, vy: 3, speed: 0.5 }, Swim: { swim: true, speed: 0.4 }, Wave: { emote: 'wave' }, Dance: { emote: 'dance' }, Cheer: { emote: 'cheer' }, Sit: { emote: 'sit' } })[anim];
  let jt = 0;
  sa.fn = (t, dt) => {
    av2.idle += dt; if (av2.idle > 3) av2.yaw += dt * 0.5;
    const s = state(); if (anim === 'Jump') { jt += dt; const ph = jt % 1.0; s.vy = ph < 0.45 ? 4 : -4; s.grounded = ph > 0.95; av.object.position.y = Math.max(0, Math.sin(Math.min(ph / 0.9, 1) * Math.PI) * 1.2); } else av.object.position.y = anim === 'Swim' ? -0.2 : 0;
    av.update(dt, { speed: s.speed, run: s.run, grounded: s.grounded, vy: s.vy, swim: s.swim, emote: s.emote });
    const d = 6.2; sa.cam.position.set(Math.sin(av2.yaw) * d * Math.cos(av2.pitch), 1.0 + Math.sin(av2.pitch) * d, Math.cos(av2.yaw) * d * Math.cos(av2.pitch)); sa.cam.lookAt(0, 1.0, 0);
  };
  /* crowd lineup */
  const sl = stage($('cvLine'), { fov: 30, exposure: 0.85 }); studio(sl, 0x1b2150);
  const crowd = []; const rr = K.rngOf(42);
  for (let i = 0; i < 9; i++) { const c = {}; for (const k in K.AV_COUNTS) c[k] = (rr() * K.AV_COUNTS[k]) | 0; const a = K.makeAvatar(c); a.object.position.x = (i - 4) * 1.55; a.object.position.z = Math.sin(i * 1.7) * 0.5; a.phase = i; a.mode = ['Idle', 'Wave', 'Dance', 'Idle', 'Cheer', 'Walk', 'Idle', 'Dance', 'Wave'][i]; sl.scene.add(a.object); crowd.push(a); }
  sl.fn = (t, dt) => { crowd.forEach((a) => { const m = a.mode; a.update(dt, { speed: m === 'Walk' ? 0.8 : 0, emote: m === 'Wave' ? 'wave' : m === 'Dance' ? 'dance' : m === 'Cheer' ? 'cheer' : '' }); a.object.rotation.y = Math.sin(t * 0.4 + a.phase) * 0.35; }); sl.cam.position.set(0, 2.6, 16); sl.cam.lookAt(0, 1.2, 0); };

  /* ---------- props ---------- */
  const sp = stage($('cvProp'), { fov: 36, exposure: 0.8 });
  sp.scene.background = new T.Color(0x20283a);
  { const g = new T.TextureLoader().load('/tex/grass.jpg'); g.wrapS = g.wrapT = T.RepeatWrapping; g.repeat.set(40, 40); g.encoding = T.sRGBEncoding; g.anisotropy = 8;
    const ground = new T.Mesh(new T.CircleGeometry(60, 64), new T.MeshStandardMaterial({ map: g, color: 0xb8c0a8, roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    const sun = new T.DirectionalLight(0xfff1d8, 1.25); sun.position.set(14, 20, 10); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -22; c.right = c.top = 22; c.far = 80; sun.shadow.bias = -0.0004;
    const fill = new T.DirectionalLight(0x8fb4ff, 0.3); fill.position.set(-12, 8, -10);
    sp.scene.add(ground, new T.HemisphereLight(0xcfe0ff, 0x4a5a3a, 0.45), sun, fill); }
  const PROPS = [
    ['Coin', () => K.makeCoin(), 'The Quorum token. A hexagon with a lime face that spins and sparkles, worth one point.', 3.2, 0.5],
    ['Supply crate', () => { const g = new T.Group(); g.add(K.makeCrate(), K.makeParachute()); return g; }, 'What falls from the sky. A parachute slows it for the whole warning, then the crate lands and opens into coins.', 9, 3],
    ['Beacon', () => K.makeBeacon(), 'A pillar of light you can see from anywhere in the world, with rings that spread from the landing spot.', 9, 3],
    ['Monument', () => K.makeMonument(), 'The Commons. A round table on a stone dais where every room starts, with a flag on a pole.', 16, 3],
    ['Lighthouse', () => K.makeLighthouse(), 'Cobalt and cream, with a beam that sweeps the lake. The best landmark for giving directions.', 30, 8],
    ['Windmill', () => K.makeWindmill(), 'Turns slowly on the meadow. Easy to spot from the highlands.', 26, 6.5],
    ['Cabin', () => K.makeCabin(), 'The camp near the forest edge, with a chimney and glowing windows at night.', 14, 2.5],
    ['Campfire', () => K.makeCampfire(), 'Warm light and flicker at dusk. Players can sit here and emote.', 6, 1.2],
    ['Ruins', () => K.makeRuins(), 'Broken columns on the highlands, the hardest place to get to.', 16, 3],
    ['Bridge', () => K.makeBridge(10), 'A timber crossing for the narrow parts of the lake.', 14, 1],
  ];
  let propObj = null, pv = { yaw: 0.6, pitch: 0.3, idle: 0 }; drag($('cvProp'), pv); let cur = 0, dist = 3.2, ph = 0.5, ptick = null;
  const desc = el('p', '', ''); 
  PROPS.forEach(([n], i) => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => pick(i); $('plist').append(b); });
  $('plist').append(desc);
  function pick(i) {
    cur = i; if (propObj) sp.scene.remove(propObj); propObj = PROPS[i][1](); propObj.userData.base = propObj.userData.tick; sp.scene.add(propObj); desc.textContent = PROPS[i][2]; dist = PROPS[i][3]; ph = PROPS[i][4];
    document.querySelectorAll('#plist button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); ptick = propObj.userData.tick || null;
    if (i === 1) { propObj.position.y = 0; }
  }
  pick(0);
  sp.fn = (t, dt) => {
    pv.idle += dt; if (pv.idle > 3) pv.yaw += dt * 0.5;
    if (cur === 0) { propObj.rotation.y = t * 1.6; propObj.position.y = 0.6 + Math.sin(t * 2) * 0.1; }
    if (ptick) ptick(t, 0.6);
    const d = dist * 1.5; sp.cam.position.set(Math.sin(pv.yaw) * d * Math.cos(pv.pitch), ph + Math.sin(pv.pitch) * d, Math.cos(pv.yaw) * d * Math.cos(pv.pitch)); sp.cam.lookAt(0, ph, 0);
  };

  /* ---------- physics table + arc ---------- */
  const P = K.PHYS;
  [['Gravity', P.gravity + ' m/s2 (Earth)'], ['Walk speed', P.walk + ' m/s (human 1.4)'], ['Sprint speed', P.run + ' m/s (fit adult 6 to 8)'], ['Swim speed', P.swim + ' m/s (human 0.8 to 1.5)'], ['Jump', P.jump + ' m/s, ' + (P.jump * P.jump / (2 * P.gravity)).toFixed(2) + ' m high'], ['Ground acceleration', P.accelGround + ' m/s2, top speed in about 1.2 s'], ['Air control', P.accelAir + ' m/s2, you cannot steer much mid air'], ['Stamina', 'Sprint ' + (P.stamina / P.drain).toFixed(1) + ' s, refill in ' + (P.stamina / P.regen).toFixed(0) + ' s'], ['Air drag', 'Quadratic, coefficient ' + P.airDrag], ['Buoyancy', 'Body density ' + P.bodyDensity + ' against water ' + P.waterDensity + ' kg/m3, so you float'], ['Hard landing', 'Above ' + P.landStun + ' m/s you stagger and lose speed'], ['Steepest climb', Math.round(Math.atan(P.maxSlope * 1.9) * 57.3) + ' degrees'], ['Coyote time', P.coyote * 1000 + ' ms'], ['Jump buffer', P.buffer * 1000 + ' ms'], ['Camera', 'Orbit at ' + P.camDist + ' m, field of view ' + P.fov], ['Network', P.snapHz + ' updates per second, ' + P.interpDelay * 1000 + ' ms smoothing']]
    .forEach(([a, b]) => { const tr = el('tr'); tr.append(el('td', '', a), el('td', '', b)); $('phys').append(tr); });
  const cva = $('cvArc'), gx = cva.getContext('2d');
  function arc() {
    const v = +$('rJump').value, g = +$('rGrav').value; $('oJump').textContent = v + ' m/s'; $('oGrav').textContent = g;
    const hgt = v * v / (2 * g), tt = 2 * v / g, dx = tt * P.run;
    $('arcOut').textContent = 'Height ' + hgt.toFixed(2) + ' m   Air time ' + tt.toFixed(2) + ' s   Running jump ' + dx.toFixed(1) + ' m';
    gx.clearRect(0, 0, 640, 320); gx.fillStyle = '#0a0c14'; gx.fillRect(0, 0, 640, 320); gx.strokeStyle = '#171c2e'; gx.lineWidth = 1;
    for (let x = 0; x < 640; x += 40) { gx.beginPath(); gx.moveTo(x, 0); gx.lineTo(x, 320); gx.stroke(); }
    const sc = 60, y0 = 280; gx.strokeStyle = '#2338ff'; gx.lineWidth = 3; gx.beginPath(); gx.moveTo(0, y0); gx.lineTo(640, y0); gx.stroke();
    gx.strokeStyle = '#d4ff3a'; gx.lineWidth = 4; gx.beginPath(); for (let i = 0; i <= 60; i++) { const t = (i / 60) * tt, x = 60 + t * P.run * sc, y = y0 - (v * t - 0.5 * g * t * t) * sc; i ? gx.lineTo(x, y) : gx.moveTo(x, y); } gx.stroke();
    gx.fillStyle = '#fff'; gx.fillRect(60 + tt * P.run * sc / 2 - 2, y0 - hgt * sc - 2, 4, 4);
    gx.fillStyle = '#59c3ff'; gx.fillRect(50, y0 - 1.8 * sc, 8, 1.8 * sc); gx.font = '12px "JetBrains Mono",monospace'; gx.fillStyle = '#9aa0b8'; gx.fillText('avatar 1.8 m', 64, y0 - 1.8 * sc + 10);
  }
  $('rJump').oninput = $('rGrav').oninput = arc; arc();

  /* ---------- drop timeline ---------- */
  [['90 s', 'Quiet spell. Explore, emote, swim.'], ['T minus 20', 'A horn plays. The banner names the place, the compass and minimap light up.'], ['T minus 20 to 0', 'The crate falls under its parachute. A lime pillar shows where.'], ['Landing', 'Rings burst out. First to touch it takes the coins.'], ['Claimed', 'Confetti, a score line for the winner, then the next countdown starts.']]
    .forEach(([a, b]) => { const li = el('li'); li.append(el('b', '', a), el('span', '', b)); $('tl').append(li); });

  /* ---------- loop ---------- */
  const clock = new T.Clock(); let acc = 0;
  (function loop() {
    requestAnimationFrame(loop); const dt = Math.min(0.05, clock.getDelta()); acc += dt;
    for (const s of stages) { if (!s.on) continue; if (s.fn) s.fn(acc, dt); s.r.render(s.scene, s.cam); }
  })();
})();
