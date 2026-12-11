/* Wandering samurai: loads the Blender-built rig and drives it with a procedural walk, run, idle and jump. */
(function () {
  const T = THREE;
  let proto = null, loading = null;
  const ORDER = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'ArmL', 'ForeL', 'HandL', 'ArmR', 'ForeR', 'HandR', 'ThighL', 'ShinL', 'FootL', 'ThighR', 'ShinR', 'FootR'];
  const PARENT = { Hips: null, Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck', ArmL: 'Chest', ForeL: 'ArmL', HandL: 'ForeL', ArmR: 'Chest', ForeR: 'ArmR', HandR: 'ForeR', ThighL: 'Hips', ShinL: 'ThighL', FootL: 'ShinL', ThighR: 'Hips', ShinR: 'ThighR', FootR: 'ShinR' };
  const AX = new T.Vector3(1, 0, 0), AZ = new T.Vector3(0, 0, 1);

  function load(url) {
    if (proto) return Promise.resolve(proto);
    return loading || (loading = new Promise((res, rej) => new T.GLTFLoader().load(url || '/models/samurai.glb', (g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; const ca = o.geometry.attributes.color; if (ca) for (let i = 0; i < ca.count; i++) ca.setXYZ(i, Math.pow(ca.getX(i), 2.2), Math.pow(ca.getY(i), 2.2), Math.pow(ca.getZ(i), 2.2)); } });
      proto = g.scene; res(proto);
    }, undefined, rej)));
  }

  function make() {
    const root = T.SkeletonUtils.clone(proto), b = {}, Q0 = {}, QP = new T.Quaternion(), pivot = new T.Group(); pivot.add(root);
    root.traverse((o) => { if (o.isBone) b[o.name] = o; });
    root.updateMatrixWorld(true);
    const wq = new T.Quaternion();
    for (const n of ORDER) { b[n].getWorldQuaternion(wq); Q0[n] = wq.clone(); }
    if (b.Hips.parent) b.Hips.parent.getWorldQuaternion(QP);
    const cur = {}, R = new T.Quaternion(), tmp = new T.Quaternion(), hips0 = b.Hips.position.clone();
    const A = { t: 0 }, want = {};
    const rx = (n, x, z) => { want[n] = [x, z || 0]; };
    function apply() {
      for (const n of ORDER) {
        const w = want[n] || [0, 0];
        R.setFromAxisAngle(AX, w[0]); if (w[1]) { tmp.setFromAxisAngle(AZ, w[1]); R.multiply(tmp); }
        cur[n] = R.clone().multiply(Q0[n]);
        const pq = PARENT[n] ? cur[PARENT[n]] : QP;
        b[n].quaternion.copy(pq).invert().multiply(cur[n]);
      }
    }
    function pose(dt, st) {
      const sp = st.speed, mv = Math.min(1, sp / 4.2), run = Math.min(1, Math.max(0, (sp - 4.6) / 3.6)), air = st.air;
      A.t += dt * (sp > 0.2 ? 5.2 + sp * 0.75 : 1.4);
      const t = A.t, s = Math.sin(t), c = Math.cos(t), sw = (0.5 + 0.35 * run) * mv;
      const lt = -s * sw * 1.15 - air * 0.5, rt = s * sw * 1.15 - air * 0.2;
      rx('Hips', 0); rx('Spine', run * 0.12 + Math.sin(t * 2) * 0.02 * mv); rx('Chest', Math.sin(t * 1.6) * 0.015 * (1 - mv) + run * 0.06); rx('Neck', -run * 0.08); rx('Head', -run * 0.06);
      rx('ThighL', lt); rx('ThighR', rt);
      rx('ShinL', lt + Math.max(0, c * 1.1) * sw + air * 0.9); rx('ShinR', rt + Math.max(0, -c * 1.1) * sw + air * 0.5);
      rx('FootL', lt * 0.4); rx('FootR', rt * 0.4);
      const as = s * sw * 0.9;
      rx('ArmL', as - air * 0.5, 0); rx('ArmR', -as - air * 0.5, 0);
      rx('ForeL', as - 0.18 - run * 0.9 * mv - air * 0.3, 0); rx('ForeR', -as - 0.18 - run * 0.9 * mv - air * 0.3, 0);
      rx('HandL', as * 0.6); rx('HandR', -as * 0.6);
      apply();
      b.Hips.position.set(hips0.x, hips0.y + Math.abs(s) * 0.035 * mv * (1 + run) - air * 0.04, hips0.z);
    }
    apply();
    return { root: pivot, bones: b, pose, setBuild() {}, meshes: (() => { const m = {}; root.traverse((o) => { if (o.isSkinnedMesh) m[o.name] = o; }); return m; })() };
  }
  T.Human = { load, make };
})();
