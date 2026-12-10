(() => {
  const THREE = window.THREE, canvas = document.getElementById('stage');
  if (!THREE || !canvas) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  scene.add(new THREE.AmbientLight(0xffffff, 0.5));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-5, 9, 6); scene.add(key);
  const rim = new THREE.PointLight(0xff5a1f, 2.2, 30); rim.position.set(5, 2, -4); scene.add(rim);

  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc4, metalness: 0.9, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b1b1f, metalness: 0.7, roughness: 0.45 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff3a00, emissiveIntensity: 0.5, roughness: 0.4 });
  const g = new THREE.Group(); scene.add(g);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.18, 72), dark); top.position.y = 0.9; g.add(top);
  const rimM = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.06, 12, 96).rotateX(Math.PI / 2), accent); rimM.position.y = 0.99; g.add(rimM);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, 1.8, 32), steel); stem.position.y = 0; g.add(stem);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.14, 48), steel); base.position.y = -0.95; g.add(base);

  const seats = [], N = 8;
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2, s = new THREE.Group();
    s.position.set(Math.cos(t) * 3.9, 0.15, Math.sin(t) * 3.9); s.rotation.y = -t + Math.PI / 2;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.14, 32), i === 0 ? accent : steel); s.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.1), dark); back.position.set(0, 0.45, 0.5); s.add(back);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 12), steel); leg.position.y = -0.4; s.add(leg);
    g.add(s); seats.push(s);
  }
  const pts = [];
  for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * 3.9, 0.6, Math.sin(t) * 3.9), new THREE.Vector3(0, 1.1, 0)); }
  const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.35 }));
  g.add(lines);
  const pulses = seats.map((_, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), accent); g.add(m); return m; });

  const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX / innerWidth - 0.5; ptr.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.position.set(0, 5.4, w < 700 ? 17 : 13.5); camera.lookAt(0, 0.2, 0); camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  let vis = true; new IntersectionObserver((e) => { vis = e[0].isIntersecting; }).observe(canvas);
  function loop(t) {
    requestAnimationFrame(loop); if (!vis) return;
    ptr.sx += (ptr.x - ptr.sx) * 0.05; ptr.sy += (ptr.y - ptr.sy) * 0.05;
    g.rotation.y = (still ? 0.4 : t * 0.00022) + ptr.sx * 0.8; g.rotation.x = ptr.sy * 0.12;
    pulses.forEach((m, i) => { const k = ((t * 0.0006 + i / N) % 1), a = (i / N) * Math.PI * 2; m.position.set(Math.cos(a) * 3.9 * (1 - k), 0.6 + 0.5 * k, Math.sin(a) * 3.9 * (1 - k)); });
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);
})();
