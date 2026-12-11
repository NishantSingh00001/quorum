/* Break room: a shared third-person walk through the open world. Loads three.js and the world kit the first time the tab opens. */
window.initGame = ({ sb, room, user, prof }) => {
  const $ = (id) => document.getElementById(id);
  const view = $('breakView'), cv = $('arena'), board = $('scores'), pick = $('gpick');
  const LIB = ['/vendor/three.min.js', '/vendor/GLTFLoader.js', '/vendor/SkeletonUtils.js', '/kit.js', '/world.js', '/human.js'];
  const SKIN = [0xf1c9a5, 0xe0ac82, 0xc68c5e, 0xa56a43, 0x7a4a2c, 0x56331f, 0xf6d9c4, 0x8d5a3a];
  const CLO = [0xe2493b, 0x2fb5a6, 0xd4ff3a, 0x3b6be2, 0xf2a93b, 0x9b59d0, 0x1e2230, 0xf2f2ee, 0x6b7a3a, 0xd96aa7];
  const HAIRC = [0x14100d, 0x3a2415, 0x7a4a24, 0xc9a05a, 0xe8d8a8, 0x9b2d20, 0x6b6f78, 0x2c4fd0];
  const SHOE = [0x1c1c20, 0xf2f2ee, 0x7a4a24, 0xe2493b];
  const ATTR = [
    ['sk', 'Skin', SKIN.length], ['hs', 'Hair', 7, ['None', 'Buzz', 'Short', 'Long', 'Bun', 'Mohawk', 'Afro']], ['hc', 'Hair colour', HAIRC.length],
    ['tp', 'Top', CLO.length], ['bt', 'Bottoms', CLO.length], ['sh', 'Shoes', SHOE.length],
    ['ht', 'Hat', 4, ['None', 'Cap', 'Beanie', 'Wide brim']], ['gl', 'Glasses', 3, ['None', 'Round', 'Shades']],
    ['bp', 'Backpack', 4, ['None', 'Small', 'Large', 'Satchel']], ['bc', 'Bag colour', CLO.length],
    ['fs', 'Face shape', 4, ['Oval', 'Round', 'Long', 'Square']], ['fz', 'Face size', 3, ['Small', 'Average', 'Large']], ['ey', 'Eye size', 4, ['Small', 'Medium', 'Large', 'Wide']], ['ec', 'Eye colour', 5, ['Brown', 'Blue', 'Green', 'Grey', 'Hazel']], ['br', 'Eyebrows', 4, ['Thin', 'Thick', 'Arched', 'None']], ['ns', 'Nose', 4, ['Small', 'Medium', 'Wide', 'Pointed']], ['lp', 'Lips', 4, ['Thin', 'Medium', 'Full', 'Wide']], ['er', 'Ears', 3, ['Small', 'Medium', 'Large']], ['fh', 'Facial hair', 5, ['None', 'Stubble', 'Moustache', 'Goatee', 'Full beard']],
    ['hh', 'Height', 5, ['Shortest', 'Short', 'Average', 'Tall', 'Tallest']], ['ww', 'Build', 4, ['Slim', 'Lean', 'Average', 'Broad']],
  ];
  const PRESETS = { Nova: { sk: 1, hs: 3, hc: 1, tp: 0, bt: 6, sh: 0, ht: 0, gl: 0, bp: 1, bc: 3, hh: 1, ww: 0, fs: 0, fz: 0, ey: 2, ec: 1, br: 2, ns: 0, lp: 2, er: 0, fh: 0 }, Kai: { sk: 4, hs: 2, hc: 0, tp: 1, bt: 8, sh: 1, ht: 0, gl: 0, bp: 2, bc: 4, hh: 3, ww: 3, fs: 3, fz: 2, ey: 1, ec: 0, br: 1, ns: 2, lp: 1, er: 1, fh: 4 } };
  const keys = new Set(), others = new Map(), gone = new Map();
  let ready = null, on = false, G = null, last = 0, lastSend = 0, lastCols = 0, cols = [], score = 0;
  const me = { ...PRESETS.Nova }; try { Object.assign(me, JSON.parse(localStorage.getItem('qr-avatar2') || '{}')); } catch (e) { /* ignore */ }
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

  /* avatars: one rigged body, recoloured by region and fitted with swappable parts */
  const REGION = {
    vertexShader: ['varying vec3 vBind;', '#include <skinning_vertex>', 'vBind = position;'],
  };
  function tintMat(src, ap, box) {
    const { T } = G, m = src.clone(), u = { uSkin: { value: new T.Color(SKIN[ap.sk]) }, uTop: { value: new T.Color(CLO[ap.tp]) }, uBot: { value: new T.Color(CLO[ap.bt]) }, uShoe: { value: new T.Color(SHOE[ap.sh]) }, uMin: { value: box.min.y }, uH: { value: box.max.y - box.min.y } };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vBind;\n' + sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvBind = position;');
      sh.fragmentShader = 'varying vec3 vBind;\nuniform vec3 uSkin,uTop,uBot,uShoe;uniform float uMin,uH;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float ny=(vBind.y-uMin)/uH, nx=abs(vBind.x)/uH;
        vec3 reg=mix(uBot,uTop,smoothstep(0.50,0.53,ny));
        reg=mix(reg,uTop,smoothstep(0.17,0.2,nx)*step(0.62,ny));
        reg=mix(reg,uSkin,smoothstep(0.855,0.875,ny));
        reg=mix(reg,uSkin,smoothstep(0.31,0.34,nx)*step(0.6,ny));
        reg=mix(reg,uShoe,1.0-smoothstep(0.035,0.06,ny));
        float l=dot(diffuseColor.rgb,vec3(0.299,0.587,0.114));
        diffuseColor.rgb=clamp(reg*(0.5+1.0*l),0.0,1.0);`);
    };
    m.customProgramCacheKey = () => 'qavatar'; m.map = src.map; return m;
  }
  function makeAvatar(ap) {
    const { T } = G, h = T.Human.make(), mk = (c, r = 0.75) => new T.MeshStandardMaterial({ color: c, roughness: r });
    let box = null; h.root.traverse((o) => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; box = box ? box.union(b) : b.clone(); } });
    if (!box) box = new T.Box3().setFromObject(h.root);
    h.root.traverse((o) => { if (o.isMesh) { o.material = tintMat(o.material, ap, box); o.frustumCulled = false; } });
    h.root.updateMatrixWorld(true); const bb = new T.Box3(), tv = new T.Vector3();
    h.root.traverse((o) => { if (o.isSkinnedMesh) { o.skeleton.update(); const ps = o.geometry.attributes.position, st = Math.max(1, ps.count / 4000 | 0); for (let i = 0; i < ps.count; i += st) { o.boneTransform ? o.boneTransform(i, tv) : tv.fromBufferAttribute(ps, i); tv.applyMatrix4(o.matrixWorld); bb.expandByPoint(tv); } } });
    const s = 1.75 / Math.max(0.01, bb.max.y - bb.min.y);
    h.root.position.y = -bb.min.y; const av = new T.Group(); av.add(h.root); av.scale.setScalar(s);
    const acc = new T.Group(), NECK = 1.52, headG = new T.Group(), hair = mk(HAIRC[ap.hc], 0.9), add = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; acc.add(o); return o; }, addH = (geo, mat, x, y, z) => { const o = new T.Mesh(geo, mat); o.position.set(x, y - NECK, z); o.castShadow = true; headG.add(o); return o; };
    headG.position.y = NECK; acc.add(headG);
    const HY = 1.66, cap = (r) => new T.SphereGeometry(r, 18, 12, 0, 6.2832, 0, 1.75);
    if (ap.hs === 1) addH(cap(0.118), hair, 0, HY, 0);
    if (ap.hs === 2) { addH(cap(0.122), hair, 0, HY, -0.005); addH(new T.BoxGeometry(0.2, 0.045, 0.05), hair, 0, HY + 0.075, 0.095); }
    if (ap.hs === 3) { addH(cap(0.125), hair, 0, HY, -0.005); addH(new T.BoxGeometry(0.27, 0.42, 0.07), hair, 0, HY - 0.2, -0.1); }
    if (ap.hs === 4) { addH(cap(0.122), hair, 0, HY, -0.005); addH(new T.SphereGeometry(0.07, 12, 10), hair, 0, HY + 0.15, -0.03); }
    if (ap.hs === 5) addH(new T.BoxGeometry(0.05, 0.1, 0.24), hair, 0, HY + 0.11, -0.01);
    if (ap.hs === 6) addH(new T.SphereGeometry(0.19, 16, 12), hair, 0, HY + 0.03, -0.02);
    const hatc = mk(CLO[(ap.tp + 3) % CLO.length], 0.8);
    if (ap.ht === 1) { addH(new T.CylinderGeometry(0.125, 0.13, 0.09, 18), hatc, 0, HY + 0.08, 0); addH(new T.BoxGeometry(0.2, 0.015, 0.14), hatc, 0, HY + 0.045, 0.14); }
    if (ap.ht === 2) addH(new T.SphereGeometry(0.135, 16, 10, 0, 6.2832, 0, 1.6), hatc, 0, HY + 0.03, 0);
    if (ap.ht === 3) { addH(new T.CylinderGeometry(0.11, 0.12, 0.1, 18), hatc, 0, HY + 0.09, 0); addH(new T.CylinderGeometry(0.26, 0.26, 0.012, 24), hatc, 0, HY + 0.045, 0); }
    if (ap.gl) { const gm = mk(ap.gl === 2 ? 0x111111 : 0x2a2a30, 0.3); for (const sx of [-0.045, 0.045]) addH(new T.TorusGeometry(0.036, 0.007, 6, 14), gm, sx, HY - 0.01, 0.112); addH(new T.BoxGeometry(0.03, 0.006, 0.006), gm, 0, HY - 0.01, 0.112); if (ap.gl === 2) for (const sx of [-0.045, 0.045]) addH(new T.CircleGeometry(0.034, 14), gm, sx, HY - 0.01, 0.113); }
    /* face parts: sized and shaped from the catalogue */
    const skin = mk(SKIN[ap.sk], 0.6), dark = mk(0x16110e, 0.5), eyeR = [0.012, 0.016, 0.02, 0.018][ap.ey], eyeX = ap.ey === 3 ? 0.05 : 0.04;
    for (const sx of [-eyeX, eyeX]) { addH(new T.SphereGeometry(eyeR * 1.5, 12, 8), mk(0xf4f1ea, 0.4), sx, HY - 0.012, 0.1).scale.set(1, ap.ey === 3 ? 0.7 : 0.8, 0.45); addH(new T.CircleGeometry(eyeR * 0.78, 12), mk([0x4a2c17, 0x2f6fb5, 0x3f8a4c, 0x7c8590, 0x8a6a2a][ap.ec], 0.3), sx, HY - 0.012, 0.1 + eyeR * 0.7); addH(new T.CircleGeometry(eyeR * 0.4, 10), dark, sx, HY - 0.012, 0.1 + eyeR * 0.72 + 0.001); }
    if (ap.br !== 3) { const bm = mk(HAIRC[ap.hc], 0.9), th = [0.006, 0.014, 0.009][ap.br] || 0.009; for (const sx of [-1, 1]) { const b = addH(new T.BoxGeometry(0.05, th, 0.012), bm, sx * eyeX, HY + 0.026 + (ap.br === 2 ? 0.006 : 0), 0.103); b.rotation.z = sx * (ap.br === 2 ? -0.28 : -0.08); } }
    const nw = [0.016, 0.022, 0.032, 0.018][ap.ns], nl = [0.03, 0.036, 0.034, 0.048][ap.ns]; addH(new T.ConeGeometry(nw, nl, 8), skin, 0, HY - 0.04, 0.108).rotation.x = 1.35;
    const lw = [0.04, 0.046, 0.046, 0.058][ap.lp], lh = [0.006, 0.01, 0.017, 0.012][ap.lp], lc = new T.Color(SKIN[ap.sk]).lerp(new T.Color(0xb8404a), 0.55); addH(new T.BoxGeometry(lw, lh, 0.012), new T.MeshStandardMaterial({ color: lc, roughness: 0.4 }), 0, HY - 0.082, 0.1);
    const es = [0.026, 0.034, 0.045][ap.er]; for (const sx of [-1, 1]) addH(new T.SphereGeometry(es, 10, 8), skin, sx * 0.1, HY - 0.012, -0.005).scale.set(0.45, 1, 0.7);
    if (ap.fh) { const fm = mk(HAIRC[ap.hc], 0.95); if (ap.fh === 1) { const st = addH(new T.SphereGeometry(0.105, 16, 10, 0, 6.2832, 1.9, 0.85), mk(new T.Color(SKIN[ap.sk]).multiplyScalar(0.45).getHex(), 1), 0, HY - 0.015, 0.01); }
      if (ap.fh === 2 || ap.fh === 4) addH(new T.BoxGeometry(0.075, 0.014, 0.018), fm, 0, HY - 0.062, 0.108);
      if (ap.fh === 3) addH(new T.BoxGeometry(0.03, 0.04, 0.02), fm, 0, HY - 0.11, 0.095);
      if (ap.fh === 4) { addH(new T.SphereGeometry(0.108, 16, 10, 0, 6.2832, 1.95, 0.9), fm, 0, HY - 0.02, 0.008); addH(new T.BoxGeometry(0.17, 0.07, 0.05), fm, 0, HY - 0.1, 0.07); } }
    const fw = [1, 1.1, 0.92, 1.06][ap.fs] * [0.94, 1, 1.07][ap.fz], fh2 = [1, 0.97, 1.12, 0.98][ap.fs] * [0.94, 1, 1.07][ap.fz];
    headG.scale.set(fw, fh2, fw); const hb = h.bones.Head; if (hb) hb.scale.set(hb.scale.x * fw, hb.scale.y * fh2, hb.scale.z * fw);
    const bag = mk(CLO[ap.bc], 0.7), strap = mk(0x23242c, 0.8);
    if (ap.bp === 1) { add(new T.BoxGeometry(0.3, 0.36, 0.14), bag, 0, 1.3, -0.17); add(new T.BoxGeometry(0.31, 0.12, 0.15), strap, 0, 1.43, -0.17); }
    if (ap.bp === 2) { add(new T.BoxGeometry(0.38, 0.55, 0.2), bag, 0, 1.28, -0.19); add(new T.BoxGeometry(0.39, 0.16, 0.21), strap, 0, 1.46, -0.19); add(new T.BoxGeometry(0.3, 0.16, 0.08), strap, 0, 1.15, -0.31); }
    if (ap.bp === 3) { add(new T.BoxGeometry(0.28, 0.2, 0.1), bag, -0.22, 0.95, 0.0); add(new T.BoxGeometry(0.05, 0.62, 0.02), strap, 0, 1.28, 0.115).rotation.z = 0.78; }
    if (ap.bp === 1 || ap.bp === 2) for (const sx of [-0.1, 0.1]) add(new T.BoxGeometry(0.045, 0.4, 0.03), strap, sx, 1.33, 0.12);
    const outer = new T.Group(); outer.add(av, acc); const hh = [0.92, 0.96, 1, 1.04, 1.08][ap.hh], ww = [0.88, 0.95, 1, 1.12][ap.ww]; outer.scale.set(ww * hh, hh, ww * hh);
    return { g: outer, h, tag: null, sig: '' };
  }
  const sigOf = (ap) => ATTR.map(([k]) => ap[k]).join(',');
  function addAvatar(p) {
    const a = makeAvatar(p.ap); a.sig = sigOf(p.ap); a.tag = G.K.nameSprite(p.name || 'Guest', p.color); a.tag.position.y = 2.15; a.g.add(a.tag); G.scene.add(a.g); p.a = a;
  }
  function setMine() {
    if (G.mine) G.scene.remove(G.mine.g);
    G.mine = makeAvatar(me); G.scene.add(G.mine.g); localStorage.setItem('qr-avatar2', JSON.stringify(me));
    if (ch.state === 'joined') ch.track({ name, color, ap: me });
  }

  /* network */
  const ch = sb.channel('game:' + room.id, { config: { private: true, presence: { key: user.id + ':' + tid }, broadcast: { self: false } } });
  const fin = (v) => typeof v === 'number' && Number.isFinite(v);
  ch.on('broadcast', { event: 'pos' }, ({ payload: p }) => {
    if (!p || !fin(p.x) || !fin(p.y) || !fin(p.z) || !fin(p.r) || typeof p.k !== 'string' || p.k.length > 60) return;
    const o = others.get(p.k) || { name: 'Guest', color: '#59c3ff', ap: clean(PRESETS.Nova), sp: 0 };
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
  addEventListener('keydown', (e) => { if (!on) return; const k = e.key.toLowerCase(); if (e.target.closest && e.target.closest('input,textarea')) return; if (k === ' ') { jumpEdge = true; e.preventDefault(); } if ('wasd'.includes(k) && k.length === 1 || k.startsWith('arrow') || k === 'shift') { keys.add(k); e.preventDefault(); } });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  cv.addEventListener('pointerdown', (e) => {
    cv.setPointerCapture(e.pointerId);
    if (e.pointerType === 'touch' && e.clientX - cv.getBoundingClientRect().left < cv.clientWidth * 0.45 && joy.id === null) { joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.z = 0; }
    else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
  });
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) { const dx = (e.clientX - joy.ox) / 50, dy = (e.clientY - joy.oy) / 50, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l) / l; joy.x = dx * k; joy.z = dy * k; }
    else if (e.pointerId === look.id && G) { G.cam0.yaw -= (e.clientX - look.x) * 0.006; G.cam0.pitch = Math.max(-0.1, Math.min(1.25, G.cam0.pitch + (e.clientY - look.y) * 0.005)); look.x = e.clientX; look.y = e.clientY; }
  });
  const up = (e) => { if (e.pointerId === joy.id) { joy.id = null; joy.x = joy.z = 0; } if (e.pointerId === look.id) look.id = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { if (G) { G.cam0.dist = Math.max(2.5, Math.min(12, G.cam0.dist + e.deltaY * 0.005)); e.preventDefault(); } }, { passive: false });
  $('gjump').addEventListener('pointerdown', (e) => { jumpEdge = true; e.preventDefault(); });

  /* customisation panel: every part cycles, so no two players need to look alike */
  const labelOf = (def, v) => (def[3] ? def[3][v] : def[1] === 'Skin' || /colour|Top|Bottoms|Shoes/.test(def[1]) ? 'Tone ' + (v + 1) : String(v + 1));
  const rowBtn = (txt, cb, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ' + (cls || 'alt'); b.textContent = txt; b.onclick = cb; return b; };
  const refresh = () => { pick.querySelectorAll('button[data-k]').forEach((b) => { const d = ATTR.find((a) => a[0] === b.dataset.k); b.textContent = d[1] + ': ' + labelOf(d, me[d[0]]); }); };
  const apply = () => { if (G && G.ready) setMine(); refresh(); };
  const head = document.createElement('div'); head.className = 'gpresets';
  for (const n of Object.keys(PRESETS)) head.appendChild(rowBtn(n === 'Nova' ? 'Nova (female)' : 'Kai (male)', () => { Object.assign(me, PRESETS[n]); apply(); }));
  head.appendChild(rowBtn('Randomise', () => { for (const [k, , n] of ATTR) me[k] = (Math.random() * n) | 0; apply(); }));
  pick.appendChild(head);
  const grid = document.createElement('div'); grid.className = 'ggrid';
  for (const d of ATTR) { const b = rowBtn('', () => { me[d[0]] = (me[d[0]] + 1) % d[2]; apply(); }); b.dataset.k = d[0]; grid.appendChild(b); }
  pick.appendChild(grid); refresh();
  const tog = $('gtoggle'); tog.addEventListener('click', () => { pick.hidden = !pick.hidden; tog.setAttribute('aria-expanded', String(!pick.hidden)); });

  const key = (x, z) => Math.round(x) + ':' + Math.round(z);
  function frame(t) {
    if (!on) return; requestAnimationFrame(frame);
    if (!G || !G.ready) return;
    const { K, T, r, scene, cam, world, S, body, cam0 } = G, dt = Math.min(0.05, (t - last) / 1000); last = t; if (dt <= 0) return;
    if (!G.mine) setMine();
    const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - joy.z, s = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
    const fx = -Math.sin(cam0.yaw), fz = -Math.cos(cam0.yaw), rx = -fz, rz = fx;
    let mx = fx * f + rx * s * -1, mz = fz * f + rz * s * -1; const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    if (t - lastCols > 250) { lastCols = t; cols = world.colliders.concat(world.landCols()); }
    K.stepBody(body, { mx, mz, jump: jumpEdge, sprint: keys.has('shift') || Math.hypot(joy.x, joy.z) > 0.95 }, dt, world.wd, cols); jumpEdge = false;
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
    m.h.pose(dt, { speed: Math.min(8.2, Math.hypot(body.vx, body.vz) * 3.1), air: body.grounded ? 0 : 1 });
    /* others */
    others.forEach((p) => {
      if (p.x === undefined) return; 
      if (p.a && p.a.sig !== sigOf(p.ap)) { scene.remove(p.a.g); p.a = null; } if (!p.a) addAvatar(p);
      const k = 1 - Math.pow(0.001, dt); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k; let d = p.tr - p.r; d = Math.atan2(Math.sin(d), Math.cos(d)); p.r += d * k;
      p.a.g.position.set(p.x - o.x, p.y, p.z - o.z); p.a.g.rotation.y = p.r; p.a.h.pose(dt, { speed: p.sp * 3.1 > 8.2 ? 8.2 : p.sp * 3.1, air: p.air });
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
