/* Quorum world kit: toon materials, characters, props, terrain, physics. Needs THREE r149 (global). */
(function () {
  const T = window.THREE;
  const TAU = Math.PI * 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- palette ---------- */
  const PAL = {
    ink: 0x14161c, cobalt: 0x3f5f80, lime: 0xd1b13c, coral: 0x9c4331, sky: 0x86a9c0, sun: 0xf0c35a, violet: 0x6c6f94,
    cream: 0xdcd2bd, bark: 0x4a3626, stone: 0x8c8982, stone2: 0x65625d,
    skins: [0xffdcb8, 0xf5bd94, 0xd99a6c, 0xb87a4b, 0x8d5a36, 0x5e3920, 0xffe7d6, 0xe8b0a0],
    hair: [0x1a1420, 0x3b2418, 0x6e4a2b, 0xc08a3e, 0xe7c76a, 0xd9503a, 0x2338ff, 0xd4ff3a, 0xf3ead8, 0xff7ab6],
    cloth: [0xd4ff3a, 0x2338ff, 0xff6b4a, 0x59c3ff, 0xffd24a, 0x7b8cff, 0xf3ead8, 0x1d2238, 0x2fbf71, 0xff7ab6, 0x8d5a36, 0x0a0c14],
  };

  /* ---------- toon material + outline ---------- */
  const rampTex = (() => {
    const d = new Uint8Array([70, 70, 70, 255, 150, 150, 150, 255, 215, 215, 215, 255, 255, 255, 255, 255]);
    const t = new T.DataTexture(d, 4, 1, T.RGBAFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t;
  })();
  const matCache = new Map();
  function toon(color, o = {}) {
    const key = color + '|' + (o.flat ? 1 : 0) + '|' + (o.vc ? 1 : 0) + '|' + (o.emissive || 0) + '|' + (o.side || 0);
    if (!o.fresh && matCache.has(key)) return matCache.get(key);
    const m = new T.MeshStandardMaterial({ color, roughness: o.rough != null ? o.rough : 0.86, metalness: o.metal || 0, flatShading: false, vertexColors: !!o.vc, emissive: o.emissive || 0, side: o.side || T.FrontSide });
    if (!o.fresh) matCache.set(key, m); return m;
  }
  const hullMats = new Map();
  function hullMat(t) {
    if (hullMats.has(t)) return hullMats.get(t);
    const m = new T.MeshBasicMaterial({ color: PAL.ink, side: T.BackSide });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * ' + t.toFixed(4) + ';'); };
    hullMats.set(t, m); return m;
  }
  function mesh(geo, color, o = {}) {
    const m = new T.Mesh(geo, o.material || toon(color, o)); m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
    if (o.outline > 0 && !T.QUORUM_PBR) { const h = new T.Mesh(geo, hullMat(o.outline || 0.03)); m.add(h); }
    return m;
  }
  const grp = (...c) => { const g = new T.Group(); c.forEach((x) => x && g.add(x)); return g; };
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  /* ---------- seeded random + noise ---------- */
  function rngOf(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hashStr(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }
  function makeNoise(seed) {
    const r = rngOf(seed), P = new Uint8Array(512), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) P[i] = p[i & 255];
    const g = (h, x, y) => { const a = (h & 7) * 0.7853981; return Math.cos(a) * x + Math.sin(a) * y; };
    const f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const n2 = (x, y) => {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
      const u = f(x), v = f(y), A = P[X] + Y, B = P[X + 1] + Y;
      return lerp(lerp(g(P[A], x, y), g(P[B], x - 1, y), u), lerp(g(P[A + 1], x, y - 1), g(P[B + 1], x - 1, y - 1), u), v);
    };
    const fbm = (x, y, o = 4) => { let s = 0, a = 1, fr = 1, n = 0; for (let i = 0; i < o; i++) { s += n2(x * fr, y * fr) * a; n += a; a *= 0.5; fr *= 2; } return s / n; };
    return { n2, fbm };
  }

  /* ---------- characters ---------- */
  const AV_DEFAULT = { body: 1, skin: 1, hair: 3, hairColor: 1, face: 0, top: 0, topColor: 1, bottomColor: 7, shoeColor: 6, hat: 0, pack: 0 };
  const AV_COUNTS = { body: 3, skin: 8, hair: 6, hairColor: 10, face: 4, top: 4, topColor: 12, bottomColor: 12, shoeColor: 12, hat: 5, pack: 4 };
  const AV_NAMES = {
    body: ['Slim', 'Regular', 'Broad'], hair: ['None', 'Short', 'Bun', 'Spikes', 'Long', 'Mohawk'], face: ['Calm', 'Happy', 'Cool', 'Surprised'],
    top: ['Tee', 'Hoodie', 'Jacket', 'Overalls'], hat: ['None', 'Cap', 'Beanie', 'Headphones', 'Crown'], pack: ['None', 'Backpack', 'Cape', 'Wings'],
  };
  function cleanAvatar(c) {
    const o = { ...AV_DEFAULT };
    if (c && typeof c === 'object') for (const k in AV_DEFAULT) { const v = c[k]; if (Number.isInteger(v) && v >= 0 && v < AV_COUNTS[k]) o[k] = v; }
    return o;
  }
  function makeAvatar(cfgIn) {
    const root = new T.Group(), rig = new T.Group(); root.add(rig);
    const parts = { cfg: null };
    let dyn = null;
    function build(cfgRaw) {
      const c = cleanAvatar(cfgRaw); parts.cfg = c;
      if (dyn) { rig.remove(dyn); dyn.traverse((o) => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); }
      dyn = new T.Group(); rig.add(dyn);
      const sx = [0.9, 1, 1.14][c.body], skin = PAL.skins[c.skin], cloth = PAL.cloth[c.topColor], pants = PAL.cloth[c.bottomColor], shoe = PAL.cloth[c.shoeColor];
      const hip = new T.Group(); hip.position.y = 0.62; dyn.add(hip); parts.hip = hip;
      /* legs */
      const mkLeg = (x) => { const l = new T.Group(); l.position.set(x * sx, 0, 0); const leg = mesh(new T.CapsuleGeometry(0.115, 0.34, 4, 8), pants); leg.position.y = -0.27; const foot = mesh(new T.SphereGeometry(0.15, 10, 8), shoe); foot.scale.set(1, 0.62, 1.35); foot.position.set(0, -0.54, 0.06); l.add(leg, foot); hip.add(l); return l; };
      parts.legL = mkLeg(-0.15); parts.legR = mkLeg(0.15);
      /* torso */
      const torso = new T.Group(); torso.position.y = 0.1; hip.add(torso); parts.torso = torso;
      const body = mesh(new T.CapsuleGeometry(0.29 * sx, 0.3, 6, 12), cloth); body.position.y = 0.3; torso.add(body);
      const belt = mesh(new T.CylinderGeometry(0.295 * sx, 0.295 * sx, 0.1, 14), pants, { outline: 0.02 }); belt.position.y = 0.08; torso.add(belt);
      if (c.top === 1) { const hood = mesh(new T.TorusGeometry(0.2 * sx, 0.075, 8, 16, Math.PI * 1.5), cloth); hood.position.set(0, 0.62, -0.1); hood.rotation.set(-0.5, 0, Math.PI * 0.75); torso.add(hood); }
      if (c.top === 2) { const st = mesh(new T.BoxGeometry(0.06, 0.5, 0.02), PAL.cream, { outline: 0 }); st.position.set(0, 0.32, 0.3 * sx); torso.add(st); const sh = mesh(new T.BoxGeometry(0.6 * sx, 0.07, 0.04), PAL.cream, { outline: 0 }); sh.position.set(0, 0.54, 0.26 * sx); torso.add(sh); }
      if (c.top === 3) { const bib = mesh(new T.BoxGeometry(0.34 * sx, 0.34, 0.06), pants, { outline: 0.02 }); bib.position.set(0, 0.35, 0.28 * sx); torso.add(bib); for (const x of [-1, 1]) { const s = mesh(new T.BoxGeometry(0.05, 0.3, 0.05), pants, { outline: 0.015 }); s.position.set(0.12 * x * sx, 0.6, 0.2); s.rotation.z = -0.15 * x; torso.add(s); } }
      /* arms */
      const mkArm = (x) => { const a = new T.Group(); a.position.set(0.36 * x * sx, 0.5, 0); const arm = mesh(new T.CapsuleGeometry(0.085, 0.3, 4, 8), c.top === 3 ? skin : cloth); arm.position.y = -0.2; const hand = mesh(new T.SphereGeometry(0.1, 10, 8), skin); hand.position.y = -0.42; a.add(arm, hand); torso.add(a); return a; };
      parts.armL = mkArm(-1); parts.armR = mkArm(1);
      /* head */
      const head = new T.Group(); head.position.y = 0.98; torso.add(head); parts.head = head;
      const skull = mesh(new T.SphereGeometry(0.34, 20, 16), skin); skull.scale.set(1.04, 0.98, 1); head.add(skull);
      const eyeM = toon(PAL.ink), face = c.face;
      const eye = (x) => { const e = new T.Mesh(new T.SphereGeometry(0.052, 8, 8), eyeM); e.scale.set(1, face === 2 ? 0.42 : face === 3 ? 1.35 : face === 1 ? 0.7 : 1.1, 0.5); e.position.set(x * 0.135, 0.03, 0.315); e.name = 'eye'; return e; };
      const eL = eye(-1), eR = eye(1); head.add(eL, eR); parts.eyes = [eL, eR];
      const mouth = new T.Mesh(new T.TorusGeometry(face === 3 ? 0.035 : 0.075, 0.016, 6, 14, face === 1 ? Math.PI : face === 3 ? TAU : Math.PI * 0.8), eyeM);
      mouth.position.set(0, face === 1 ? -0.095 : -0.12, 0.318); mouth.rotation.z = face === 1 ? Math.PI : face === 0 ? Math.PI * 1.1 : Math.PI * 1.1; if (face === 3) mouth.scale.set(1, 1.3, 1); head.add(mouth);
      for (const x of [-1, 1]) { const ch = new T.Mesh(new T.CircleGeometry(0.05, 10), toon(0xff8a7a, { fresh: false })); ch.position.set(x * 0.22, -0.06, 0.3); ch.lookAt(x * 0.5, -0.06, 1); ch.material.transparent = true; head.add(ch); }
      for (const x of [-1, 1]) { const ear = mesh(new T.SphereGeometry(0.07, 8, 8), skin, { outline: 0.02 }); ear.position.set(x * 0.34, 0, 0); head.add(ear); }
      /* hair */
      const hc = PAL.hair[c.hairColor], hs = c.hair;
      if (hs > 0) {
        const cap = mesh(new T.SphereGeometry(0.365, 18, 12, 0, TAU, 0, hs === 1 ? 1.25 : 1.45), hc); cap.rotation.x = -0.12; cap.position.y = 0.02; head.add(cap);
        if (hs === 2) { const bun = mesh(new T.SphereGeometry(0.16, 12, 10), hc); bun.position.set(0, 0.42, -0.08); head.add(bun); }
        if (hs === 3) for (let i = 0; i < 7; i++) { const sp = mesh(new T.ConeGeometry(0.075, 0.26, 6), hc, { outline: 0.02 }); const a = (i / 7) * TAU; sp.position.set(Math.cos(a) * 0.2, 0.36 + (i % 2) * 0.04, Math.sin(a) * 0.2); sp.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); head.add(sp); }
        if (hs === 4) { const lg = mesh(new T.CapsuleGeometry(0.3, 0.3, 4, 10), hc); lg.position.set(0, -0.2, -0.18); lg.scale.set(1.02, 1, 0.55); head.add(lg); }
        if (hs === 5) { const mo = mesh(new T.BoxGeometry(0.1, 0.22, 0.5), hc, { outline: 0.02 }); mo.position.set(0, 0.36, -0.02); mo.rotation.x = -0.1; head.add(mo); }
      }
      /* hats */
      if (c.hat === 1) { const cp = mesh(new T.SphereGeometry(0.375, 16, 10, 0, TAU, 0, 1.2), PAL.cloth[(c.topColor + 3) % 12]); cp.position.y = 0.06; const br = mesh(new T.CylinderGeometry(0.2, 0.22, 0.03, 14, 1, false, -0.9, 1.8), PAL.cloth[(c.topColor + 3) % 12], { outline: 0.02 }); br.position.set(0, 0.07, 0.34); br.scale.set(1.3, 1, 1.6); head.add(cp, br); }
      if (c.hat === 2) { const bn = mesh(new T.SphereGeometry(0.385, 16, 10, 0, TAU, 0, 1.3), PAL.cloth[(c.topColor + 5) % 12]); bn.position.y = 0.05; const pp = mesh(new T.SphereGeometry(0.085, 10, 8), PAL.lime); pp.position.y = 0.43; head.add(bn, pp); }
      if (c.hat === 3) { const hb = mesh(new T.TorusGeometry(0.37, 0.028, 6, 20, Math.PI), PAL.ink, { outline: 0.015 }); hb.position.y = 0.0; hb.rotation.z = 0; head.add(hb); for (const x of [-1, 1]) { const cu = mesh(new T.CylinderGeometry(0.11, 0.11, 0.09, 12), PAL.coral); cu.rotation.z = Math.PI / 2; cu.position.set(x * 0.38, 0, 0); head.add(cu); } }
      if (c.hat === 4) { const cr = new T.Group(); const ring = mesh(new T.CylinderGeometry(0.25, 0.28, 0.12, 12, 1, true), PAL.sun, { side: T.DoubleSide }); cr.add(ring); for (let i = 0; i < 6; i++) { const t = mesh(new T.ConeGeometry(0.06, 0.16, 5), PAL.sun, { outline: 0.02 }); const a = (i / 6) * TAU; t.position.set(Math.cos(a) * 0.265, 0.13, Math.sin(a) * 0.265); cr.add(t); } cr.position.y = 0.4; head.add(cr); }
      /* back item */
      if (c.pack === 1) { const bp = mesh(new T.CapsuleGeometry(0.17, 0.2, 4, 10), PAL.cloth[(c.topColor + 4) % 12]); bp.scale.set(1.05 * sx, 1, 0.7); bp.position.set(0, 0.34, -0.33); torso.add(bp); const fl = mesh(new T.BoxGeometry(0.22, 0.08, 0.04), PAL.lime, { outline: 0.015 }); fl.position.set(0, 0.34, -0.45); torso.add(fl); }
      if (c.pack === 2) { const cp = mesh(new T.PlaneGeometry(0.62 * sx, 0.9, 1, 6), PAL.cloth[(c.topColor + 2) % 12], { side: T.DoubleSide, outline: 0 }); cp.position.set(0, 0.2, -0.3); cp.geometry.userData.cape = true; torso.add(cp); parts.cape = cp; const orig = Float32Array.from(cp.geometry.attributes.position.array); parts.capeOrig = orig; }
      if (c.pack === 3) for (const x of [-1, 1]) { const w = mesh(new T.ConeGeometry(0.12, 0.7, 4), PAL.violet, { outline: 0.02 }); w.position.set(x * 0.28, 0.5, -0.36); w.rotation.set(0.2, 0, x * 0.9); w.scale.set(1, 1, 0.3); torso.add(w); const w2 = w.clone(); w2.scale.set(0.8, 0.8, 0.25); w2.position.set(x * 0.4, 0.38, -0.36); w2.rotation.z = x * 1.25; torso.add(w2); }
      /* soft shadow blob */
    }
    build(cfgIn);
    /* animation state */
    const st = { t: 0, blink: 0, blinkT: 2 + Math.random() * 3, land: 0, prevGround: true, face: 0 };
    function update(dt, s) {
      const p = parts; if (!p.hip) return;
      st.t += dt; const t = st.t;
      const sp = clamp(s.speed || 0, 0, 1.4), grounded = s.grounded !== false, emote = s.emote || '';
      /* land squash */
      if (grounded && !st.prevGround) st.land = 1; st.prevGround = grounded; st.land = Math.max(0, st.land - dt * 5);
      const stretch = grounded ? 1 - st.land * 0.14 : 1 + clamp(Math.abs(s.vy || 0) / 40, 0, 0.12);
      rig.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      const f = (s.run ? 11.5 : 8.5) * (0.4 + sp * 0.6), sw = Math.sin(t * f), sw2 = Math.sin(t * f + Math.PI);
      let hipY = 0.62, lean = sp * (s.run ? 0.28 : 0.14), legA = 0, legB = 0, armA = 0, armB = 0, armZL = 0, armZR = 0, twist = 0, headTilt = 0, hipRot = 0;
      if (s.swim) { hipY = 0.4 + Math.sin(t * 3) * 0.03; legA = Math.sin(t * 9) * 0.5; legB = -legA; armA = Math.sin(t * 5) * 1.0 - 0.8; armB = Math.sin(t * 5 + Math.PI) * 1.0 - 0.8; lean = 0.5; }
      else if (!grounded) { legA = (s.vy > 0 ? -0.6 : 0.5); legB = (s.vy > 0 ? 0.5 : -0.3); armA = armB = -2.4; armZL = -0.4; armZR = 0.4; lean = 0.05; }
      else if (sp > 0.05) { legA = sw * 0.95 * sp; legB = sw2 * 0.95 * sp; armA = sw2 * 0.85 * sp; armB = sw * 0.85 * sp; hipY = 0.62 + Math.abs(Math.sin(t * f)) * 0.07 * sp - st.land * 0.1; twist = sw * 0.1 * sp; }
      else { hipY = 0.62 + Math.sin(t * 2.2) * 0.012 - st.land * 0.1; armZL = -0.06 + Math.sin(t * 2.2) * 0.02; armZR = 0.06 - Math.sin(t * 2.2) * 0.02; }
      if (emote && grounded && sp < 0.1) {
        const e = t * 6;
        if (emote === 'wave') { armB = -3.0; armZR = 0.5 + Math.sin(e * 1.3) * 0.5; }
        else if (emote === 'dance') { hipRot = Math.sin(e * 0.5) * 0.35; hipY += Math.abs(Math.sin(e * 0.5)) * 0.1; armA = -2.4 + Math.sin(e * 0.5) * 0.9; armB = -2.4 - Math.sin(e * 0.5) * 0.9; legA = Math.sin(e * 0.5) * 0.4; legB = -legA; headTilt = Math.sin(e * 0.5) * 0.25; }
        else if (emote === 'cheer') { hipY += Math.abs(Math.sin(e * 0.8)) * 0.25; armA = armB = -3.0; armZL = -0.35; armZR = 0.35; legA = legB = -Math.abs(Math.sin(e * 0.8)) * 0.4; }
        else if (emote === 'sit') { hipY = 0.35; legA = legB = -1.45; armA = armB = -0.4; lean = -0.05; }
      }
      p.hip.position.y = hipY; p.hip.rotation.y = hipRot;
      p.legL.rotation.x = legA; p.legR.rotation.x = legB;
      p.torso.rotation.x = lean; p.torso.rotation.y = twist;
      p.armL.rotation.x = armA; p.armR.rotation.x = armB; p.armL.rotation.z = armZL; p.armR.rotation.z = armZR;
      p.head.rotation.z = headTilt; p.head.rotation.x = -lean * 0.6;
      /* blink */
      st.blinkT -= dt; if (st.blinkT < 0) { st.blink = 0.12; st.blinkT = 2 + Math.random() * 3.5; }
      st.blink = Math.max(0, st.blink - dt);
      const bl = st.blink > 0 ? 0.12 : 1; p.eyes.forEach((e) => { e.scale.y = e.userData.sy || (e.userData.sy = e.scale.y); e.scale.y = e.userData.sy * bl; });
      if (p.cape) { const a = p.cape.geometry.attributes.position, o = p.capeOrig; for (let i = 0; i < a.count; i++) { const y = o[i * 3 + 1], k = (0.45 - y) / 0.9; a.setZ(i, o[i * 3 + 2] - k * (0.1 + sp * 0.5) + Math.sin(t * 8 + y * 5) * 0.04 * k * (0.3 + sp)); } a.needsUpdate = true; p.cape.geometry.computeVertexNormals(); }
    }
    return { object: root, rig, parts, update, rebuild: build, get cfg() { return parts.cfg; } };
  }
  function nameSprite(text, color) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
    g.font = '800 30px Archivo, sans-serif'; const w = Math.min(244, g.measureText(text).width + 36);
    g.fillStyle = 'rgba(10,12,20,.82)'; g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 48, 24); g.fill();
    g.fillStyle = color || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 33);
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); s.scale.set(2.0, 0.5, 1); s.renderOrder = 10; return s;
  }

  /* ---------- props ---------- */
  function makeCoin() {
    const g = new T.Group();
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d');
    x.fillStyle = '#d4ff3a'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#0a0c14'; x.font = '900 84px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Q', 64, 70);
    const tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding;
    const face = new T.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.9, emissive: 0x3a2c00, emissiveIntensity: 0.25 });
    const body = mesh(new T.CylinderGeometry(0.5, 0.5, 0.12, 6), PAL.lime, { outline: 0.035 }); body.rotation.x = Math.PI / 2;
    const rim = mesh(new T.CylinderGeometry(0.5, 0.5, 0.15, 6), 0xa9d220, { outline: 0 }); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 0.7, 1);
    const pl = new T.Mesh(new T.CircleGeometry(0.4, 6), face); pl.position.z = 0.075; const pb = pl.clone(); pb.position.z = -0.075; pb.rotation.y = Math.PI;
    g.add(body, rim, pl, pb); return g;
  }
  function makeCrate() {
    const g = new T.Group();
    const box = mesh(new T.BoxGeometry(1.5, 1.2, 1.5), PAL.coral); box.position.y = 0.6; g.add(box);
    for (const x of [-0.5, 0.5]) { const s = mesh(new T.BoxGeometry(0.16, 1.24, 1.54), PAL.lime, { outline: 0.02 }); s.position.set(x, 0.6, 0); g.add(s); }
    const lid = mesh(new T.BoxGeometry(1.62, 0.14, 1.62), PAL.ink, { outline: 0.02 }); lid.position.y = 1.25; g.add(lid);
    const q = new T.Mesh(new T.PlaneGeometry(0.6, 0.6), new T.MeshBasicMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#0a0c14'; x.font = '900 52px Archivo, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Q', 32, 36); const t = new T.CanvasTexture(c); return t; })(), transparent: true }));
    q.position.set(0, 0.6, 0.77); g.add(q); const q2 = q.clone(); q2.position.z = -0.77; q2.rotation.y = Math.PI; g.add(q2);
    return g;
  }
  function makeParachute() {
    const g = new T.Group();
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 8; const x = cv.getContext('2d');
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f3ead8' : '#2338ff'; x.fillRect(i * 32, 0, 32, 8); }
    const tex = new T.CanvasTexture(cv); tex.encoding = T.sRGBEncoding; tex.wrapS = T.RepeatWrapping;
    const canopy = new T.Mesh(new T.SphereGeometry(2.4, 24, 10, 0, TAU, 0, 1.35), new T.MeshStandardMaterial({ map: tex, roughness: 0.9, side: T.DoubleSide })); canopy.position.y = 4.2; canopy.castShadow = true;
    g.add(canopy);
    const mat = new T.LineBasicMaterial({ color: PAL.ink });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, p = [new T.Vector3(Math.cos(a) * 2.2, 3.6 + 0.0, Math.sin(a) * 2.2), new T.Vector3(Math.cos(a) * 0.5, 1.3, Math.sin(a) * 0.5)]; g.add(new T.Line(new T.BufferGeometry().setFromPoints(p), mat)); }
    return g;
  }
  function makeBeacon(color = PAL.lime) {
    const g = new T.Group();
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128; const x = cv.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(212,255,58,0)'); gr.addColorStop(0.7, 'rgba(212,255,58,.55)'); gr.addColorStop(1, 'rgba(212,255,58,.95)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const tex = new T.CanvasTexture(cv);
    const m = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, blending: T.AdditiveBlending });
    const beam = new T.Mesh(new T.CylinderGeometry(1.3, 2.2, 160, 24, 1, true), m); beam.position.y = 80; g.add(beam);
    const ring = new T.Mesh(new T.RingGeometry(2.8, 3.3, 40), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, fog: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; g.add(ring);
    const ring2 = ring.clone(); ring2.material = ring.material.clone(); g.add(ring2);
    g.userData.tick = (t, k = 1) => { beam.rotation.y = t * 0.5; const p = (t * 0.8) % 1; ring.scale.setScalar(1 + p * 3 * k); ring.material.opacity = (1 - p) * 0.9; const p2 = (t * 0.8 + 0.5) % 1; ring2.scale.setScalar(1 + p2 * 3 * k); ring2.material.opacity = (1 - p2) * 0.9; };
    return g;
  }

  /* ---------- landmarks ---------- */
  function makeMonument() {
    const g = new T.Group();
    const base = mesh(new T.CylinderGeometry(7, 7.6, 0.8, 32), PAL.stone); base.position.y = 0.4; g.add(base);
    const step = mesh(new T.CylinderGeometry(5.4, 5.8, 0.6, 32), PAL.cream); step.position.y = 1.1; g.add(step);
    const top = mesh(new T.CylinderGeometry(4.2, 4.2, 0.3, 32), PAL.cobalt); top.position.y = 1.55; g.add(top);
    const tbl = mesh(new T.CylinderGeometry(2.7, 2.7, 0.3, 28), PAL.cream); tbl.position.y = 3.0; g.add(tbl);
    const col = mesh(new T.CylinderGeometry(0.5, 0.9, 1.6, 12), PAL.stone2); col.position.y = 2.2; g.add(col);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const stool = mesh(new T.CylinderGeometry(0.6, 0.5, 0.8, 10), PAL.cloth[i % 12], { outline: 0.04 }); stool.position.set(Math.cos(a) * 3.8, 2.0, Math.sin(a) * 3.8); g.add(stool); }
    const pole = mesh(new T.CylinderGeometry(0.1, 0.12, 6, 8), PAL.ink, { outline: 0.02 }); pole.position.y = 6.1; g.add(pole);
    const flag = mesh(new T.PlaneGeometry(2.2, 1.3, 8, 1), PAL.lime, { side: T.DoubleSide, outline: 0 }); flag.position.set(1.2, 8.2, 0); g.add(flag); g.userData.flag = flag; g.userData.flagO = Float32Array.from(flag.geometry.attributes.position.array);
    g.userData.tick = (t) => { const a = flag.geometry.attributes.position, o = g.userData.flagO; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(t * 4 + o[i * 3] * 2.5) * 0.18 * (o[i * 3] + 1.1)); a.needsUpdate = true; };
    return g;
  }
  function makeLighthouse() {
    const g = new T.Group();
    for (let i = 0; i < 5; i++) { const seg = mesh(new T.CylinderGeometry(2.2 - i * 0.25, 2.45 - i * 0.25, 3, 16), i % 2 ? PAL.cream : PAL.cobalt); seg.position.y = 1.5 + i * 3; g.add(seg); }
    const gal = mesh(new T.CylinderGeometry(2.1, 1.7, 0.5, 16), PAL.ink); gal.position.y = 15.3; g.add(gal);
    const lamp = new T.Mesh(new T.CylinderGeometry(1.0, 1.0, 1.6, 12), new T.MeshBasicMaterial({ color: PAL.sun })); lamp.position.y = 16.3; g.add(lamp);
    const roof = mesh(new T.ConeGeometry(1.5, 1.6, 12), PAL.coral); roof.position.y = 17.9; g.add(roof);
    const beam = new T.Mesh(new T.ConeGeometry(2.4, 26, 16, 1, true), new T.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide, fog: false })); beam.geometry.translate(0, -13, 0); beam.rotation.z = Math.PI / 2; const pivot = new T.Group(); pivot.position.y = 16.3; pivot.add(beam); g.add(pivot);
    g.userData.tick = (t) => { pivot.rotation.y = t * 0.8; };
    return g;
  }
  function makeWindmill() {
    const g = new T.Group();
    const tower = mesh(new T.CylinderGeometry(1.6, 2.6, 7, 10), PAL.cream); tower.position.y = 3.5; g.add(tower);
    const band = mesh(new T.CylinderGeometry(2.0, 2.05, 0.7, 10), PAL.cobalt, { outline: 0.02 }); band.position.y = 2.6; g.add(band);
    const roof = mesh(new T.ConeGeometry(2.2, 2.2, 10), PAL.coral); roof.position.y = 8.0; g.add(roof);
    const door = mesh(new T.BoxGeometry(1.0, 1.8, 0.3), PAL.bark, { outline: 0.02 }); door.position.set(0, 0.9, 2.45); g.add(door);
    const hub = new T.Group(); hub.position.set(0, 6.6, 2.0); g.add(hub);
    for (let i = 0; i < 4; i++) { const arm = new T.Group(); arm.rotation.z = (i / 4) * TAU; const spar = mesh(new T.BoxGeometry(0.2, 5.4, 0.2), PAL.bark, { outline: 0.02 }); spar.position.y = 2.9; const sail = mesh(new T.BoxGeometry(1.1, 3.4, 0.08), PAL.cream, { outline: 0.02 }); sail.position.set(0.65, 3.3, 0); arm.add(spar, sail); hub.add(arm); }
    g.userData.tick = (t) => { hub.rotation.z = t * 0.6; };
    return g;
  }
  function makeCabin(c = PAL.coral) {
    const g = new T.Group();
    const wall = mesh(new T.BoxGeometry(5, 3, 4), PAL.cream); wall.position.y = 1.5; g.add(wall);
    const roof = mesh(new T.ConeGeometry(4.1, 2.6, 4), c); roof.rotation.y = Math.PI / 4; roof.position.y = 4.3; roof.scale.set(1.1, 1, 0.9); g.add(roof);
    const door = mesh(new T.BoxGeometry(1, 1.8, 0.2), PAL.bark, { outline: 0.02 }); door.position.set(0, 0.9, 2.05); g.add(door);
    for (const x of [-1.6, 1.6]) { const w = mesh(new T.BoxGeometry(0.9, 0.9, 0.2), PAL.sky, { outline: 0.02 }); w.position.set(x, 1.8, 2.05); g.add(w); }
    const ch = mesh(new T.BoxGeometry(0.7, 1.6, 0.7), PAL.stone2, { outline: 0.02 }); ch.position.set(1.4, 4.6, -0.8); g.add(ch);
    return g;
  }
  function makeCampfire() {
    const g = new T.Group();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const lg = mesh(new T.CylinderGeometry(0.14, 0.14, 1.4, 6), PAL.bark, { outline: 0.02 }); lg.position.set(Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5); lg.rotation.set(Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0); g.add(lg); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const s = mesh(new T.DodecahedronGeometry(0.28), PAL.stone, { flat: true, outline: 0.02 }); s.position.set(Math.cos(a) * 1.1, 0.15, Math.sin(a) * 1.1); g.add(s); }
    const fire = new T.Mesh(new T.ConeGeometry(0.5, 1.6, 7), new T.MeshBasicMaterial({ color: PAL.sun })); fire.position.y = 0.9; g.add(fire);
    const f2 = new T.Mesh(new T.ConeGeometry(0.3, 1.1, 7), new T.MeshBasicMaterial({ color: PAL.coral })); f2.position.y = 0.7; g.add(f2);
    const light = new T.PointLight(0xffa24a, 0, 24, 1.6); light.position.y = 1.4; g.add(light);
    g.userData.tick = (t, night = 0) => { const k = 1 + Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3) * 0.08; fire.scale.set(k, 1.1 - (k - 1), k); f2.scale.set(1 / k, k, 1 / k); light.intensity = night * 40 * k; };
    return g;
  }
  function makeRuins() {
    const g = new T.Group();
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI + 0.2; const c = mesh(new T.CylinderGeometry(0.7, 0.8, 5 - (i % 2) * 1.6, 10), PAL.stone); c.position.set(Math.cos(a) * 5, (5 - (i % 2) * 1.6) / 2, Math.sin(a) * 5); g.add(c); const cap = mesh(new T.BoxGeometry(1.8, 0.4, 1.8), PAL.stone2, { outline: 0.025 }); cap.position.set(c.position.x, 5 - (i % 2) * 1.6 + 0.2, c.position.z); if (i % 2 === 0) g.add(cap); }
    const lintel = mesh(new T.BoxGeometry(11, 0.9, 1.6), PAL.stone2); lintel.position.set(0, 5.4, 4.6); lintel.rotation.y = 0.2; lintel.rotation.z = 0.04; g.add(lintel);
    return g;
  }
  function makeBridge(len = 14) {
    const g = new T.Group();
    const deck = mesh(new T.BoxGeometry(2.6, 0.3, len), PAL.bark); deck.position.y = 0.2; g.add(deck);
    for (let i = 0; i <= 6; i++) for (const x of [-1.2, 1.2]) { const p = mesh(new T.CylinderGeometry(0.1, 0.1, 1.2, 6), PAL.bark, { outline: 0.02 }); p.position.set(x, 0.9, -len / 2 + (i / 6) * len); g.add(p); }
    for (const x of [-1.2, 1.2]) { const r = mesh(new T.BoxGeometry(0.12, 0.12, len), PAL.cream, { outline: 0.02 }); r.position.set(x, 1.4, 0); g.add(r); }
    return g;
  }

  /* ---------- terrain / world ---------- */
  const WORLD = { size: 640, seg: 400, water: -1.2 };
  function makeWorldData(seed) {
    const N = makeNoise(seed), R = rngOf(seed ^ 0x9e3779b1), CELL = 420;
    const lakeA = R() * TAU, lakeD = 120 + R() * 40, lakeC = { x: Math.cos(lakeA) * lakeD, z: Math.sin(lakeA) * lakeD };
    const rimA = lakeA + Math.PI * (0.8 + R() * 0.4), peakC = { x: Math.cos(rimA) * 190, z: Math.sin(rimA) * 190 };
    const hsh = (i, j, k) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) + seed) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const fc = new Map();
    const feat = (i, j) => {
      const key = i * 4194304 + j; let f = fc.get(key); if (f) return f;
      const px = (i + 0.15 + hsh(i, j, 2) * 0.7) * CELL, pz = (j + 0.15 + hsh(i, j, 3) * 0.7) * CELL, far = Math.hypot(px, pz) > 380;
      f = { lake: far && hsh(i, j, 1) < 0.45 ? { x: px, z: pz, r: 55 + hsh(i, j, 4) * 45, d: 9 + hsh(i, j, 5) * 9 } : null, peak: far && hsh(i, j, 6) < 0.5 ? { x: (i + hsh(i, j, 7)) * CELL, z: (j + hsh(i, j, 8)) * CELL, r: 70 + hsh(i, j, 9) * 70, d: 18 + hsh(i, j, 10) * 34 } : null };
      if (fc.size > 4000) fc.clear(); fc.set(key, f); return f;
    };
    function height(x, z) {
      const r = Math.hypot(x, z), flat = smooth(30, 70, r);
      let h = N.fbm(x * 0.0045, z * 0.0045, 5) * 46 + N.fbm(x * 0.02, z * 0.02, 3) * 4 + N.fbm(x * 0.0006 + 9, z * 0.0006 - 4, 3) * 40 * smooth(250, 900, r);
      h *= flat; h += (1 - flat) * 1.5 + 2.2 * flat;
      h -= smooth(70, 0, Math.hypot(x - lakeC.x, z - lakeC.z)) * 15 * flat; h += smooth(90, 0, Math.hypot(x - peakC.x, z - peakC.z)) * 32 * flat;
      const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const f = feat(i, j);
        if (f.lake) h -= smooth(f.lake.r, 0, Math.hypot(x - f.lake.x, z - f.lake.z)) * f.lake.d * flat;
        if (f.peak) h += smooth(f.peak.r, 0, Math.hypot(x - f.peak.x, z - f.peak.z)) * f.peak.d * flat;
      }
      return h;
    }
    function biome(x, z, h) {
      const m = N.fbm(x * 0.008 + 40, z * 0.008 - 12, 3), tp = N.fbm(x * 0.006 - 70, z * 0.006 + 31, 3);
      if (h > 31) return 'snow'; if (h > 20) return 'rock'; if (h < WORLD.water + 0.9) return 'sand';
      if (Math.hypot(x, z) < 52) return 'meadow'; if (tp > 0.12) return 'autumn'; if (m > 0.06) return 'forest'; return 'meadow';
    }
    return { seed, N, R, height, biome, lakeC, peakC };
  }
  const BIOME_COL = { meadow: [0xb8c88a, 0xa9bd7a], forest: [0x8fae82, 0x83a276], autumn: [0xd9a05a, 0xc88442], sand: [0xf0dfb8, 0xe6d2a4], rock: [0xa9a49c, 0x9a958d], snow: [0xffffff, 0xf2f6fb] };
  const assets = {};
  function loadAssets() {
    const names = ['pine_a', 'pine_b', 'oak_a', 'oak_b', 'oak_aut_a', 'oak_aut_b', 'rock_a', 'rock_b', 'bush_a'];
    return Promise.all(names.map((n) => new Promise((res) => new T.GLTFLoader().load('/models/' + n + '.glb', (g) => {
      g.scene.updateMatrixWorld(true); const parts = [];
      g.scene.traverse((o) => { if (o.isMesh) { const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const hasMap = !!(o.material && o.material.map); if (hasMap) { o.material.side = T.DoubleSide; o.material.roughness = 0.9; o.material.metalness = 0; o.material.envMapIntensity = 0.8; } else if (!geo.attributes.color) geo.deleteAttribute('color'); parts.push({ geo, mat: hasMap ? o.material : null }); } });
      if (parts.length) assets[n] = parts; res();
    }, undefined, () => res()))));
  }
  const texLoader = new T.TextureLoader(), texCache = {};
  function tex(n) {
    if (texCache[n]) return texCache[n];
    const t = texLoader.load('/tex/' + n + (n === 'grass' || n === 'ground_n' || n.startsWith('water_n') ? '.jpg' : '.png')); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = /_n/.test(n) ? T.LinearEncoding : T.sRGBEncoding; t.anisotropy = 8; return (texCache[n] = t);
  }
  /* ---------- chunk streaming: an effectively unbounded world ---------- */
  const CH = 64, LIM = 5e6, REBASE = 3072;
  const BC = {}; for (const b in BIOME_COL) BC[b] = BIOME_COL[b].map((h) => new T.Color(h));
  function makeStream(wd, opts = {}) {
    const S = { origin: { x: 0, z: 0 }, chunks: new Map(), group: new T.Group(), rebased: false, radius: opts.radius || 8, tris: 0 };
    const nz = makeNoise(wd.seed ^ 5), c = new T.Color(), tmat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: T.DoubleSide });
    const U = { tNm: { value: tex('ground_n') }, uWater: { value: WORLD.water }, tG: { value: tex('grass') }, tD: { value: tex('dirt') }, tR: { value: tex('rock') }, tS: { value: tex('sand') }, tN: { value: tex('snow') } };
    const mat = tmat;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aS; varying vec4 vW; varying float vS; varying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vS = aS; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tG,tD,tR,tS,tN,tNm; uniform float uWater; varying vec4 vW; varying float vS; varying vec3 vWP;\nvec4 lay(sampler2D t, vec2 p, float s){ vec4 a=texture2D(t,p/s); vec4 b=texture2D(t,p/(s*0.29)+0.37); return mix(a,b,0.30); }')
        .replace('#include <map_fragment>', `vec2 wp = vWP.xz;
          vec4 cg = lay(tG, wp, 5.0); cg.a = dot(cg.rgb, vec3(0.3, 0.59, 0.11)); vec4 cd = lay(tD, wp, 5.5), cr = lay(tR, wp, 9.0), cs = lay(tS, wp, 6.0), cn = lay(tN, wp, 8.0);
          vec4 ground = cg*vW.x + cd*vW.y + cr*vW.z + cs*vW.w;
          vec4 tex = mix(ground, cn, vS);
          float hgt = tex.a;
          float wet = smoothstep(uWater + 1.15, uWater + 0.1, vWP.y);
          diffuseColor.rgb *= tex.rgb * mix(1.0, 0.55, wet);
          float rough = clamp(0.93*vW.x + 0.95*vW.y + 0.78*vW.z + 0.95*vW.w, 0.0, 1.0); rough = mix(rough, 0.6, vS); rough = mix(rough, 0.28, wet);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rough;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 dH = vec2(dFdx(hgt), dFdy(hgt)); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2); normal = normalize(abs(det) * normal - 1.2 * grad); }
          { vec3 n1 = texture2D(tNm, wp / 3.2).xyz * 2.0 - 1.0, n2 = texture2D(tNm, wp / 0.8 + 0.5).xyz * 2.0 - 1.0; vec3 pert = vec3(n1.x + n2.x * 0.6, 0.0, -(n1.y + n2.y * 0.6)) * 0.55 * (1.0 - vS * 0.7) * (1.0 - vW.w * 0.75 - vW.z * 0.3); normal = normalize(normal + (viewMatrix * vec4(pert, 0.0)).xyz); }`);
    };
    const wu = { uT: { value: 0 }, tW1: { value: tex('water_n1') }, tW2: { value: tex('water_n2') } }; S.waterU = wu;
    const wmat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 1, envMapIntensity: 1.5, depthWrite: false });
    const s = wu, u = wu;
    wmat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; attribute float aD; varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz; vD = aD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uT; uniform sampler2D tW1, tW2; varying vec3 vWp; varying float vD;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        float depthM = max(vD, 0.0);
        vec3 shallow = vec3(0.26, 0.58, 0.56), deepc = vec3(0.02, 0.13, 0.22);
        vec3 wcol = mix(shallow, deepc, smoothstep(0.0, 7.0, depthM));
        float wob = (vn(vWp.xz * 1.7 + uT * 0.35) - 0.5) * 0.22 + sin(uT * 1.3 + vWp.x * 0.6) * 0.05;
        float foam = (1.0 - smoothstep(0.0, 0.55, depthM + wob)) * (0.55 + 0.45 * vn(vWp.xz * 4.0 - uT * 0.6));
        float foam2 = smoothstep(0.62, 0.5, abs(depthM - 0.9 - 0.5 * sin(uT * 0.8 + vWp.x * 0.15)) ) * 0.0;
        diffuseColor.rgb = mix(wcol, vec3(0.93, 0.97, 1.0), clamp(foam, 0.0, 1.0));
        diffuseColor.a = clamp(mix(0.30, 0.97, smoothstep(0.0, 2.6, depthM)) + foam, 0.0, 1.0) * step(0.001, depthM + 0.2);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 p = vWp.xz; float dx = 0.0, dz = 0.0;
            dx += cos(p.x*0.35 + p.y*0.12 + uT*0.9)*0.35*0.10 + cos(p.x*1.1 - p.y*0.7 + uT*1.7)*0.9*0.035 + cos(p.x*2.7 + p.y*3.1 - uT*2.6)*2.9*0.010;
            dz += cos(p.x*0.12 + p.y*0.31 - uT*0.7)*0.31*0.10 + cos(p.x*0.6 + p.y*1.3 - uT*1.4)*1.3*0.035 + cos(p.x*3.3 - p.y*2.4 + uT*2.1)*3.3*0.010;
            vec3 a1 = texture2D(tW1, p / 9.0 + vec2(uT * 0.012, uT * 0.008)).xyz * 2.0 - 1.0, a2 = texture2D(tW2, p / 3.3 - vec2(uT * 0.02, -uT * 0.015)).xyz * 2.0 - 1.0; dx += (a1.x * 0.5 + a2.x * 0.35) * 0.55; dz += (a1.y * 0.5 + a2.y * 0.35) * 0.55;
            vec3 nW = normalize(vec3(-dx, 1.0, -dz)); normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`);
    };
    const wIdx = new Map();
    const gridIndex = (seg) => {
      if (wIdx.has(seg)) return wIdx.get(seg); const n = seg + 1, idx = [];
      for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * n + i, b = a + 1, d = a + n, e = d + 1; idx.push(a, d, b, b, d, e); }
      wIdx.set(seg, idx); return idx;
    };
    function build(cx, cz, seg) {
      const x0 = cx * CH, z0 = cz * CH, st = CH / seg, n = seg + 1, B = n + 2, H = new Float32Array(B * B);
      for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) H[j * B + i] = wd.height(x0 + (i - 1) * st, z0 + (j - 1) * st);
      const skirt = 4 * n, V = n * n + skirt, pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), col = new Float32Array(V * 3), aW = new Float32Array(V * 4), aS = new Float32Array(V), aD = new Float32Array(n * n);
      let minH = 1e9;
      const fill = (v, i, j, drop) => {
        const hh = H[(j + 1) * B + i + 1], x = x0 + i * st, z = z0 + j * st;
        const gx = (H[(j + 1) * B + i] - H[(j + 1) * B + i + 2]) / (2 * st), gz = (H[j * B + i + 1] - H[(j + 2) * B + i + 1]) / (2 * st), il = 1 / Math.hypot(gx, 1, gz);
        pos[v * 3] = i * st - CH / 2; pos[v * 3 + 1] = hh - drop; pos[v * 3 + 2] = j * st - CH / 2; nor[v * 3] = gx * il; nor[v * 3 + 1] = il; nor[v * 3 + 2] = gz * il;
        const slope = 1 - il, b = wd.biome(x, z, hh), pair = BC[b], hv = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
        c.copy(pair[hv > 0.5 ? 1 : 0]).offsetHSL(0, 0, (hv - 0.5) * 0.06);
        const patch = nz.fbm(x * 0.045, z * 0.045, 3) * 0.5 + 0.5, fine = nz.fbm(x * 0.2 + 40, z * 0.2, 2) * 0.5 + 0.5;
        let g = 1, d = 0, r = 0, sa = 0, sn = 0;
        if (b === 'forest' || b === 'autumn') { d = smooth(0.35, 0.7, patch) * 0.8; g = 1 - d; }
        if (b === 'meadow') { d = smooth(0.62, 0.85, fine * patch) * 0.45; g = 1 - d; }
        if (b === 'rock') { r = 0.55; g = 0.25; d = 0.2; }
        r = Math.max(r, smooth(0.16, 0.34, slope + (fine - 0.5) * 0.06));
        if (b === 'sand' || hh < WORLD.water + 0.9) sa = smooth(WORLD.water + 2.0, WORLD.water + 0.4, hh) * 0.9 + (b === 'sand' ? 0.6 : 0);
        sn = b === 'snow' ? (1 - smooth(0.34, 0.6, slope)) * 0.95 : 0;
        const sum = g + d + r + sa || 1; aW[v * 4] = g / sum; aW[v * 4 + 1] = d / sum; aW[v * 4 + 2] = r / sum; aW[v * 4 + 3] = sa / sum; aS[v] = sn;
        col[v * 3] = 0.55 + c.r * 0.45; col[v * 3 + 1] = 0.55 + c.g * 0.45; col[v * 3 + 2] = 0.55 + c.b * 0.45; return hh;
      };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const hh = fill(j * n + i, i, j, 0); if (hh < minH) minH = hh; aD[j * n + i] = WORLD.water - hh; }
      const idx = gridIndex(seg).slice(); let v = n * n; const sk = (a, b, c2, d2) => idx.push(a, b, c2, c2, b, d2);
      const edge = (get, flip) => { const base = v; for (let t = 0; t < n; t++) { const i = get(t); fill(v++, i[0], i[1], 3.5); } for (let t = 0; t < n - 1; t++) { const a = get(t), b = get(t + 1), ia = a[1] * n + a[0], ib = b[1] * n + b[0], sa = base + t, sb = base + t + 1; if (flip) sk(ib, ia, sb, sa); else sk(ia, ib, sa, sb); } };
      edge((t) => [t, 0], false); edge((t) => [t, seg], true); edge((t) => [0, t], true); edge((t) => [seg, t], false);
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3));
      geo.setAttribute('aW', new T.BufferAttribute(aW, 4)); geo.setAttribute('aS', new T.BufferAttribute(aS, 1)); geo.setIndex(idx); geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true; mesh.position.set(x0 + CH / 2 - S.origin.x, 0, z0 + CH / 2 - S.origin.z); S.group.add(mesh);
      const rec = { cx, cz, seg, mesh, water: null, tris: idx.length / 3 };
      if (minH < WORLD.water + 0.4) {
        const wp = new Float32Array(n * n * 3); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; wp[q * 3] = i * st - CH / 2; wp[q * 3 + 1] = WORLD.water; wp[q * 3 + 2] = j * st - CH / 2; }
        const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(wp, 3)); wg.setAttribute('aD', new T.BufferAttribute(aD, 1)); wg.setIndex(gridIndex(seg)); wg.computeBoundingSphere();
        const wm = new T.Mesh(wg, wmat); wm.position.copy(mesh.position); wm.renderOrder = 2; S.group.add(wm); rec.water = wm;
      }
      S.tris += rec.tris; return rec;
    }
    function drop(rec) { S.group.remove(rec.mesh); rec.mesh.geometry.dispose(); if (rec.water) { S.group.remove(rec.water); rec.water.geometry.dispose(); } S.tris -= rec.tris; }
    const lodOf = (d) => (d <= 3.2 ? 40 : d <= 5.5 ? 20 : 10);
    let queue = [], last = null;
    S.local = (x, z) => ({ x: x - S.origin.x, z: z - S.origin.z });
    S.update = (wx, wz, budget = 5) => {
      wx = clamp(wx, -LIM, LIM); wz = clamp(wz, -LIM, LIM);
      if (Math.hypot(wx - S.origin.x, wz - S.origin.z) > REBASE) {
        S.origin.x = Math.round(wx / CH) * CH; S.origin.z = Math.round(wz / CH) * CH; S.rebased = true;
        S.chunks.forEach((r) => { r.mesh.position.set(r.cx * CH + CH / 2 - S.origin.x, 0, r.cz * CH + CH / 2 - S.origin.z); if (r.water) r.water.position.copy(r.mesh.position); });
      }
      const pcx = Math.floor(wx / CH), pcz = Math.floor(wz / CH);
      if (!last || last.x !== pcx || last.z !== pcz) {
        last = { x: pcx, z: pcz }; const R = S.radius, want = new Map();
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = Math.hypot(dx, dz); if (d <= R) want.set((pcx + dx) + ',' + (pcz + dz), { cx: pcx + dx, cz: pcz + dz, d, seg: lodOf(d) }); }
        S.chunks.forEach((r, key) => { const w = want.get(key); if (!w && Math.hypot(r.cx - pcx, r.cz - pcz) > R + 1.5) { drop(r); S.chunks.delete(key); } });
        queue = []; want.forEach((w, key) => { const r = S.chunks.get(key); if (!r || r.seg !== w.seg) queue.push({ ...w, key }); }); queue.sort((a, b) => a.d - b.d);
      }
      const t0 = performance.now();
      while (queue.length && performance.now() - t0 < budget) { const w = queue.shift(), old = S.chunks.get(w.key); if (old) drop(old); S.chunks.set(w.key, build(w.cx, w.cz, w.seg)); }
      S.pending = queue.length;
    };
    S.prime = (wx, wz, ring = 3) => { S.update(wx, wz, 0); let n = 0; while (queue.length && queue[0].d <= ring) { const w = queue.shift(); S.chunks.set(w.key, build(w.cx, w.cz, w.seg)); n++; } };
    return S;
  }
  function makeSky() {
    const g = new T.SphereGeometry(900, 32, 20);
    const u = { top: { value: new T.Color(0x2f5fb0) }, mid: { value: new T.Color(0x6fa0d6) }, hor: { value: new T.Color(0xf2c58f) }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color(0xffd3a0) }, night: { value: 0 } };
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 top,mid,hor,sunDir,sunCol; uniform float night; varying vec3 p;
        float h21(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); }
        void main(){ vec3 d=normalize(p); float h=clamp(d.y,0.,1.);
          vec3 c=mix(hor,mid,pow(h,0.45)); c=mix(c,top,smoothstep(0.2,0.95,h));
          float sd=max(dot(d,normalize(sunDir)),0.);
          c+=sunCol*(pow(sd,900.)*14.+pow(sd,18.)*0.45+pow(sd,4.)*0.14);
          if(d.y<0.) c=mix(hor*0.8,hor*0.55,clamp(-d.y*4.,0.,1.));
          vec2 sp=floor(d.xz/(abs(d.y)+0.2)*90.); float st=step(0.9965,h21(sp))*night*smoothstep(0.05,0.3,d.y); c+=vec3(st);
          gl_FragColor=vec4(c,1.); }` });
    const s = new T.Mesh(g, m); s.userData.u = u; s.renderOrder = -10; return s;
  }
  function makeClouds(rnd) {
    const g = new T.Group(), mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x303a50, transparent: true, opacity: 0.92 });
    for (let i = 0; i < 22; i++) {
      const c = new T.Group(); const n = 3 + ((rnd() * 3) | 0);
      for (let j = 0; j < n; j++) { const b = new T.Mesh(new T.IcosahedronGeometry(7 + rnd() * 6, 1), mat); b.position.set((j - n / 2) * 9 + rnd() * 4, rnd() * 3, rnd() * 5); b.scale.y = 0.62; c.add(b); }
      c.position.set((rnd() - 0.5) * 900, 90 + rnd() * 50, (rnd() - 0.5) * 900); c.userData.v = 1.5 + rnd() * 2; g.add(c);
    }
    g.userData.tick = (dt) => g.children.forEach((c) => { c.position.x += c.userData.v * dt; if (c.position.x > 480) c.position.x = -480; });
    return g;
  }
  /* scatter props with colliders */
  function scatter(wd, scene, opts = {}) {
    const R = rngOf(wd.seed ^ 0x51ed), colliders = [], inst = {};
    const mk = (name, geo, mat, n) => { const im = new T.InstancedMesh(geo, mat, n); im.castShadow = true; im.receiveShadow = true; im.count = 0; im.userData.name = name; inst[name] = im; scene.add(im); return im; };
    const pine = (() => { const g1 = new T.ConeGeometry(2.0, 3.6, 7); g1.translate(0, 3.6, 0); const g2 = new T.ConeGeometry(1.5, 3.0, 7); g2.translate(0, 5.6, 0); const g3 = new T.ConeGeometry(1.0, 2.4, 7); g3.translate(0, 7.4, 0); const tr = new T.CylinderGeometry(0.28, 0.4, 2.2, 6); tr.translate(0, 1.1, 0); return [tr, g1, g2, g3]; })();
    const mkMerged = (geos, cols) => { const parts = geos.map((g, i) => { const cg = g.clone(); const n = cg.attributes.position.count, a = new Float32Array(n * 3), c = new T.Color(cols[i]); for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; } cg.setAttribute('color', new T.BufferAttribute(a, 3)); return cg.index ? cg.toNonIndexed() : cg; }); let tot = 0; parts.forEach((p) => (tot += p.attributes.position.count)); const out = new T.BufferGeometry(), P = new Float32Array(tot * 3), Nn = new Float32Array(tot * 3), C = new Float32Array(tot * 3); let o = 0; for (const p of parts) { P.set(p.attributes.position.array, o * 3); Nn.set(p.attributes.normal.array, o * 3); C.set(p.attributes.color.array, o * 3); o += p.attributes.position.count; } out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(Nn, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3)); return out; };
    const vm = toon(0xffffff, { vc: true, fresh: true, rough: 0.92 });
    const pineG = mkMerged(pine, [PAL.bark, 0x2c4a2e, 0x34573a, 0x3d6644]);
    const roundG = mkMerged([new T.CylinderGeometry(0.35, 0.5, 2.6, 6).translate(0, 1.3, 0), new T.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0), new T.IcosahedronGeometry(1.7, 1).translate(1.4, 3.8, 0.6)], [PAL.bark, 0x4f7a3a, 0x628c46]);
    const autG = mkMerged([new T.CylinderGeometry(0.35, 0.5, 2.6, 6).translate(0, 1.3, 0), new T.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0), new T.IcosahedronGeometry(1.7, 1).translate(1.4, 3.8, 0.6)], [PAL.bark, 0xb8661f, 0xc98a2a]);
    const rockG = mkMerged([new T.DodecahedronGeometry(1.4, 0).translate(0, 0.6, 0)], [0x85817a]);
    const bushG = mkMerged([new T.IcosahedronGeometry(0.9, 0).translate(0, 0.5, 0)], [0x4a6b36]);
    const flowerG = mkMerged([new T.CylinderGeometry(0.03, 0.03, 0.5, 4).translate(0, 0.25, 0), new T.SphereGeometry(0.15, 6, 5).translate(0, 0.55, 0)], [0x4a6b36, 0xf0eadc]);
    const real = !!assets.pine_a;
    const mkA = (name, key, geo, cap) => {
      const ps = assets[key];
      if (!ps) return mk(name, geo, vm, cap);
      const parts = ps.map((p, i) => mk(name + '_' + i, p.geo, p.mat || vm, cap)); return { parts, count: 0, instanceMatrix: { count: cap } };
    };
    const iPine = mkA('pine', 'pine_a', pineG, real ? 1100 : 1800), iRound = mkA('round', 'oak_a', roundG, real ? 220 : 1200), iAut = mkA('autumn', 'oak_aut_a', autG, real ? 400 : 900), iRock = mkA('rock', 'rock_a', rockG, real ? 220 : 500), iBush = mkA('bush', 'bush_a', bushG, 700), iFlower = mk('flower', flowerG, vm, 2200);
    const iPine2 = real ? mkA('pine2', 'pine_b', pineG, 1100) : iPine, iRound2 = real ? mkA('round2', 'oak_b', roundG, 220) : iRound, iAut2 = real ? mkA('autumn2', 'oak_aut_b', autG, 400) : iAut, iRock2 = real ? mkA('rock2', 'rock_b', rockG, 220) : iRock;
    const keepClear0 = 0;
    const keep = opts.keepClear || [];
    const dummy = new T.Object3D(), tint = new T.Color();
    const place = (im, x, y, z, s, ry, col) => { if (im.count >= im.instanceMatrix.count) return; dummy.position.set(x, y, z); dummy.rotation.set(0, ry, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); const ps = im.parts || [im]; if (col != null) tint.set(col); for (const p of ps) { p.setMatrixAt(im.count, dummy.matrix); if (col != null) p.setColorAt(im.count, tint); p.count = im.count + 1; } im.count++; };
    const wraps = [iPine, iPine2, iRound, iRound2, iAut, iAut2, iRock, iRock2, iBush, iFlower];
    function fill(cx, cz, ox, oz, keepNow = keep) {
      colliders.length = 0; for (const im of wraps) { im.count = 0; for (const p of im.parts || [im]) p.count = 0; }
      const CS = 6, RAD = 150;
      for (let cj = Math.floor((cz - RAD) / CS); cj <= Math.floor((cz + RAD) / CS); cj++) for (let ci = Math.floor((cx - RAD) / CS); ci <= Math.floor((cx + RAD) / CS); ci++) {
        const R = rngOf(Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663) ^ wd.seed);
        for (let q = 0; q < 3; q++) {
          const x = (ci + R()) * CS, z = (cj + R()) * CS, s = 0.8 + R() * 0.7, ry = R() * TAU, roll = R(), thin = R(), pick = R() < 0.5, d = Math.hypot(x - cx, z - cz), lx = x - ox, lz = z - oz;
          if (d > RAD || (d > 60 && thin < ((d - 60) / 90) * 0.75)) continue;
          if (keepNow.some((kp) => Math.hypot(x - kp.x, z - kp.z) < kp.r)) continue;
          const h = wd.height(x, z); if (h < WORLD.water + 0.8) continue;
          const b = wd.biome(x, z, h), r = Math.hypot(x, z);
          if (b === 'forest') { if (roll < 0.34) { place(pick ? iPine : iPine2, lx, h - 0.2, lz, s, ry); colliders.push({ x, z, r: 0.55 * s }); } else if (roll < 0.4) place(iBush, lx, h, lz, s, ry); }
          else if (b === 'meadow') { if (roll < 0.035 && r > 56) { place(pick ? iRound : iRound2, lx, h - 0.2, lz, s, ry); colliders.push({ x, z, r: 0.6 * s }); } else if (roll < 0.05) place(iBush, lx, h, lz, s, ry); else if (roll < 0.22) place(iFlower, lx, h, lz, 0.8 + R() * 0.8, ry, PAL.cloth[(R() * 12) | 0]); }
          else if (b === 'autumn') { if (roll < 0.24) { place(pick ? iAut : iAut2, lx, h - 0.2, lz, s, ry); colliders.push({ x, z, r: 0.6 * s }); } else if (roll < 0.28) place(iBush, lx, h, lz, s, ry); }
          else if (b === 'rock') { if (roll < 0.06) { place(pick ? iRock : iRock2, lx, h - 0.2, lz, s * 1.4, ry); colliders.push({ x, z, r: 1.3 * s * 1.4 }); } else if (roll < 0.1) place(pick ? iPine : iPine2, lx, h - 0.2, lz, s * 0.9, ry); }
          else if (b === 'sand') { if (roll < 0.02) { place(pick ? iRock : iRock2, lx, h - 0.2, lz, s * 0.8, ry); colliders.push({ x, z, r: 1.1 * s * 0.8 }); } }
        }
      }
      for (const im of Object.values(inst)) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
    return { colliders, inst, fill };
  }

  /* ---------- particles ---------- */
  function makeFx(scene, max = 400) {
    const geo = new T.BufferGeometry(), pos = new Float32Array(max * 3), col = new Float32Array(max * 3), sz = new Float32Array(max);
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setAttribute('size', new T.BufferAttribute(sz, 1));
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexColors: true, uniforms: { px: { value: 1 } },
      vertexShader: 'attribute float size; varying vec3 c; uniform float px; void main(){ c=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*px/(-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 c; void main(){ vec2 d=gl_PointCoord-.5; float a=smoothstep(.5,.3,length(d)); if(a<.01) discard; gl_FragColor=vec4(c,a); }' });
    const pts = new T.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    const P = Array.from({ length: max }, () => ({ life: 0 })); let head = 0; const cc = new T.Color();
    function emit(n, x, y, z, o) {
      for (let i = 0; i < n; i++) {
        const p = P[head]; head = (head + 1) % max; const a = Math.random() * TAU, sp = (o.speed || 2) * (0.4 + Math.random() * 0.8);
        p.x = x + (Math.random() - 0.5) * (o.spread || 0); p.y = y; p.z = z + (Math.random() - 0.5) * (o.spread || 0);
        p.vx = Math.cos(a) * sp * (o.flat ? 1 : 0.6); p.vz = Math.sin(a) * sp * (o.flat ? 1 : 0.6); p.vy = (o.up || 3) * (0.5 + Math.random() * 0.7);
        p.g = o.g == null ? 9 : o.g; p.life = p.max = (o.life || 0.6) * (0.7 + Math.random() * 0.6); p.size = (o.size || 40) * (0.6 + Math.random() * 0.8); p.c = o.color || 0xffffff; p.fade = o.fade !== false;
      }
    }
    function update(dt, px) {
      mat.uniforms.px.value = px;
      for (let i = 0; i < max; i++) { const p = P[i]; if (p.life > 0) { p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = Math.max(0, p.life / p.max); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; cc.set(p.c); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; sz[i] = p.size * (p.fade ? k : 1); } else { sz[i] = 0; } }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = true;
    }
    return { emit, update };
  }

  /* ---------- physics ---------- */
  /* all locomotion tuning lives here: metres, seconds, radians */
  const PHYS = { gravity: 9.81, walk: 2.4, jog: 6.2, run: 10.5, swim: 2.4, swimSprint: 3.6, swimDepth: 1.15, swimFloat: 0.95, jump: 3.15, jumpRunBoost: 1.12, prepStand: 0.15, prepRun: 0.09, accelGround: 11, accelSprint: 6.5, brake: 15, brakeSprint: 11, accelAir: 1.6, turnWalk: 11, turnSprint: 5.5, landMin: 0.1, landStun: 4.6, slopeSlow: 0.8, coyote: 0.1, buffer: 0.12, radius: 0.35, maxSlope: 0.37, stamina: 100, drain: 8, regen: 5, camDist: 4.2, fov: 58, snapHz: 15, interpDelay: 0.12, airDrag: 0.02, waterDensity: 1000, bodyDensity: 985 };
  function makeBody(x, z, wd) { return { x, y: wd.height(x, z), z, vx: 0, vy: 0, vz: 0, grounded: true, swim: false, ry: 0, coyote: 0, buffer: 0, stamina: PHYS.stamina, run: false, speed: 0, prep: 0, prepT: 0, landT: 9, landDur: 0.1, impact: 0, stumble: 0, yawRate: 0, ax: 0, az: 0, slope: 0, airSp: 0, jumpKind: 0, bump: 0 }; }
  /* in: {mx,mz (world move vector, len<=1), jump (edge), sprint (held), walk (held), face (optional camera yaw for backpedal)} */
  function stepBody(b, inp, dt, wd, cols) {
    const P = PHYS, h0 = wd.height(b.x, b.z), inWater = h0 < WORLD.water - 0.35, depth = WORLD.water - h0; b.swim = depth > P.swimDepth && b.y < WORLD.water + 0.1;
    const len = Math.min(1, Math.hypot(inp.mx || 0, inp.mz || 0)), dirx = len ? inp.mx / Math.hypot(inp.mx, inp.mz) : 0, dirz = len ? inp.mz / Math.hypot(inp.mx, inp.mz) : 0;
    if (b.grounded) b.run = !!(inp.sprint && b.stamina > 1 && len > 0.1 && !b.swim && b.prep <= 0);
    b.stamina = clamp(b.stamina + (b.run ? -P.drain : P.regen) * dt, 0, P.stamina);
    const landing = b.grounded && b.landT < b.landDur, prepping = b.prep > 0;
    let top = b.swim ? (inp.sprint ? P.swimSprint : P.swim) : b.run ? P.run : (inp.walk || len < 0.4 ? P.walk : P.jog); top *= len;
    /* slopes slow you down uphill, heavy landings and the jump crouch slow you further */
    const ahx = b.x + dirx * 0.6, ahz = b.z + dirz * 0.6; b.slope = len ? (wd.height(ahx, ahz) - h0) / 0.6 : 0;
    if (b.slope > 0) top *= 1 - clamp(b.slope, 0, 0.7) * P.slopeSlow; else if (b.slope < -0.25) top *= 1 - clamp(-b.slope - 0.25, 0, 0.5) * 0.3;
    if (!b.swim && inWater) top *= 1 - 0.45 * clamp((depth - 0.2) / 0.9, 0, 1);
    if (landing) top *= 0.55; if (prepping) top *= 0.6; if (b.stumble > 0) top *= 0.5;
    const tx = dirx * top, tz = dirz * top, sp0 = Math.hypot(b.vx, b.vz), tsp = Math.hypot(tx, tz), ovx = b.vx, ovz = b.vz;
    const airborne = !b.grounded && !b.swim;
    let acc = airborne ? P.accelAir : (tsp < sp0 - 0.05 ? (b.run || sp0 > P.jog + 0.5 ? P.brakeSprint : P.brake) : (b.run ? P.accelSprint : P.accelGround));
    if (landing) acc *= 0.7;
    const dx = tx - b.vx, dz = tz - b.vz, dl = Math.hypot(dx, dz), step = acc * dt;
    if (dl <= step) { b.vx = tx; b.vz = tz; } else { b.vx += (dx / dl) * step; b.vz += (dz / dl) * step; }
    if (airborne) { const s = Math.hypot(b.vx, b.vz), cap = Math.max(b.airSp, P.walk); if (s > cap) { b.vx *= cap / s; b.vz *= cap / s; } }
    /* jump: crouch, then an impulse from real physics; no re-jump until the landing is absorbed */
    b.coyote = b.grounded ? P.coyote : b.coyote - dt; b.buffer = inp.jump ? P.buffer : b.buffer - dt;
    if (b.buffer > 0 && b.prep <= 0 && ((b.grounded && !landing) || b.swim)) { if (b.swim) { b.buffer = 0; } else { b.prep = b.prepT = (sp0 > P.jog + 0.5 ? P.prepRun * 0.6 : sp0 > 1 ? P.prepRun : P.prepStand); b.buffer = 0; } }
    if (b.prep > 0) { b.prep -= dt; if (b.prep <= 0 && b.grounded) { const rs = Math.hypot(b.vx, b.vz); b.vy = P.jump * (rs > 1.5 ? P.jumpRunBoost : 1); b.grounded = false; b.coyote = 0; b.jumped = true; b.airSp = Math.max(rs, 0); b.jumpKind = rs > P.jog + 0.8 ? 3 : rs > 1.2 ? 2 : 1; b.prep = 0; } }
    b.vy -= P.gravity * dt * (b.swim ? 1 - P.waterDensity / P.bodyDensity : 1); if (b.swim) b.vy *= 1 - 3 * dt; else b.vy -= Math.sign(b.vy) * P.airDrag * b.vy * b.vy * dt;
    let nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
    nx = clamp(nx, -LIM, LIM); nz = clamp(nz, -LIM, LIM);
    const ix = nx - b.x, iz = nz - b.z;
    /* slope block */
    const hn = wd.height(nx, nz), rise = (hn - wd.height(b.x, b.z)) / Math.max(0.001, Math.hypot(nx - b.x, nz - b.z));
    if (b.grounded && b.onFloor !== true && rise > P.maxSlope * 1.9) { nx = b.x; nz = b.z; b.vx *= 0.3; b.vz *= 0.3; }
    /* circle colliders */
    let fy = -99;
    if (cols) for (const c of cols) {
      if (c.hx === undefined) { const ddx = nx - c.x; if (ddx > 4 || ddx < -4) continue; const ddz = nz - c.z, d = Math.hypot(ddx, ddz), m = c.r + P.radius; if (d < m && d > 1e-4) { nx = c.x + (ddx / d) * m; nz = c.z + (ddz / d) * m; } continue; }
      const rx = nx - c.x, rz = nz - c.z; if (Math.abs(rx) + Math.abs(rz) > c.R + 2) continue;
      const u = rx * c.cs + rz * c.sn, v = -rx * c.sn + rz * c.cs;
      if (c.y !== undefined) { if (Math.abs(u) < c.hx && Math.abs(v) < c.hz && b.y >= c.y - 1.0) fy = Math.max(fy, c.y); continue; }
      if (b.y >= c.top) continue;
      const qx = clamp(u, -c.hx, c.hx), qz = clamp(v, -c.hz, c.hz), ox = u - qx, oz = v - qz, od = Math.hypot(ox, oz);
      let pu, pv;
      if (od > 1e-5) { if (od >= P.radius) continue; pu = qx + (ox / od) * P.radius; pv = qz + (oz / od) * P.radius; }
      else { const ex = c.hx + P.radius, ez = c.hz + P.radius; pu = u; pv = v; if (ex - Math.abs(u) < ez - Math.abs(v)) pu = Math.sign(u || 1) * ex; else pv = Math.sign(v || 1) * ez; }
      nx = c.x + pu * c.cs - pv * c.sn; nz = c.z + pu * c.sn + pv * c.cs;
    }
    /* hitting something: keep only the velocity that actually got through (no bounce, no pushing into walls) */
    const rdx = nx - b.x, rdz = nz - b.z, want = Math.hypot(ix, iz), got = Math.hypot(rdx, rdz);
    b.bump = 0;
    if (want > 1e-4 && got < want * 0.8 && Math.hypot(b.vx, b.vz) > 0.5) { const k = got / want; b.vx = b.vx * 0.35 + (rdx / dt) * 0.65; b.vz = b.vz * 0.35 + (rdz / dt) * 0.65; b.bump = clamp(1 - k, 0, 1); if (b.bump > 0.5 && sp0 > P.jog + 1) b.stumble = Math.max(b.stumble, 0.5); }
    b.x = nx; b.z = nz; b.y += b.vy * dt;
    const gy = fy > -99 ? fy : Math.max(wd.height(b.x, b.z), b.swim || inWater ? WORLD.water - 0.6 : -99);
    b.landed = false; b.onFloor = fy > -99; b.landT += dt; b.stumble = Math.max(0, b.stumble - dt);
    if (b.y <= gy) {
      if (!b.grounded) { const imp = Math.max(0, -b.vy); b.impact = imp; if (imp > P.landMin) { b.landed = imp; b.landT = 0; b.landDur = clamp(0.16 + imp * 0.045, 0.16, 0.6); const hs = Math.hypot(b.vx, b.vz); if (imp > P.landStun) { b.vx *= 0.5; b.vz *= 0.5; b.stumble = clamp((imp - P.landStun) * 0.35 + 0.35, 0.3, 1.1); b.landDur += 0.25; } else if (hs > P.jog) { b.vx *= 0.92; b.vz *= 0.92; } } }
      b.y = gy; b.vy = 0; b.grounded = true;
    } else if (b.y > gy + 0.06) b.grounded = false;
    if (b.swim) { b.y += (WORLD.water - P.swimFloat + Math.sin(performance.now() * 0.003) * 0.03 - b.y) * Math.min(1, 6 * dt); b.vy = 0; b.grounded = false; }
    const sp = Math.hypot(b.vx, b.vz); b.speed = sp / P.jog; b.ax = (b.vx - ovx) / dt; b.az = (b.vz - ovz) / dt;
    /* facing: turn at a limited rate (slower when fast); backpedal keeps facing the camera */
    if (b.grounded || b.swim) {
      let ty = b.ry, go = sp > 0.35;
      if (go) ty = Math.atan2(b.vx, b.vz);
      if (go && inp.face !== undefined && len > 0.1 && sp < P.jog + 0.3 && !b.run) { const f = Math.sin(inp.face) * dirx + Math.cos(inp.face) * dirz; if (f < -0.55) ty = inp.face; }
      let d = ty - b.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
      const rate = lerp(P.turnWalk, P.turnSprint, clamp(sp / P.run, 0, 1)), mxs = rate * dt, st = clamp(d, -mxs, mxs);
      b.ry += go ? st : 0; b.yawRate = go ? st / dt : b.yawRate * 0.8;
    } else b.yawRate *= 0.9;
    return b;
  }

  window.QKit = { T, PAL, PHYS, WORLD, toon, mesh, grp, at, outline: hullMat, rngOf, hashStr, makeNoise, AV_DEFAULT, AV_COUNTS, AV_NAMES, cleanAvatar, makeAvatar, nameSprite,
    makeCoin, makeCrate, makeParachute, makeBeacon, makeMonument, makeLighthouse, makeWindmill, makeCabin, makeCampfire, makeRuins, makeBridge,
    loadAssets, makeWorldData, makeStream, makeSky, makeClouds, scatter, makeFx, makeBody, stepBody, smooth, clamp, lerp };

  /* ---------- Blender-modelled props (glTF), with code-driven animation ---------- */
  const props = {}, propMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  const KK = window.QKit, old = {};
  ['makeLighthouse', 'makeWindmill', 'makeCabin', 'makeCampfire', 'makeMonument', 'makeRuins', 'makeBridge', 'makeCrate', 'makeCoin', 'makeParachute'].forEach((n) => (old[n] = KK[n]));
  const wrap = (n) => (props[n] ? props[n].clone(true) : null);
  KK.loadProps = () => Promise.all(['lighthouse', 'windmill', 'cabin', 'campfire', 'monument', 'ruins', 'bridge', 'crate', 'coin', 'parachute', 'barn', 'chapel', 'tavern', 'watchtower', 'market', 'pier', 'circle'].map((n) => new Promise((res) => new T.GLTFLoader().load('/models/' + n + '.glb', (g) => {
    g.scene.traverse((o) => { if (o.isMesh) { const ca = o.geometry.attributes.color; if (ca && !o.geometry.userData.lin) { for (let i = 0; i < ca.count; i++) ca.setXYZ(i, Math.pow(ca.getX(i), 2.2), Math.pow(ca.getY(i), 2.2), Math.pow(ca.getZ(i), 2.2)); o.geometry.userData.lin = 1; ca.needsUpdate = true; } o.material = propMat; o.castShadow = o.receiveShadow = true; } }); props[n] = g.scene; res();
  }, undefined, () => res()))));
  KK.man = {};
  KK.loadManifests = () => Promise.all(['cabin', 'barn', 'chapel', 'tavern', 'watchtower', 'market', 'pier', 'circle', 'lighthouse', 'windmill'].map((n) => fetch('/models/' + n + '.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => { KK.man[n] = j; }).catch(() => {})));
  KK.makeStruct = (n) => wrap(n);
  KK.structCols = (n, x, y, z, ry) => {
    const m = KK.man[n]; if (!m) return []; const co = Math.cos(ry), si = Math.sin(ry), out = [], H = { lighthouse: 16, windmill: 9, cabin: 3.2, barn: 5, chapel: 5.4, tavern: 4, watchtower: 12, market: 2.6, pier: 0, circle: 2.6 }[n] || 3;
    const tp = (lx, lz) => [x + lx * co + lz * si, z - lx * si + lz * co];
    for (const w of m.walls) { const [cx, cz] = tp(w[0], w[1]), ph = w[4] - ry; out.push({ x: cx, z: cz, hx: w[2], hz: w[3], cs: Math.cos(ph), sn: Math.sin(ph), R: Math.hypot(w[2], w[3]), top: y + H }); }
    for (const f of m.floors) { const [cx, cz] = tp(f[0], f[1]), ph = f[4] - ry; out.push({ x: cx, z: cz, hx: f[2], hz: f[3], cs: Math.cos(ph), sn: Math.sin(ph), R: Math.hypot(f[2], f[3]), y: y + f[5] }); }
    for (const c of m.circles) { const [cx, cz] = tp(c[0], c[1]); out.push({ x: cx, z: cz, r: c[2] }); }
    return out;
  };
  KK.structStash = (n, x, y, z, ry) => { const m = KK.man[n]; if (!m || !m.stash) return []; const co = Math.cos(ry), si = Math.sin(ry); return m.stash.map((s) => ({ x: x + s[0] * co + s[1] * si, z: z - s[0] * si + s[1] * co, y: y + s[2] })); };
  const gen = { makeRuins: 'ruins', makeBridge: 'bridge', makeCabin: 'cabin', makeCrate: 'crate', makeCoin: 'coin' };
  Object.entries(gen).forEach(([fn, n]) => { KK[fn] = (...a) => wrap(n) || old[fn](...a); });
  KK.makeLighthouse = () => {
    const g = wrap('lighthouse'); if (!g) return old.makeLighthouse();
    const beam = new T.Mesh(new T.ConeGeometry(2.4, 26, 16, 1, true), new T.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.16, depthWrite: false, side: T.DoubleSide, fog: false }));
    beam.geometry.translate(0, -13, 0); beam.rotation.z = Math.PI / 2; const pivot = new T.Group(); pivot.position.y = 16.6; pivot.add(beam); g.add(pivot);
    const wrapG = new T.Group(); wrapG.add(g); wrapG.userData.tick = (t) => { pivot.rotation.y = t * 0.8; }; return wrapG;
  };
  KK.makeWindmill = () => {
    const g = wrap('windmill'); if (!g) return old.makeWindmill();
    const sails = g.getObjectByName('sails'); const w = new T.Group(); w.add(g); w.userData.tick = (t) => { if (sails) sails.rotation.z = t * 0.6; }; return w;
  };
  KK.makeMonument = () => {
    const g = wrap('monument'); if (!g) return old.makeMonument();
    const flag = g.getObjectByName('flag'); const w = new T.Group(); w.add(g); w.userData.tick = (t) => { if (flag) flag.rotation.y = Math.sin(t * 2.6) * 0.22 + Math.sin(t * 5.1) * 0.06; }; return w;
  };
  KK.makeParachute = () => {
    const g = wrap('parachute'); if (!g) return old.makeParachute();
    const w = new T.Group(); w.add(g); return w;
  };
  const flameMat = (seed) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, s: { value: seed } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform float t; uniform float s;'
      + 'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }'
      + 'float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }'
      + 'void main(){ vec2 uv = vUv; float x = uv.x - 0.5;'
      + ' float nn = n(vec2(uv.x * 3.0 + s, uv.y * 2.4 - t * 2.3)) * 0.6 + n(vec2(uv.x * 7.0 + s, uv.y * 5.0 - t * 3.6)) * 0.4;'
      + ' float d = abs(x) / (0.46 * (1.0 - uv.y * 0.85) + 0.03);'
      + ' float f = 1.0 - d - uv.y * 0.55 + (nn - 0.5) * 1.1;'
      + ' float a = smoothstep(0.0, 0.4, f) * (1.0 - smoothstep(0.55, 1.0, uv.y));'
      + ' vec3 c = mix(vec3(0.9, 0.18, 0.02), vec3(1.0, 0.62, 0.12), smoothstep(0.15, 0.7, f));'
      + ' c = mix(c, vec3(1.0, 0.95, 0.7), smoothstep(0.65, 1.0, f));'
      + ' gl_FragColor = vec4(c * 1.5, a); }',
  });
  KK.makeCampfire = () => {
    const g = wrap('campfire'); if (!g) return old.makeCampfire();
    const flames = new T.Group(); const mats = [];
    for (let i = 0; i < 3; i++) { const m = flameMat(i * 4.7); mats.push(m); const p = new T.Mesh(new T.PlaneGeometry(2.2, 3.5), m); p.position.y = 1.75; p.rotation.y = (i * Math.PI) / 3; p.renderOrder = 3; flames.add(p); }
    const EM = 36, ep = new Float32Array(EM * 3), es = [];
    for (let i = 0; i < EM; i++) es.push({ a: Math.random() * 6.28, r: Math.random() * 0.8, u: Math.random(), sp: 0.5 + Math.random() * 0.9 });
    const eg = new T.BufferGeometry(); eg.setAttribute('position', new T.BufferAttribute(ep, 3));
    const embers = new T.Points(eg, new T.PointsMaterial({ color: 0xffa040, size: 0.09, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending }));
    const glow = new T.Mesh(new T.CircleGeometry(1.5, 24), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.35, depthWrite: false, blending: T.AdditiveBlending })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.2;
    const light = new T.PointLight(0xffa24a, 0, 26, 1.6); light.position.y = 1.5; const w = new T.Group(); w.add(g, flames, embers, glow, light);
    w.userData.tick = (t, night = 0) => {
      mats.forEach((m) => (m.uniforms.t.value = t)); const k = 1 + Math.sin(t * 13) * 0.07 + Math.sin(t * 7.3) * 0.05; flames.scale.set(1, k, 1);
      for (let i = 0; i < EM; i++) { const e = es[i]; e.u = (e.u + e.sp * 0.012) % 1; ep[i * 3] = Math.cos(e.a + t * 0.4) * e.r * (1 + e.u); ep[i * 3 + 1] = 0.5 + e.u * 3.4; ep[i * 3 + 2] = Math.sin(e.a + t * 0.4) * e.r * (1 + e.u); }
      eg.attributes.position.needsUpdate = true; glow.material.opacity = 0.3 * k; light.intensity = (8 + night * 40) * k;
    }; return w;
  };
})();
