(() => {
  const THREE = window.THREE, canvas = document.getElementById('stage');
  if (!THREE || !canvas) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  let pr = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(pr);
  renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);

  (function env() {
    const sc = new THREE.Scene();
    sc.add(new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12), new THREE.MeshBasicMaterial({ color: 0x0a0e2a, side: THREE.BackSide })));
    const panel = (w, h, p, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); sc.add(m); };
    panel(20, 10, [0, 20, 6], 0xffffff, 5); panel(4, 22, [-22, 2, 6], 0xffffff, 3); panel(4, 22, [22, 2, -6], 0xd4ff3a, 4); panel(16, 3, [0, -6, 22], 0xffffff, 1.5);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(sc, 0.02).texture; pm.dispose();
  })();
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-6, 12, 8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 2, far: 45 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; scene.add(key);

  const M = (c, m, r, x) => new THREE.MeshStandardMaterial(Object.assign({ color: c, metalness: m, roughness: r }, x));
  const black1 = M(0x07080d, 0.2, 0.7), graphite = M(0x14161f, 0.8, 0.36), steel = M(0xc9ccd6, 1, 0.24), lime = M(0xd4ff3a, 0.1, 0.4, { emissive: 0xaadd00, emissiveIntensity: 0.35 }), white = M(0xf4f6ff, 0.2, 0.5);
  const v2 = (a) => a.map((p) => new THREE.Vector2(p[0], p[1]));
  const mesh = (g, m, x, y, z, parent, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = cast; o.receiveShadow = true; (parent || root).add(o); return o; };
  const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.encoding = THREE.sRGBEncoding; return t; };
  const root = new THREE.Group(); scene.add(root);
  const FLOOR = -2.4;

  /* table */
  const topTex = tex(1024, 1024, (g) => {
    g.fillStyle = '#0d1020'; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512);
    for (let r = 120; r <= 480; r += 90) { g.strokeStyle = 'rgba(212,255,58,' + (0.9 - r / 700) + ')'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
    for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2); g.fillStyle = i === 0 ? '#d4ff3a' : '#fff'; g.beginPath(); g.arc(0, -480, i === 0 ? 20 : 12, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -460); g.lineTo(0, -120); g.stroke(); g.restore(); }
    g.fillStyle = '#d4ff3a'; g.beginPath(); g.arc(0, 0, 54, 0, 7); g.fill(); g.fillStyle = '#0d1020'; g.font = '700 46px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Q', 0, 3);
  });
  const tableTop = mesh(new THREE.LatheGeometry(v2([[0, 0.2], [2.95, 0.2], [3.1, 0.14], [3.14, 0.04], [3.1, -0.06], [0.9, -0.1], [0, -0.1]]), 96), graphite, 0, 0, 0); tableTop.material.side = THREE.DoubleSide;
  const inlay = mesh(new THREE.CircleGeometry(2.9, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.25, metalness: 0.4 }), 0, 0.205, 0, root, false);
  mesh(new THREE.TorusGeometry(3.05, 0.045, 12, 128).rotateX(Math.PI / 2), lime, 0, 0.2, 0, root, false);
  mesh(new THREE.LatheGeometry(v2([[0.001, -2.3], [0.62, -2.28], [0.5, -2.1], [0.34, -1.7], [0.3, -1.0], [0.34, -0.45], [0.8, -0.12], [0.001, -0.1]]), 64), steel, 0, 0, 0).material = M(0xc9ccd6, 1, 0.24, { side: THREE.DoubleSide });
  mesh(new THREE.CylinderGeometry(1.5, 1.7, 0.16, 64), steel, 0, FLOOR + 0.1, 0);
  mesh(new THREE.TorusGeometry(1.7, 0.03, 10, 96).rotateX(Math.PI / 2), lime, 0, FLOOR + 0.2, 0, root, false);

  /* chairs: seat height is about 60 percent of the table height, legs stand on the floor */
  const chairs = [], SEAT = 1.5;
  for (let i = 0; i < 8; i++) {
    const t = (i / 8) * Math.PI * 2, g = new THREE.Group(); g.position.set(Math.cos(t) * 4.5, FLOOR, Math.sin(t) * 4.5); g.rotation.y = -t - Math.PI / 2; root.add(g);
    const me = i === 0, seatM = me ? lime : white, backM = me ? lime : graphite;
    mesh(new THREE.CylinderGeometry(0.64, 0.6, 0.14, 48), seatM, 0, SEAT + 0.07, 0, g);
    mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 48).rotateX(Math.PI / 2), seatM, 0, SEAT + 0.1, 0, g);
    mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.06, 48), steel, 0, SEAT - 0.02, 0, g);
    for (let k = 0; k < 4; k++) {
      const ang = Math.PI / 4 + (k * Math.PI) / 2, cx = Math.cos(ang), cz = Math.sin(ang);
      const top = new THREE.Vector3(cx * 0.5, SEAT - 0.02, cz * 0.5), bot = new THREE.Vector3(cx * 0.64, 0.06, cz * 0.64);
      const dir = bot.clone().sub(top), len = dir.length();
      const leg = mesh(new THREE.CylinderGeometry(0.036, 0.046, len, 12), steel, 0, 0, 0, g);
      leg.position.copy(top.clone().add(bot).multiplyScalar(0.5)); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      const foot = mesh(new THREE.CylinderGeometry(0.05, 0.062, 0.07, 14), black1, bot.x, 0.035, bot.z, g, false);
    }
    mesh(new THREE.TorusGeometry(0.56, 0.018, 8, 40).rotateX(Math.PI / 2), steel, 0, 0.55, 0, g, false);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.78, 40, 1, true, Math.PI - 1.05, 2.1), new THREE.MeshStandardMaterial({ color: backM.color, metalness: backM.metalness, roughness: backM.roughness, side: THREE.DoubleSide, emissive: backM.emissive, emissiveIntensity: backM.emissiveIntensity }));
    back.position.set(0, SEAT + 0.55, 0); back.castShadow = true; back.receiveShadow = true; g.add(back);
    chairs.push(g);
  }
  const catcher = new THREE.Mesh(new THREE.CircleGeometry(14, 48).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 }));
  catcher.position.y = FLOOR; catcher.receiveShadow = true; scene.add(catcher);

  /* floating screens */
  const screens = [];
  const SC = [
    { name: 'Canvas', draw: (g, w, h) => { g.fillStyle = '#101322'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2036'; for (let x = 20; x < w; x += 36) for (let y = 70; y < h; y += 36) g.fillRect(x, y, 2, 2);
      const note = (x, y, c, t) => { g.fillStyle = c; g.fillRect(x, y, 150, 110); g.fillStyle = '#0a0c14'; g.font = '600 20px Archivo, sans-serif'; g.fillText(t, x + 12, y + 34); g.fillRect(x + 12, y + 52, 100, 6); g.fillRect(x + 12, y + 68, 70, 6); };
      note(40, 100, '#d4ff3a', 'Ship it'); note(230, 150, '#fff', 'Ideas'); note(380, 90, '#59c3ff', 'Risks');
      g.strokeStyle = '#d4ff3a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(60, 300); g.bezierCurveTo(140, 240, 220, 360, 330, 290); g.stroke();
      g.fillStyle = '#d4ff3a'; g.beginPath(); g.moveTo(430, 250); g.lineTo(450, 258); g.lineTo(438, 270); g.fill(); g.fillRect(450, 262, 56, 20); } },
    { name: 'Code', draw: (g, w, h) => { g.fillStyle = '#0c0f1c'; g.fillRect(0, 0, w, h); g.font = '500 22px "JetBrains Mono", monospace'; const L = [['#59c3ff', 'const'], ['#fff', ' room = '], ['#d4ff3a', 'join'], ['#fff', '(code)']];
      const rows = [[['#8c93b8', '// everyone edits this'], ], [['#59c3ff', 'async function '], ['#d4ff3a', 'sync'], ['#fff', '() {']], [['#fff', '  const '], ['#ffd24a', 'items'], ['#fff', ' = await load()']], [['#fff', '  for (const i of items)']], [['#fff', '    draw(i)']], [['#fff', '}']]];
      rows.forEach((r, i) => { let x = 60; g.fillStyle = '#4a5078'; g.fillText(String(i + 1), 20, 90 + i * 40); r.forEach(([c, t]) => { g.fillStyle = c; g.fillText(t, x, 90 + i * 40); x += g.measureText(t).width; }); });
      g.fillStyle = '#d4ff3a'; g.fillRect(290, 214, 3, 28); g.fillStyle = '#d4ff3a'; g.fillRect(293, 196, 62, 18); g.fillStyle = '#0a0c14'; g.font = '700 13px Archivo, sans-serif'; g.fillText('Mei', 298, 210); } },
    { name: 'Decide', draw: (g, w, h) => { g.fillStyle = '#101322'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '700 28px Archivo, sans-serif'; g.fillText('Which one ships first?', 40, 70);
      [['Canvas', 0.78, '#d4ff3a'], ['Code', 0.52, '#59c3ff'], ['Decide', 0.34, '#fff'], ['Break room', 0.2, '#ffd24a']].forEach(([n, v, c], i) => { const y = 110 + i * 62; g.fillStyle = '#1b2036'; g.fillRect(40, y, 440, 40); g.fillStyle = c; g.fillRect(40, y, 440 * v, 40); g.fillStyle = '#0a0c14'; g.font = '700 20px Archivo, sans-serif'; g.fillText(n, 54, y + 27); }); } },
    { name: 'Break room', draw: (g, w, h) => { g.fillStyle = '#0c0f1c'; g.fillRect(0, 0, w, h); const s = 40, ox = 70, oy = 50;
      for (let x = 0; x < 10; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 2 ? '#141830' : '#10142a'; g.fillRect(ox + x * s, oy + y * s, s, s); }
      [[2, 3], [3, 3], [4, 3], [4, 4], [4, 5]].forEach(([x, y], i) => { g.fillStyle = i === 4 ? '#fff' : '#d4ff3a'; g.fillRect(ox + x * s + 3, oy + y * s + 3, s - 6, s - 6); });
      g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(ox + 7 * s + 20, oy + 2 * s + 20, 12, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 18px "JetBrains Mono", monospace'; g.fillText('SCORE 0420', 70, 30); } }
  ];
  SC.forEach((s, i) => {
    const grp = new THREE.Group(); root.add(grp);
    const t = tex(560, 360, (g, w, h) => { s.draw(g, w, h); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, w, 0); g.fillStyle = '#0a0c14'; g.fillRect(0, 0, w, 0); });
    const bar = tex(560, 56, (g, w, h) => { g.fillStyle = '#0a0c14'; g.fillRect(0, 0, w, h); ['#d4ff3a', '#fff', '#59c3ff'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.arc(28 + k * 24, 28, 7, 0, 7); g.fill(); }); g.fillStyle = '#fff'; g.font = '700 22px Archivo, sans-serif'; g.fillText(s.name, 110, 36); });
    mesh(new THREE.BoxGeometry(3.3, 2.5, 0.1), graphite, 0, 0, -0.06, grp);
    mesh(new THREE.PlaneGeometry(3.1, 0.34), new THREE.MeshBasicMaterial({ map: bar }), 0, 1.0, 0.0, grp, false);
    mesh(new THREE.PlaneGeometry(3.1, 1.99), new THREE.MeshBasicMaterial({ map: t }), 0, -0.17, 0.0, grp, false);
    mesh(new THREE.BoxGeometry(3.3, 0.04, 0.12), lime, 0, -1.27, -0.04, grp, false);
    screens.push({ grp, a: (i / 4) * Math.PI * 2 + 0.4 });
  });

  /* cursors with names, orbiting above the table */
  const peers = ['Ana', 'Dev', 'Mei', 'Sam'].map((n, i) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
    g.fillStyle = i % 2 ? '#fff' : '#d4ff3a'; g.beginPath(); g.moveTo(8, 8); g.lineTo(34, 20); g.lineTo(20, 34); g.closePath(); g.fill();
    g.fillRect(32, 34, 20 + n.length * 20, 38); g.fillStyle = '#0a0c14'; g.font = '700 26px Archivo, sans-serif'; g.fillText(n, 42, 62);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.set(1.5, 0.56, 1); root.add(sp); return { sp, i };
  });

  /* links from chairs to the table center with travelling pulses */
  const pts = []; for (let i = 0; i < 8; i++) { const t = (i / 8) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * 4.5, 0.3, Math.sin(t) * 4.5), new THREE.Vector3(Math.cos(t) * 0.6, 0.3, Math.sin(t) * 0.6)); }
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd4ff3a, transparent: true, opacity: 0.35 })));
  const pulses = chairs.map(() => mesh(new THREE.SphereGeometry(0.09, 12, 8), lime, 0, 0, 0, root, false));

  /* interaction */
  const ptr = { x: 0, y: 0, sx: 0, sy: 0 }; let yawDrag = 0, vel = 0, dragging = false, lx = 0, S = 0;
  addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; if (dragging) { const d = (e.clientX - lx) * 0.006; yawDrag += d; vel = d; lx = e.clientX; } }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; vel = 0; canvas.setPointerCapture(e.pointerId); });
  addEventListener('pointerup', () => { dragging = false; });
  addEventListener('scroll', () => { S = Math.min(1, scrollY / (innerHeight * 0.9)); }, { passive: true });
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
    const wide = w > 900; root.position.x = wide ? 5.2 : 0; root.position.y = wide ? -0.6 : -0.4;
    camera.position.set(0, wide ? 5.4 : 8, wide ? 11.8 + Math.max(0, camera.aspect - 1.9) * 5 : 22); camera.lookAt(wide ? 2.2 : 0, wide ? 1.1 : 1.6, 0); camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  let vis = true; new IntersectionObserver((e) => { vis = e[0].isIntersecting; }).observe(canvas);
  let ema = 16, last = 0, bad = 0;
  const ease = (t) => t * t * (3 - 2 * t);
  function loop(t) {
    requestAnimationFrame(loop); if (!vis) return;
    const dt = last ? t - last : 16; last = t; ema += (dt - ema) * 0.05; bad = ema > 30 && t > 3000 ? bad + 1 : 0;
    if (bad > 45) { bad = 0; if (pr > 1) { pr = Math.max(1, pr - 0.25); renderer.setPixelRatio(pr); resize(); } else { key.castShadow = false; catcher.visible = false; } }
    if (!dragging) { yawDrag += vel; vel *= 0.94; }
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;
    const intro = still ? 1 : Math.min(1, t / 1800), e = ease(intro), sp = ease(S);
    root.rotation.y = (still ? 0.5 : t * 0.00018) + ptr.sx * 0.5 + yawDrag + S * 1.4; root.rotation.x = ptr.sy * 0.06;
    chairs.forEach((c, i) => { const d = Math.max(0, Math.min(1, e * 1.6 - i * 0.07)); c.position.y = FLOOR - (1 - ease(d)) * 5; c.scale.setScalar(0.2 + 0.8 * ease(d)); });
    screens.forEach((s, i) => {
      const a = s.a + (still ? 0 : t * 0.00012) + sp * 0.8, R = 4.4 + sp * 1.4, k = ease(Math.max(0, Math.min(1, e * 1.5 - 0.3 - i * 0.12)));
      s.grp.position.set(Math.cos(a) * R * k, 3.5 + sp * 0.8 + (still ? 0 : Math.sin(t * 0.0013 + i * 1.7) * 0.14) - (1 - k) * 3, Math.sin(a) * R * k);
      s.grp.rotation.y = -root.rotation.y; s.grp.rotation.x = -0.12; s.grp.scale.setScalar(k * 1.05);
    });
    peers.forEach((p, i) => { const a = t * 0.0004 * (i % 2 ? -1 : 1) + i * 1.7, r = 1.1 + (i + 1) * 0.5 + Math.sin(t * 0.001 + i) * 0.25; p.sp.position.set(Math.cos(a) * r, 0.75 + (i % 2) * 0.25, Math.sin(a * 1.3) * r); p.sp.material.opacity = e; });
    pulses.forEach((m, i) => { const k = (t * 0.00055 + i / 8) % 1, a = (i / 8) * Math.PI * 2, r = 4.5 - 3.9 * k; m.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r); });
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);

  /* cursor and magnetic buttons */
  if (!still && matchMedia('(pointer:fine)').matches) {
    const dot = document.createElement('div'); dot.className = 'cur'; document.body.append(dot);
    let cx = 0, cy = 0, tx = 0, ty = 0;
    addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY; }, { passive: true });
    (function f() { cx += (tx - cx) * 0.2; cy += (ty - cy) * 0.2; dot.style.transform = 'translate(' + (cx - 14) + 'px,' + (cy - 14) + 'px)'; requestAnimationFrame(f); })();
    document.querySelectorAll('a,button').forEach((el) => { el.addEventListener('pointerenter', () => dot.classList.add('big')); el.addEventListener('pointerleave', () => dot.classList.remove('big')); });
    document.querySelectorAll('.btn').forEach((b) => {
      b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * 0.25) + 'px,' + ((e.clientY - r.top - r.height / 2) * 0.35) + 'px)'; });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });
  }
  document.querySelectorAll('.split').forEach((h) => {
    const words = h.textContent.trim().split(' '); h.textContent = '';
    words.forEach((w, i) => { const o = document.createElement('span'); o.className = 'wo'; const n = document.createElement('span'); n.className = 'wi'; n.textContent = w; n.style.animationDelay = (0.15 + i * 0.09) + 's'; o.append(n); h.append(o, ' '); });
  });
})();
