/* Assembles the open world from kit.js pieces. Shared by the design pack and the game. */
(function () {
  const K = window.QKit, T = K.T;
  const MOODS = {
    golden: { top: 0x2338ff, mid: 0x59c3ff, hor: 0xffd9a0, fog: 0xf6d6a8, sun: 0xffe2b0, sunI: 1.7, hemiS: 0xbfd8ff, hemiG: 0x6a5a3a, hemiI: 0.55, exp: 1.0, night: 0, sunPos: [-120, 90, -80] },
    dusk: { top: 0x1a1a5e, mid: 0x6a4aa8, hor: 0xff8a5a, fog: 0xc07a78, sun: 0xff9a6a, sunI: 1.2, hemiS: 0x8a7ac8, hemiG: 0x3a2a3a, hemiI: 0.5, exp: 0.95, night: 0.6, sunPos: [-160, 30, -60] },
    night: { top: 0x04061a, mid: 0x0d1440, hor: 0x2a3a78, fog: 0x1a2250, sun: 0x8aa8ff, sunI: 0.5, hemiS: 0x3a4a9a, hemiG: 0x10142a, hemiI: 0.5, exp: 0.9, night: 1, sunPos: [90, 120, 60] },
  };
  function buildWorld(scene, seed, opts = {}) {
    const wd = K.makeWorldData(seed), R = K.rngOf(seed ^ 0xabc), W = {};
    W.wd = wd; W.group = new T.Group(); scene.add(W.group);
    W.sky = K.makeSky(); scene.add(W.sky);
    W.terrain = K.makeTerrain(wd); W.group.add(W.terrain);
    W.water = K.makeWater(); W.group.add(W.water);
    W.clouds = K.makeClouds(R); W.group.add(W.clouds);
    const place = (obj, x, z, ry = 0, sink = 0.3) => { obj.position.set(x, wd.height(x, z) - sink, z); obj.rotation.y = ry; W.group.add(obj); return obj; };
    const L = (W.landmarks = {}), keep = [], ticks = [];
    L.monument = place(K.makeMonument(), 0, 0); keep.push({ x: 0, z: 0, r: 14 });
    ticks.push((t) => L.monument.userData.tick(t));
    /* lighthouse at the lake shore facing the commons */
    const dir = new T.Vector2(-wd.lakeC.x, -wd.lakeC.z).normalize(); let sx = wd.lakeC.x, sz = wd.lakeC.z;
    for (let i = 0; i < 160 && wd.height(sx, sz) < K.WORLD.water + 2.2; i++) { sx += dir.x * 2; sz += dir.y * 2; }
    L.lighthouse = place(K.makeLighthouse(), sx, sz, 0, 1.2); keep.push({ x: sx, z: sz, r: 9 }); ticks.push((t) => L.lighthouse.userData.tick(t));
    const ang = (a, d) => ({ x: Math.cos(a) * d, z: Math.sin(a) * d });
    let p = ang(0.5 + R(), 95); L.windmill = place(K.makeWindmill(), p.x, p.z, -0.4); keep.push({ ...p, r: 8 }); ticks.push((t) => L.windmill.userData.tick(t));
    const ca = 2.6 + R() * 0.5; p = ang(ca, 120); L.cabins = [];
    for (let i = 0; i < 3; i++) { const q = { x: p.x + (i - 1) * 16 + R() * 3, z: p.z + (i % 2) * 9 }; const c = place(K.makeCabin([K.PAL.coral, K.PAL.cobalt, K.PAL.sun][i]), q.x, q.z, 0.3 + i * 0.2); L.cabins.push(c); keep.push({ ...q, r: 6.5 }); }
    L.fire = place(K.makeCampfire(), p.x + 4, p.z - 11, 0, 0); keep.push({ x: p.x + 4, z: p.z - 11, r: 3 }); ticks.push((t) => L.fire.userData.tick(t, W.mood.night));
    p = { x: wd.peakC.x * 0.62, z: wd.peakC.z * 0.62 }; L.ruins = place(K.makeRuins(), p.x, p.z, 0.8, 0.4); keep.push({ ...p, r: 9 });
    /* lighthouse colliders etc */
    const sc = K.scatter(wd, scene, { keepClear: keep }); W.colliders = sc.colliders.concat(keep.map((k) => ({ x: k.x, z: k.z, r: Math.max(2, k.r * 0.45) }))); W.inst = sc.inst;
    /* lights */
    W.sun = new T.DirectionalLight(0xffffff, 2); W.sun.castShadow = true; W.sun.shadow.mapSize.set(opts.shadow || 2048, opts.shadow || 2048);
    const sh = W.sun.shadow.camera; sh.left = sh.bottom = -60; sh.right = sh.top = 60; sh.near = 1; sh.far = 400; W.sun.shadow.bias = -0.0006; W.sun.shadow.normalBias = 0.5;
    scene.add(W.sun, W.sun.target); W.hemi = new T.HemisphereLight(0xffffff, 0x444444, 1); scene.add(W.hemi);
    scene.fog = new T.Fog(0xffffff, 120, 520);
    W.setMood = (name) => {
      const m = (W.mood = MOODS[name] || MOODS.golden); const u = W.sky.userData.u; u.top.value.set(m.top); u.mid.value.set(m.mid); u.hor.value.set(m.hor);
      scene.fog.color.set(m.fog); W.sun.color.set(m.sun); W.sun.intensity = m.sunI; W.hemi.color.set(m.hemiS); W.hemi.groundColor.set(m.hemiG); W.hemi.intensity = m.hemiI;
      W.sunDir = new T.Vector3(...m.sunPos).normalize(); W.moodName = name;
    };
    W.setMood(opts.mood || 'golden');
    W.follow = (x, y, z) => { W.sun.target.position.set(x, y, z); W.sun.position.copy(W.sun.target.position).addScaledVector(W.sunDir, 160); W.sky.position.set(x, 0, z); };
    W.tick = (t, dt) => { W.water.userData.u.uT.value = t; W.clouds.userData.tick(dt); ticks.forEach((f) => f(t)); };
    return W;
  }
  K.buildWorld = buildWorld; K.MOODS = MOODS;
})();
