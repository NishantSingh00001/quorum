/* Realistic human: rigged scanned-texture model with procedural locomotion. Needs THREE, GLTFLoader, SkeletonUtils. */
(function () {
  const T = THREE;
  const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot', 'LeftShoulder', 'RightShoulder'];
  let proto = null, loading = null;
  const e = new T.Euler(), q = new T.Quaternion();

  function load(url) {
    if (proto) return Promise.resolve(proto);
    return loading || (loading = new Promise((res, rej) => new T.GLTFLoader().load(url || '/models/human-f.glb', g => {
      g.scene.traverse(o => { if (o.isSkinnedMesh) o.geometry.scale(100, 100, 100); if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; const m = o.material; m.roughness = Math.max(m.roughness, 0.62); m.metalness = 0; m.envMapIntensity = 0.6; if (m.map) m.map.anisotropy = 8; } });
      proto = g.scene; res(proto);
    }, undefined, rej)));
  }

  function make() {
    const root = T.SkeletonUtils.clone(proto), b = {}, rest = {};
    root.traverse(o => { if (o.isBone && /^mixamorig/.test(o.name)) { const n = o.name.replace(/^mixamorig:?/, ''); b[n] = o; rest[n] = o.quaternion.clone(); } });
    const pivot = new T.Group(); pivot.add(root);
    const hips0 = b.Hips.position.clone();
    const A = { t: 0, state: 'idle', speed: 0, air: 0, wave: 0 };
    function rot(n, x, y, z) { if (!b[n]) return; e.set(x, y, z, 'XYZ'); q.setFromEuler(e); b[n].quaternion.copy(rest[n]).multiply(q); }
    /* body build / height (1 = default) */
    function setBuild(h, w) { pivot.scale.set(w, h, w); }
    function pose(dt, st) {
      A.t += dt * (st.speed > 0.2 ? Math.max(1.4, st.speed * 0.95) : 1);
      const t = A.t, run = Math.min(1, Math.max(0, (st.speed - 4.6) / 3.6)), mv = Math.min(1, st.speed / 4.6);
      const s = Math.sin(t * (4.2 + run * 2.6)), c = Math.cos(t * (4.2 + run * 2.6));
      const swing = (0.55 + 0.45 * run) * mv, air = st.air;
      const armDown = 1.25;
      /* arms lowered from T-pose, swing counter to legs */
      rot('LeftArm', 0, 0, -armDown + 0 - (air ? 0.9 : 0)); rot('RightArm', 0, 0, armDown + (air ? 0.9 : 0));
      b.LeftArm.quaternion.multiply(q.setFromEuler(e.set(s * 0.5 * swing, 0, 0)));
      b.RightArm.quaternion.multiply(q.setFromEuler(e.set(-s * 0.5 * swing, 0, 0)));
      rot('LeftForeArm', 0, 0, -0.25 - run * 0.9 * mv); rot('RightForeArm', 0, 0, 0.25 + run * 0.9 * mv);
      rot('LeftUpLeg', 0, 0, 0); rot('RightUpLeg', 0, 0, 0);
      b.LeftUpLeg.quaternion.multiply(q.setFromEuler(e.set(-s * 0.75 * swing - air * 0.5, 0, 0)));
      b.RightUpLeg.quaternion.multiply(q.setFromEuler(e.set(s * 0.75 * swing - air * 0.2, 0, 0)));
      rot('LeftLeg', Math.max(0, c * 0.9) * swing + air * 0.7, 0, 0); rot('RightLeg', Math.max(0, -c * 0.9) * swing + air * 0.4, 0, 0);
      rot('LeftFoot', 0, 0, 0); rot('RightFoot', 0, 0, 0);
      rot('Spine', run * 0.12 * mv, 0, 0); rot('Spine1', Math.sin(t * 4.2) * 0.04 * mv, s * 0.12 * swing, 0); rot('Spine2', 0, -s * 0.1 * swing, 0);
      rot('Head', -run * 0.1, 0, 0);
      const breathe = Math.sin(A.t * 1.6) * 0.012 * (1 - mv);
      b.Hips.position.set(hips0.x, hips0.y + (Math.abs(s) * 0.035 * mv) + breathe * 10 - (st.crouch || 0) * 0.2, hips0.z);
    }
    return { root: pivot, bones: b, pose, setBuild, rest, hips0 };
  }
  T.Human = { load, make };
})();
