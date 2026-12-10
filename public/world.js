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
    const buildLandmarks = () => {
    while (W.land.children.length) W.land.remove(W.land.children[0]); keep.length = 0; ticks.length = 0; const R = K.rngOf(seed ^ 0xabc);
    L.monument = place(K.makeMonument(), 0, 0); keep.push({ x: 0, z: 0, r: 14 });
    ticks.push((t) => L.monument.userData.tick(t));
    /* lighthouse at the lake shore facing the commons */
    const dir = new T.Vector2(-wd.lakeC.x, -wd.lakeC.z).normalize(); let sx = wd.lakeC.x, sz = wd.lakeC.z;
    const dry = (x, z) => { for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (wd.height(x + Math.cos(a) * 6, z + Math.sin(a) * 6) < K.WORLD.water + 0.9) return false; } return wd.height(x, z) > K.WORLD.water + 1.6; };
    for (let i = 0; i < 220 && !dry(sx, sz); i++) { sx += dir.x * 2; sz += dir.y * 2; }
    L.lighthouse = place(K.makeLighthouse(), sx, sz, 0, 0.4); keep.push({ x: sx, z: sz, r: 9 }); ticks.push((t) => L.lighthouse.userData.tick(t));
    const ang = (a, d) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d });
    let p = ang(0.5 + R(), 95); p = nearestDry(p.x, p.z, 8); L.windmill = place(K.makeWindmill(), p.x, p.z, -0.4); keep.push({ ...p, r: 8 }); ticks.push((t) => L.windmill.userData.tick(t));
    const ca = 2.6 + R() * 0.5; p = ang(ca, 120); p = nearestDry(p.x, p.z, 26); L.cabins = [];
    for (let i = 0; i < 3; i++) { const q = { x: p.x + (i - 1) * 16 + R() * 3, z: p.z + (i % 2) * 9 }; const c = place(K.makeCabin([K.PAL.coral, K.PAL.cobalt, K.PAL.sun][i]), q.x, q.z, 0.3 + i * 0.2); L.cabins.push(c); keep.push({ ...q, r: 6.5 }); }
    const fp = nearestDry(p.x + 4, p.z - 11, 4); L.fire = place(K.makeCampfire(), fp.x, fp.z, 0, 0); keep.push({ x: fp.x, z: fp.z, r: 3 }); ticks.push((t) => L.fire.userData.tick(t, W.mood.night));
    p = nearestDry(wd.peakC.x * 0.62, wd.peakC.z * 0.62, 9); L.ruins = place(K.makeRuins(), p.x, p.z, 0.8, 0.4); keep.push({ ...p, r: 9 });
    };
    buildLandmarks();
    /* lighthouse colliders etc */
    let lastFill = null;
    const doScatter = () => { const sc = K.scatter(wd, scene, { keepClear: keep }); W.sc = sc; W.inst = sc.inst; W.colliders = sc.colliders; W.landCols = () => keep.map((kp) => ({ x: kp.x, z: kp.z, r: Math.max(2, kp.r * 0.45) })); lastFill = null; };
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
      if (!lastFill || Math.hypot(x - lastFill.x, z - lastFill.z) > 24 || lastFill.o !== S.origin.x + ':' + S.origin.z) { W.sc.fill(x, z, S.origin.x, S.origin.z, keep); lastFill = { x, z, o: S.origin.x + ':' + S.origin.z }; }
      W.sun.target.position.set(lx, y, lz); W.sun.position.copy(W.sun.target.position).addScaledVector(W.sunDir, 160); W.sky.position.set(lx, 0, lz); W.clouds.position.set(lx, 0, lz);
    };
    W.tick = (t, dt) => { W.stream.waterU.uT.value = t; W.clouds.userData.tick(dt); ticks.forEach((f) => f(t)); };
    return W;
  }
  K.buildWorld = buildWorld; K.MOODS = MOODS;
})();
