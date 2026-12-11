/* Assembles the open world from kit.js pieces. Shared by the design pack and the game. */
(function () {
  const K = window.QKit, T = K.T;
  const MOODS = {
    golden: { top: 0x2c5aa8, mid: 0x6d9fd4, hor: 0xf3c892, fog: 0xd8c4a8, sun: 0xffd2a0, sunI: 3.4, hemiS: 0x9db8dc, hemiG: 0x5a4a38, hemiI: 0.28, exp: 0.8, night: 0, sunPos: [-120, 70, -80], env: 0.9 },
    dusk: { top: 0x15204a, mid: 0x4a4c86, hor: 0xe8805a, fog: 0x9a7482, sun: 0xff9466, sunI: 1.8, hemiS: 0x6c6aa6, hemiG: 0x3a2a3a, hemiI: 0.22, exp: 0.85, night: 0.3, sunPos: [-160, 22, -60], env: 0.7 },
    night: { top: 0x01030a, mid: 0x060c20, hor: 0x16203e, fog: 0x0a1226, sun: 0x9fb4ff, sunI: 0.45, hemiS: 0x2a3a7a, hemiG: 0x0a0e1e, hemiI: 0.14, exp: 1.0, night: 1, sunPos: [90, 120, 60], env: 0.35 },
  };
  function buildWorld(scene, seed, opts = {}) {
    const wd = K.makeWorldData(seed), R = K.rngOf(seed ^ 0xabc), W = {};
    W.wd = wd; W.group = new T.Group(); scene.add(W.group);
    W.sky = K.makeSky(); scene.add(W.sky);
    W.stream = K.makeStream(wd, { radius: opts.radius || 8 }); W.group.add(W.stream.group); W.stream.prime(0, 0);
    W.clouds = K.makeClouds(R); W.group.add(W.clouds);
    const L = (W.landmarks = {}), keep = [], ticks = []; W.land = new T.Group(); W.group.add(W.land);
    const place = (obj, x, z, ry = 0, sink = 0.3) => { obj.position.set(x, wd.height(x, z) - sink, z); obj.rotation.y = ry; W.land.add(obj); return obj; };
    const dryAt = (x, z, r) => { if (wd.height(x, z) < K.WORLD.water + 1.4) return false; for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (wd.height(x + Math.cos(a) * r, z + Math.sin(a) * r) < K.WORLD.water + 0.9) return false; } return true; };
    const nearestDry = (x, z, r) => { if (dryAt(x, z, r)) return { x, z }; for (let s = 4; s < 160; s += 4) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, px = x + Math.cos(a) * s, pz = z + Math.sin(a) * s; if (dryAt(px, pz, r)) return { x: px, z: pz }; } return { x, z }; };
    const FP = { cabin: [3.4, 2.9], barn: [5.4, 7.4], chapel: [4, 6.5], tavern: [5.5, 4.5], watchtower: [3, 3], market: [7, 2], circle: [6.5, 6.5] };
    const heights = (x, z, ry, hw, hd) => { const co = Math.cos(ry), si = Math.sin(ry), hs = []; for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, 0]]) hs.push(wd.height(x + a * co + b * si, z - a * si + b * co)); return hs; };
    const flatAt = (n, x, z, ry0) => { const [hw, hd] = FP[n]; for (let k = 0; k < 8; k++) { const ry = (ry0 || 0) + k * Math.PI / 4, hs = heights(x, z, ry, hw + 0.6, hd + 0.6), lo = Math.min(...hs), hi = Math.max(...hs); if (lo < K.WORLD.water + 1.0 || hi - lo > 1.6) continue; const co = Math.cos(ry), si = Math.sin(ry), dz = hd + 1.8; if (wd.height(x + dz * si, z + dz * co) >= hi - 0.85) return ry; } return null; };
    const flatNear = (n, x, z, ry, maxR) => { let r = flatAt(n, x, z, ry); if (r !== null) return { x, z, ry: r }; for (let s = 5; s < maxR; s += 5) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, px = x + Math.cos(a) * s, pz = z + Math.sin(a) * s; r = flatAt(n, px, pz, ry); if (r !== null) return { x: px, z: pz, ry: r }; } return null; };
    const stashes = [];
    const addStash = (host, n, x, y, z, ry) => { for (const s of K.structStash(n, x, y, z, ry)) { const c = K.makeCoin(); c.scale.setScalar(0.7); c.position.set(s.x, s.y + 0.55, s.z); host.g.add(c); const rec = { x: s.x, z: s.z, y: s.y, obj: c, got: false }; stashes.push(rec); (host.stash = host.stash || []).push(rec); host.ticks && host.ticks.push((t) => { if (!rec.got) { c.rotation.y = t * 1.6; c.position.y = s.y + 0.55 + Math.sin(t * 2) * 0.08; } }); } };
    W.stashes = stashes;
    const struct = (n, p, ry, host) => { const [hw, hd] = FP[n], y = Math.max(...heights(p.x, p.z, ry, hw, hd)), o = K.makeStruct(n); if (!o) return null; o.position.set(p.x, y, p.z); o.rotation.y = ry; host.g.add(o); host.cols.push(...K.structCols(n, p.x, y, p.z, ry)); host.keep.push({ x: p.x, z: p.z, r: Math.hypot(hw, hd) + 1, nocol: true }); addStash(host, n, p.x, y, p.z, ry); return o; };
    const spawn = { g: new T.Group(), cols: [], keep: [] };
    const buildLandmarks = () => {
    while (W.land.children.length) W.land.remove(W.land.children[0]); keep.length = 0; spawn.keep.length = 0; spawn.cols.length = 0; stashes.length = 0; spawn.ticks = ticks; spawn.g = new T.Group(); W.land.add(spawn.g); ticks.length = 0; const R = K.rngOf(seed ^ 0xabc);
    L.monument = place(K.makeMonument(), 0, 0); keep.push({ x: 0, z: 0, r: 14 });
    ticks.push((t) => L.monument.userData.tick(t));
    /* lighthouse at the lake shore facing the commons */
    const dir = new T.Vector2(-wd.lakeC.x, -wd.lakeC.z).normalize(); let sx = wd.lakeC.x, sz = wd.lakeC.z;
    const dry = (x, z) => { for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (wd.height(x + Math.cos(a) * 6, z + Math.sin(a) * 6) < K.WORLD.water + 0.9) return false; } return wd.height(x, z) > K.WORLD.water + 1.6; };
    for (let i = 0; i < 220 && !dry(sx, sz); i++) { sx += dir.x * 2; sz += dir.y * 2; }
    L.lighthouse = place(K.makeLighthouse(), sx, sz, 0, 0.4); keep.push({ x: sx, z: sz, r: 9, nocol: true }); { const y0 = wd.height(sx, sz) - 0.4; spawn.cols.push(...K.structCols('lighthouse', sx, y0, sz, 0)); addStash(spawn, 'lighthouse', sx, y0, sz, 0); } ticks.push((t) => L.lighthouse.userData.tick(t));
    const ang = (a, d) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d });
    let p = ang(0.5 + R(), 95); p = nearestDry(p.x, p.z, 8); L.windmill = place(K.makeWindmill(), p.x, p.z, -0.4); keep.push({ ...p, r: 8, nocol: true }); { const y0 = wd.height(p.x, p.z) - 0.3; spawn.cols.push(...K.structCols('windmill', p.x, y0, p.z, -0.4)); addStash(spawn, 'windmill', p.x, y0, p.z, -0.4); } ticks.push((t) => L.windmill.userData.tick(t));
    const ca = 2.6 + R() * 0.5; p = ang(ca, 120); p = nearestDry(p.x, p.z, 26); L.cabins = [];
    for (let i = 0; i < 3; i++) { const ry = 0.3 + i * 0.2, q = flatNear('cabin', p.x + (i - 1) * 16, p.z + (i % 2) * 9, ry, 60); if (q) L.cabins.push(struct('cabin', q, q.ry, spawn)); }
    const extra = [['tavern', 70, 150, 0.6], ['barn', 150, 110, -0.9], ['chapel', -90, 90, 0.4], ['watchtower', 40, -170, 0], ['market', -40, 70, 0.2], ['circle', 120, -90, 0]];
    extra.forEach(([n, x, z, ry]) => { const q = flatNear(n, x, z, ry, 150); if (q) struct(n, q, q.ry, spawn); });
    const fp = nearestDry(p.x + 4, p.z - 11, 4); L.fire = place(K.makeCampfire(), fp.x, fp.z, 0, 0); keep.push({ x: fp.x, z: fp.z, r: 3 }); ticks.push((t) => L.fire.userData.tick(t, W.mood.night));
    p = nearestDry(wd.peakC.x * 0.62, wd.peakC.z * 0.62, 9); L.ruins = place(K.makeRuins(), p.x, p.z, 0.8, 0.4); keep.push({ ...p, r: 9 });
    keep.push(...spawn.keep);
    };
    buildLandmarks();
    /* lighthouse colliders etc */
    /* landmarks everywhere: each 480 m cell may hold a few, chosen from the cell hash so every player sees the same ones */
    const POI = 480, pois = new Map(), poiKeep = [];
    const slopeOk = (x, z, m) => Math.abs(wd.height(x + 6, z) - wd.height(x - 6, z)) < m && Math.abs(wd.height(x, z + 6) - wd.height(x, z - 6)) < m;
    const shore = (x, z) => { let w = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; if (wd.height(x + Math.cos(a) * 16, z + Math.sin(a) * 16) < K.WORLD.water) w++; } return w >= 2 && w <= 5; };
    const findSpot = (rr, cx, cz, ok) => { for (let t = 0; t < 60; t++) { const x = cx + (rr() - 0.5) * POI * 0.9, z = cz + (rr() - 0.5) * POI * 0.9; if (ok(x, z)) return { x, z }; } return null; };
    function buildPoi(i, j) {
      const rec = { g: new T.Group(), ticks: [], keep: [], cols: [] }, cx = (i + 0.5) * POI, cz = (j + 0.5) * POI;
      if (Math.hypot(cx, cz) < 420) return rec;
      const rr = K.rngOf(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ seed ^ 0x77), at = (o, p, ry, sink) => { o.position.set(p.x, wd.height(p.x, p.z) - sink, p.z); o.rotation.y = ry; rec.g.add(o); return o; };
      const n = 1 + (rr() < 0.55 ? 1 : 0);
      for (let q = 0; q < n; q++) {
        const TY = ['windmill', 'camp', 'ruins', 'lighthouse', 'barn', 'chapel', 'tavern', 'watchtower', 'market', 'circle', 'pier'], type = TY[(rr() * TY.length) | 0];
        if (type === 'lighthouse') { const p = findSpot(rr, cx, cz, (x, z) => dryAt(x, z, 6) && shore(x, z)); if (p) { const ry = rr() * 6.28, o = at(K.makeLighthouse(), p, ry, 0.4), y0 = wd.height(p.x, p.z) - 0.4; rec.ticks.push((t) => o.userData.tick(t)); rec.keep.push({ ...p, r: 9, nocol: true }); rec.cols.push(...K.structCols('lighthouse', p.x, y0, p.z, ry)); addStash(rec, 'lighthouse', p.x, y0, p.z, ry); } }
        else if (type === 'windmill') { const p = findSpot(rr, cx, cz, (x, z) => dryAt(x, z, 8) && slopeOk(x, z, 3)); if (p) { const ry = rr() * 6.28, o = at(K.makeWindmill(), p, ry, 0.3), y0 = wd.height(p.x, p.z) - 0.3; rec.ticks.push((t) => o.userData.tick(t)); rec.keep.push({ ...p, r: 8, nocol: true }); rec.cols.push(...K.structCols('windmill', p.x, y0, p.z, ry)); addStash(rec, 'windmill', p.x, y0, p.z, ry); } }
        else if (type === 'camp') { const p = findSpot(rr, cx, cz, (x, z) => dryAt(x, z, 22) && slopeOk(x, z, 3)); if (p) { const nc = 2 + ((rr() * 2) | 0); for (let c = 0; c < nc; c++) { const ry = 0.3 + c * 0.4, q2 = flatNear('cabin', p.x + (c - 1) * 16 + rr() * 3, p.z + (c % 2) * 9, ry, 30); if (q2) struct('cabin', q2, q2.ry, rec); } const f = { x: p.x + 4, z: p.z - 11 }; if (dryAt(f.x, f.z, 3)) { const o = at(K.makeCampfire(), f, 0, 0); rec.ticks.push((t) => o.userData.tick(t, W.mood.night)); rec.keep.push({ ...f, r: 3 }); } } }
        else if (type === 'pier') { const p = findSpot(rr, cx, cz, (x, z) => { const h = wd.height(x, z); return h > K.WORLD.water + 0.3 && h < K.WORLD.water + 1.6 && shore(x, z); }); if (p) { let a = null; for (let k = 0; k < 16 && !a; k++) { const ang2 = k / 16 * 6.283; if (wd.height(p.x - Math.sin(ang2) * 8, p.z - Math.cos(ang2) * 8) < K.WORLD.water - 0.4 && wd.height(p.x - Math.sin(ang2) * 14, p.z - Math.cos(ang2) * 14) < K.WORLD.water - 0.2) a = ang2; } if (a !== null) { const o = K.makeStruct('pier'); if (o) { o.position.set(p.x, K.WORLD.water + 0.5, p.z); o.rotation.y = a + Math.PI; rec.g.add(o); rec.cols.push(...K.structCols('pier', p.x, K.WORLD.water + 0.5, p.z, a + Math.PI)); rec.keep.push({ ...p, r: 3, nocol: true }); } } } }
        else if (FP[type]) { let ry = 0; const p = findSpot(rr, cx, cz, (x, z) => { const r = flatAt(type, x, z, 0); if (r === null) return false; ry = r; return true; }); if (p) struct(type, p, ry, rec); }
        else { const p = findSpot(rr, cx, cz, (x, z) => dryAt(x, z, 9) && wd.height(x, z) > 6); if (p) { at(K.makeRuins(), p, rr() * 6.28, 0.4); rec.keep.push({ ...p, r: 9 }); } }
      }
      W.land.add(rec.g); return rec;
    }
    const poiUpdate = (x, z) => {
      const pi = Math.floor(x / POI), pj = Math.floor(z / POI); let changed = false;
      for (let j = pj - 1; j <= pj + 1; j++) for (let i = pi - 1; i <= pi + 1; i++) { const key = i + ',' + j; if (!pois.has(key)) { pois.set(key, buildPoi(i, j)); changed = true; } }
      pois.forEach((r, key) => { const [i, j] = key.split(',').map(Number); if (Math.abs(i - pi) > 2 || Math.abs(j - pj) > 2) { W.land.remove(r.g); pois.delete(key); changed = true; if (r.stash) r.stash.forEach((s) => { const k = stashes.indexOf(s); if (k >= 0) stashes.splice(k, 1); }); } });
      if (changed) { poiKeep.length = 0; pois.forEach((r) => poiKeep.push(...r.keep)); }
      return changed;
    };
    let lastFill = null;
    const doScatter = () => { const sc = K.scatter(wd, scene, { keepClear: keep }); W.sc = sc; W.inst = sc.inst; W.colliders = sc.colliders; W.landCols = () => { const o = keep.filter((kp) => !kp.nocol).concat(poiKeep.filter((kp) => !kp.nocol)).map((kp) => ({ x: kp.x, z: kp.z, r: Math.max(2, kp.r * 0.45) })); o.push(...spawn.cols); pois.forEach((r) => o.push(...r.cols)); return o; }; lastFill = null; };
    doScatter();
    W.rescatter = () => { buildLandmarks(); Object.values(W.inst).forEach((im) => { scene.remove(im); im.dispose(); }); doScatter(); if (W.moodName) W.setMood(W.moodName); };
    /* lights */
    W.sun = new T.DirectionalLight(0xffffff, 2); W.sun.castShadow = true; W.sun.shadow.mapSize.set(opts.shadow || 2048, opts.shadow || 2048);
    const sh = W.sun.shadow.camera; sh.left = sh.bottom = -60; sh.right = sh.top = 60; sh.near = 1; sh.far = 400; W.sun.shadow.bias = -0.0006; W.sun.shadow.normalBias = 0.5;
    scene.add(W.sun, W.sun.target); W.hemi = new T.HemisphereLight(0xffffff, 0x444444, 1); scene.add(W.hemi);
    scene.fog = new T.Fog(0xffffff, 120, 520);
    const envScene = new T.Scene(); let pm = null, envRT = null;
    W.setMood = (name) => {
      const m = (W.mood = MOODS[name] || MOODS.golden); const u = W.sky.userData.u; u.top.value.set(m.top); u.mid.value.set(m.mid); u.hor.value.set(m.hor); u.sunCol.value.set(m.sun); u.night.value = m.night;
      scene.fog.color.set(m.fog); W.sun.color.set(m.sun); W.sun.intensity = m.sunI; W.hemi.color.set(m.hemiS); W.hemi.groundColor.set(m.hemiG); W.hemi.intensity = m.hemiI;
      W.sunDir = new T.Vector3(...m.sunPos).normalize(); W.moodName = name; u.sunDir.value.copy(W.sunDir);
      if (opts.renderer) {
        pm = pm || new T.PMREMGenerator(opts.renderer); if (!envScene.children.length) envScene.add(W.sky.clone());
        if (envRT) envRT.dispose(); W.sky.visible = true; const sp = W.sky.position.clone(); envRT = pm.fromScene(envScene, 0, 1, 2000); W.sky.position.copy(sp);
        scene.environment = envRT.texture;
        scene.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial && o.material.envMapIntensity !== undefined && !o.material.userData.keepEnv) o.material.envMapIntensity = m.env; });
      }
      if (opts.renderer && opts.exposure !== false) opts.renderer.toneMappingExposure = m.exp;
    };
    W.setMood(opts.mood || 'golden');
    /* x, z are world metres (can be millions); everything drawn is shifted by the stream origin to keep precision */
    W.follow = (x, y, z) => {
      const S = W.stream; S.update(x, z);
      if (S.rebased) { S.rebased = false; W.land.position.set(-S.origin.x, 0, -S.origin.z); lastFill = null; }
      const lx = x - S.origin.x, lz = z - S.origin.z;
      if (poiUpdate(x, z)) lastFill = null;
      if (!lastFill || Math.hypot(x - lastFill.x, z - lastFill.z) > 24 || lastFill.o !== S.origin.x + ':' + S.origin.z) { W.sc.fill(x, z, S.origin.x, S.origin.z, keep.concat(poiKeep)); lastFill = { x, z, o: S.origin.x + ':' + S.origin.z }; }
      W.sun.target.position.set(lx, y, lz); W.sun.position.copy(W.sun.target.position).addScaledVector(W.sunDir, 160); W.sky.position.set(lx, 0, lz); W.clouds.position.set(lx, 0, lz);
    };
    W.tick = (t, dt) => { W.stream.waterU.uT.value = t; W.clouds.userData.tick(dt); ticks.forEach((f) => f(t)); pois.forEach((r) => r.ticks.forEach((f) => f(t))); };
    return W;
  }
  K.buildWorld = buildWorld; K.MOODS = MOODS;
})();
