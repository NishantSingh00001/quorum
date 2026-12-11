/* Wandering samurai rig driver. Locomotion is generated, not played back:
   - gait phase advances by distance, so the planted foot moves back at exactly body speed (no sliding)
   - legs are solved with two-bone IK onto the terrain, the pelvis height follows from leg reach
   - torso leans with acceleration, turns, slopes; hips and shoulders counter-rotate; the head is stabilised
   - jump is a state chain: crouch, takeoff, ascent, apex, descent, landing absorb, recovery, stumble */
(function () {
  const T = THREE;
  let proto = null, loading = null;
  const ORDER = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'ArmL', 'ForeL', 'HandL', 'ArmR', 'ForeR', 'HandR', 'ThighL', 'ShinL', 'FootL', 'ThighR', 'ShinR', 'FootR'];
  const PARENT = { Hips: null, Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck', ArmL: 'Chest', ForeL: 'ArmL', HandL: 'ForeL', ArmR: 'Chest', ForeR: 'ArmR', HandR: 'ForeR', ThighL: 'Hips', ShinL: 'ThighL', FootL: 'ShinL', ThighR: 'Hips', ShinR: 'ThighR', FootR: 'ShinR' };
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), Z = new T.Vector3(0, 0, 1);
  /* tuning, all exposed */
  const CFG = { strideBase: 1.5, strideGain: 0.30, dutyBase: 0.64, dutyGain: 0.045, liftBase: 0.03, liftGain: 0.02, leanAccel: 0.055, leanSpeed: 0.022, leanMax: 0.5, hipsRate: 16, blendRate: 10 };
  const sat = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const sm = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;

  function load(url) {
    if (proto) return Promise.resolve(proto);
    return loading || (loading = new Promise((res, rej) => new T.GLTFLoader().load(url || '/models/samurai.glb', (g) => {
      g.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; const ca = o.geometry.attributes.color; if (ca) for (let i = 0; i < ca.count; i++) ca.setXYZ(i, Math.pow(ca.getX(i), 2.2), Math.pow(ca.getY(i), 2.2), Math.pow(ca.getZ(i), 2.2)); } });
      proto = g.scene; res(proto);
    }, undefined, rej)));
  }

  function make() {
    const root = T.SkeletonUtils.clone(proto), b = {}, Q0 = {}, P0 = {}, QP = new T.Quaternion(), pivot = new T.Group(); pivot.add(root);
    root.traverse((o) => { if (o.isBone) b[o.name] = o; });
    root.updateMatrixWorld(true);
    const wq = new T.Quaternion(), wp = new T.Vector3();
    for (const n of ORDER) { b[n].getWorldQuaternion(wq); Q0[n] = wq.clone(); b[n].getWorldPosition(wp); P0[n] = wp.clone(); }
    if (b.Hips.parent) b.Hips.parent.getWorldQuaternion(QP);
    const hips0 = b.Hips.position.clone();
    const LEG = ['L', 'R'].map((sd, i) => {
      const th = P0['Thigh' + sd], sh = P0['Shin' + sd], ft = P0['Foot' + sd];
      return { sd, i, sx: sd === 'L' ? 1 : -1, hip: th.clone(), a: th.distanceTo(sh), b: sh.distanceTo(ft), dirT: sh.clone().sub(th).normalize(), dirS: ft.clone().sub(sh).normalize(), ay: ft.y, lx: ft.x };
    });
    const Lt = LEG[0].a + LEG[0].b;
    const cur = {}, want = {}, q1 = new T.Quaternion(), q2 = new T.Quaternion(), e = new T.Euler();
    const S = { ph: 0, s: 0, gw: 0, air: 0, lean: 0, roll: 0, mx: 0, mz: 1, hipY: P0.Hips.y, swm: 0, swt: 0, yaw: 0, arm: 0, lead: 0, t: 0, sway: 0, crouch: 0, flail: 0 };
    const V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), K = new T.Vector3(), H = new T.Vector3(), A = new T.Vector3();
    const rot = (n, x, y, z) => { e.set(x || 0, y || 0, z || 0, 'YXZ'); want[n] = want[n] ? want[n].setFromEuler(e) : new T.Quaternion().setFromEuler(e); };
    function apply() {
      for (const n of ORDER) {
        const w = want[n]; cur[n] = (w ? w.clone() : new T.Quaternion()).multiply(Q0[n]);
        const pq = PARENT[n] ? cur[PARENT[n]] : QP;
        b[n].quaternion.copy(pq).invert().multiply(cur[n]);
      }
    }
    /* two-bone IK in pivot space; pole pushes the knee forward */
    function ik(leg, hip, ank) {
      V1.copy(ank).sub(hip); let d = V1.length(); const a = leg.a, bb = leg.b; d = Math.min(Math.max(d, Math.abs(a - bb) + 0.02), (a + bb) * 0.999); V1.normalize();
      const x = (a * a - bb * bb + d * d) / (2 * d), y = Math.sqrt(Math.max(0, a * a - x * x));
      V2.copy(Z).addScaledVector(V1, -Z.dot(V1)); if (V2.lengthSq() < 1e-4) V2.set(0, 0, 1); V2.normalize();
      K.copy(hip).addScaledVector(V1, x).addScaledVector(V2, y);
      const tq = new T.Quaternion().setFromUnitVectors(leg.dirT, V3.copy(K).sub(hip).normalize());
      ank.copy(hip).addScaledVector(V1, d);
      const sq = new T.Quaternion().setFromUnitVectors(leg.dirS, V3.copy(ank).sub(K).normalize());
      return [tq, sq];
    }

    /* st: {vx,vz world velocity, ry facing, ax,az accel, yawRate, grounded, vy, prep 0..1, landT, landDur, impact, stumble, jumpKind, run, gh(lx,lz) ground height relative to the feet-level of the body} */
    function pose(dt, st) {
      dt = Math.min(dt, 0.05);
      const cr = Math.cos(st.ry || 0), sr = Math.sin(st.ry || 0);
      const lvx = (st.vx || 0) * cr - (st.vz || 0) * sr, lvz = (st.vx || 0) * sr + (st.vz || 0) * cr;
      const lax = (st.ax || 0) * cr - (st.az || 0) * sr, laz = (st.ax || 0) * sr + (st.az || 0) * cr;
      const sp = Math.hypot(lvx, lvz), k = Math.min(1, dt * CFG.blendRate), air = st.grounded ? 0 : 1, gh = st.gh || (() => 0);
      S.t += dt; S.s += (sp - S.s) * Math.min(1, dt * 12);
      if (sp > 0.3) { const ml = Math.atan2(lvx, lvz); let cm = Math.atan2(S.mx, S.mz), d = ml - cm; d = Math.atan2(Math.sin(d), Math.cos(d)); cm += d * Math.min(1, dt * 12); S.mx = Math.sin(cm); S.mz = Math.cos(cm); }
      S.air += (air - S.air) * Math.min(1, dt * (air ? 14 : 18));
      S.gw += (sm(sat(sp, 0.18, 0.9)) - S.gw) * k;
      const C = CFG.strideBase + CFG.strideGain * S.s, D = Math.min(0.64, Math.max(0.3, CFG.dutyBase - CFG.dutyGain * S.s)), half = D * C / 2;
      if (st.grounded && sp > 0.15) S.ph = (S.ph + sp * dt / C) % 1;
      if (!st.grounded && S.air < 0.2) S.lead = Math.sin(S.ph * Math.PI * 2) > 0 ? 1 : 0;
      const fwdAmt = [0, 0];
      const tgt = [], pitch = [], tilt = [];
      for (const lg of LEG) {
        const p = (S.ph + (lg.i ? 0.5 : 0)) % 1; let u, lift = 0, f, ft = 0;
        if (p < D) { const q = p / D; u = half - q * 2 * half; f = q; ft = q; } else { const w = (p - D) / (1 - D); u = -half + sm(w) * 2 * half; lift = Math.sin(Math.PI * w) * Math.min(0.3, CFG.liftBase + CFG.liftGain * S.s); f = -w; ft = 1 + w; }
        fwdAmt[lg.i] = (u / Math.max(0.01, half)) * S.gw;
        const gx = lg.lx + S.mx * u, gz = S.mz * u, rx = lg.lx, rz = 0.02;
        let fx = mix(rx, gx, S.gw), fz = mix(rz, gz, S.gw); let fy = mix(0, lift, S.gw);
        /* airborne foot targets: crouch-tuck on the way up, reach for the ground on the way down */
        const kd = sm(sat(-(st.vy || 0), -1.2, 2.2)), ld = (st.jumpKind || 1) > 1 && (lg.i === S.lead) ? 1 : 0, tr = (st.jumpKind || 1) > 1 ? (ld ? 0 : -1) : 0;
        const axx = lg.lx * 1.05, azz = (st.jumpKind || 1) > 1 ? mix(ld ? 0.42 : -0.38 * (1 - kd * 0.6), 0.12, kd) : mix(-0.06, 0.08, kd);
        const ayy = (st.jumpKind || 1) > 1 ? mix(ld ? 0.3 : 0.34, 0.05, kd) : mix(0.24, 0.03, kd);
        fx = mix(fx, axx, S.air); fz = mix(fz, azz, S.air); fy = mix(fy, ayy, S.air);
        const g = st.grounded || S.air < 0.9 ? gh(fx, fz) : 0;
        const gy = mix(g, 0, S.air);
        tgt.push(V1.clone().set(fx, lg.ay + gy + fy, fz));
        const gdx = (gh(fx + 0.12, fz) - gh(fx - 0.12, fz)) / 0.24, gdz = (gh(fx, fz + 0.12) - gh(fx, fz - 0.12)) / 0.24;
        tilt.push(new T.Vector3(-gdx, 1, -gdz).normalize().lerp(Y, S.air).normalize());
        let pt = 0;
        if (p < D) { pt = ft < 0.12 ? -0.25 * (1 - ft / 0.12) : ft > 0.72 ? 0.3 * sat(ft, 0.72, 1) : 0; } else { const w = (p - D) / (1 - D); pt = -0.2 * Math.sin(Math.PI * w) + 0.3 * (1 - sat(w, 0, 0.25)); }
        pitch.push(mix(pt * S.gw, mix(0.5, -0.1, kd), S.air));
      }
      /* pelvis height from leg reach, minus crouch for jump prep and landing absorption */
      let lt = 0;
      if (st.prep > 0) lt = 0.2 * sm(Math.min(1, st.prep)); else if (st.grounded && st.landT < st.landDur) { const x = st.landT / st.landDur, env = x < 0.3 ? x / 0.3 : Math.max(0, 1 - (x - 0.3) / 0.7); lt = Math.min(0.32, 0.05 + (st.impact || 0) * 0.045) * env; }
      S.crouch += (lt - S.crouch) * Math.min(1, dt * (lt > S.crouch ? 22 : 9));
      let hy = 9;
      for (let i = 0; i < 2; i++) { const lg = LEG[i], t = tgt[i], hz = Math.hypot(t.x - lg.hip.x, t.z - lg.hip.z); hy = Math.min(hy, t.y + Math.sqrt(Math.max(0.0004, (0.975 * Lt) * (0.975 * Lt) - hz * hz)) + (lg.hip.y - P0.Hips.y)); }
      const bob = Math.cos(S.ph * Math.PI * 4) * 0.012 * S.gw * Math.min(1, S.s / 3);
      const airHip = P0.Hips.y - 0.02;
      let target = mix(hy, airHip, S.air) - S.crouch + bob;
      target = Math.min(target, P0.Hips.y + 0.04);
      S.hipY = target < S.hipY ? target : S.hipY + (target - S.hipY) * Math.min(1, dt * CFG.hipsRate);
      /* idle life: breathing and weight shift */
      const idle = 1 - S.gw, br = Math.sin(S.t * 1.7) * idle, sway = Math.sin(S.t * 0.55) * idle;
      S.sway += (sway * 0.012 - S.sway) * Math.min(1, dt * 3);
      /* lean from acceleration, speed, slope; roll into turns */
      const lean0 = Math.max(-CFG.leanMax * 0.6, Math.min(CFG.leanMax, CFG.leanAccel * laz + CFG.leanSpeed * S.s + 0.5 * (st.slope || 0) - 0.15 * Math.max(0, -(st.slope || 0)) + (st.stumble || 0) * 0.35 + (st.prep > 0 ? 0.18 * st.prep : 0) + S.crouch * 0.6));
      S.lean += (lean0 - S.lean) * Math.min(1, dt * 8);
      S.yaw += ((st.yawRate || 0) - S.yaw) * Math.min(1, dt * 8);
      const roll0 = Math.max(-0.28, Math.min(0.28, -S.yaw * S.s * 0.011 - lax * 0.012));
      S.roll += (roll0 - S.roll) * Math.min(1, dt * 8);
      const L = S.lean, Rr = S.roll, fl = fwdAmt[0], fr = fwdAmt[1];
      /* torso chain, absolute orientations; hips twist with the leading leg, shoulders counter-twist */
      const hipYaw = -0.1 * fl * S.gw + 0.1 * fr * S.gw + (-0.5 * S.yaw * 0.05), chYaw = 0.2 * (fl - fr) * 0.5 * S.gw + S.yaw * 0.04;
      const sway2 = S.sway * 1.5;
      rot('Hips', 0.2 * L, hipYaw * 0.5, Rr * 0.3 + sway2 * 0.5 + (fl - fr) * 0.025 * S.gw);
      rot('Spine', 0.5 * L + br * 0.01, hipYaw * 0.2 + chYaw * 0.4, Rr * 0.55);
      rot('Chest', 0.8 * L + br * 0.018, chYaw, Rr * 0.7 - sway2 * 0.4);
      rot('Neck', 0.4 * L - br * 0.01, -chYaw * 0.4, Rr * 0.2);
      rot('Head', 0.12 * L - (st.stumble || 0) * 0.2, -chYaw * 0.55, -Rr * 0.1);
      /* arms: swing opposite the legs, amplitude from speed; jump swings back then up */
      const amp = Math.min(1.2, 0.08 + 0.12 * S.s) * S.gw, flex = 0.2 + Math.min(1.1, 0.1 * S.s) * S.gw;
      const pr = st.prep > 0 ? sm(Math.min(1, st.prep)) : 0, up = S.air * sm(sat(st.vy || 0, -0.5, 2.2)), dn = S.air * (1 - sm(sat(st.vy || 0, -0.5, 2.2)));
      const flail = (st.stumble || 0) * Math.sin(S.t * 14) * 0.5;
      let al = -amp * fr, ar = -amp * fl;
      al = mix(al, 0.9 * pr + (up * -1.1) + (dn * -0.2), Math.max(pr, S.air)); ar = mix(ar, 0.9 * pr + (up * -1.1) + (dn * -0.2), Math.max(pr, S.air));
      const open = S.air * 0.35 + (st.stumble || 0) * 0.5, add = 0.38 - open;
      rot('ArmL', al + flail, 0, -add); rot('ArmR', ar - flail, 0, add);
      const fb = flex + up * 0.4 + dn * 0.3;
      rot('ForeL', al - fb * (1 + (al < 0 ? -al * 0.4 : 0)) + flail, 0, -add * 0.8); rot('ForeR', ar - fb * (1 + (ar < 0 ? -ar * 0.4 : 0)) - flail, 0, add * 0.8);
      rot('HandL', al - fb + flail, 0, -add * 0.8); rot('HandR', ar - fb - flail, 0, add * 0.8);
      /* hips position then legs by IK */
      const offY = S.hipY - P0.Hips.y;
      b.Hips.position.set(hips0.x + S.sway, hips0.y + offY, hips0.z);
      for (let i = 0; i < 2; i++) {
        const lg = LEG[i]; H.copy(lg.hip); H.y += offY; H.x += S.sway; A.copy(tgt[i]);
        const [tq, sq] = ik(lg, H, A);
        want['Thigh' + lg.sd] = tq; want['Shin' + lg.sd] = sq;
        const fq = new T.Quaternion().setFromUnitVectors(Y, tilt[i]).multiply(q1.setFromAxisAngle(X, pitch[i]));
        want['Foot' + lg.sd] = fq;
      }
      /* swimming: prone crawl, flutter kick, alternating arm circles; blended over the land pose */
      S.swm += ((st.swim ? 1 : 0) - S.swm) * Math.min(1, dt * 6);
      if (S.swm > 0.002) {
        const m = S.swm, th = 1.3; S.swt += dt * (3.2 + 1.4 * sp);
        const qq = new T.Quaternion(), sr2 = (n, x, y, z) => { qq.setFromEuler(e.set(x, y || 0, z || 0, 'YXZ')); want[n] = (want[n] ? want[n].clone() : new T.Quaternion()).slerp(qq, m); };
        const kick = Math.sin(S.swt * 2) * 0.35, ca = S.swt, bodyRoll = Math.sin(S.swt) * 0.12;
        sr2('Hips', th, 0, bodyRoll); sr2('Spine', th + 0.05, 0, bodyRoll); sr2('Chest', th + 0.08, 0, bodyRoll * 1.4); sr2('Neck', th - 0.5); sr2('Head', 0.35);
        sr2('ThighL', th + kick); sr2('ThighR', th - kick); sr2('ShinL', th + kick + 0.18 + Math.max(0, -kick) * 0.4); sr2('ShinR', th - kick + 0.18 + Math.max(0, kick) * 0.4);
        sr2('FootL', th + 0.6 + kick * 0.4); sr2('FootR', th + 0.6 - kick * 0.4);
        const aL = th - ca, aR = th - ca - Math.PI;
        sr2('ArmL', aL, 0, -0.15); sr2('ForeL', aL - 0.25 * (1 + Math.sin(ca)), 0, -0.1); sr2('HandL', aL - 0.3, 0, -0.1);
        sr2('ArmR', aR, 0, 0.15); sr2('ForeR', aR - 0.25 * (1 + Math.sin(ca + Math.PI)), 0, 0.1); sr2('HandR', aR - 0.3, 0, 0.1);
        b.Hips.position.set(hips0.x, hips0.y + offY * (1 - m) - 0.02 * m, hips0.z);
      }
      apply();
    }
    apply();
    pose(0.016, { vx: 0, vz: 0, ry: 0, grounded: true });
    return { root: pivot, bones: b, pose, setBuild() {}, cfg: CFG, meshes: (() => { const m = {}; root.traverse((o) => { if (o.isSkinnedMesh) m[o.name] = o; }); return m; })() };
  }
  T.Human = { load, make, CFG };
})();
