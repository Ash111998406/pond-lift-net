// Net shape, ropes, twin-drum lift kinematics and the live load calculation.
(function (PN) {
  const C = PN.C, scene = PN.world.scene, S = PN.struct, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const N = C.net, n = N.n, W = N.x1 - N.x0, L = N.z1 - N.z0;

  // ---------- pooled cylinder polylines (ropes, edge rope) ----------
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), up = V(0, 1, 0), tmp = V(0, 0, 0);
  class Line3 {
    constructor(mat, rad) { this.mat = mat; this.rad = rad; this.segs = []; }
    set(pts) {
      while (this.segs.length < pts.length - 1) { const m = new THREE.Mesh(unitCyl, this.mat); m.castShadow = true; scene.add(m); this.segs.push(m); }
      this.segs.forEach((m, i) => {
        if (i >= pts.length - 1) { m.visible = false; return; }
        const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
        m.visible = len > 1e-4;
        m.position.copy(a).add(b).multiplyScalar(0.5);
        m.scale.set(this.rad, len + this.rad, this.rad);
        m.quaternion.setFromUnitVectors(up, tmp.copy(b).sub(a).normalize());
      });
    }
  }

  // ---------- net mesh ----------
  const twine = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.strokeStyle = '#e6efe4'; x.lineWidth = 5;
    x.beginPath(); x.moveTo(0, 32); x.lineTo(32, 0); x.lineTo(64, 32); x.lineTo(32, 64); x.closePath(); x.stroke();
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(W / 0.32, L / 0.32);
    t.anisotropy = PN.world.renderer.capabilities.getMaxAnisotropy(); return t;
  })();
  const geo = new THREE.BufferGeometry(), cnt = (n + 1) * (n + 1);
  const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), idx = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = j * (n + 1) + i; uv[k * 2] = i / n; uv[k * 2 + 1] = j / n; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const netMesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: twine, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, color: 0xdfeee0 }));
  const netFilm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xbfe0d0, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false }));
  netMesh.castShadow = true;
  scene.add(netMesh, netFilm);
  const pocket = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.45, 14, 1, true), new THREE.MeshStandardMaterial({ map: twine.clone(), alphaTest: 0.35, side: THREE.DoubleSide, color: 0xffd39a }));
  pocket.material.map.repeat.set(6, 3); pocket.material.map.needsUpdate = true;
  pocket.rotation.x = Math.PI; scene.add(pocket);
  const pi = Math.round(n / 2), pj = Math.round(0.075 * n);

  const edge = new Line3(PN.mats.chain, 0.03), cwRope = new Line3(PN.mats.wire, 0.014);
  const ropes = {}; for (const k of 'ABCD') ropes[k] = new Line3(k === 'A' || k === 'B' ? PN.mats.near : PN.mats.far, 0.022);

  // ---------- state ----------
  const st = PN.rig = {
    sN: 0, sF: 0, mode: 'idle', phase: 0, strokes: 0, release: 0, dragSag: 0, fAir: 0, fishKg: 0,
    cwY: C.cw.drop, snapping: false, snapV: 0, crankA: 0, liftOn: false, liftId: 0, liftT: 0, clearT: null, method: 'lever', lastClear: {},
    yN: C.y0, yF: C.y0, tilt: 0, low: V(0, C.bedY, 7), pocketPos: V(0, 0, 0), loads: {}
  };

  function shape() {
    const yN = st.yN = C.y0 + st.sN, yF = st.yF = C.y0 + st.sF;
    const t = st.tilt = PN.clamp((yF - yN) / (C.farTopY - C.nearStopY), 0, 1);
    const fishF = 1 + st.fishKg / 150;
    const Dair = PN.lerp(1.45, 0.62, t) * fishF;
    const D = Dair * (0.55 + 0.45 * st.fAir) + st.dragSag * (1 - st.fAir);
    const vp = PN.lerp(0.5, 0.07, t), e = 0.3;
    let air = 0, lowY = 1e9, edgeMin = 1e9;
    for (let j = 0; j <= n; j++) {
      const v = j / n, base = yN + (yF - yN) * v, Sv = Math.sin(Math.PI * v);
      const H = v < vp ? Math.sin(Math.PI / 2 * v / vp) : Math.cos(Math.PI / 2 * (v - vp) / (1 - vp));
      for (let i = 0; i <= n; i++) {
        const u = i / n, Su = Math.sin(Math.PI * u), k = (j * (n + 1) + i) * 3;
        let y = base - D * Su * H - e * 0.5 * (Su + Sv);
        y = Math.max(y, C.bedY + 0.06);
        pos[k] = N.x0 + W * u; pos[k + 1] = y; pos[k + 2] = N.z0 + L * v;
        if (y > C.waterY + 0.02) air++;
        if (y < lowY) { lowY = y; st.low.set(pos[k], y, pos[k + 2]); }
        if ((i === 0 || i === n || j === 0 || j === n) && y < edgeMin) edgeMin = y;
      }
    }
    st.fAir = air / cnt;
    st.edgeMin = edgeMin;
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const pk = (pj * (n + 1) + pi) * 3;
    st.pocketPos.set(pos[pk], pos[pk + 1], pos[pk + 2]);
    pocket.position.set(pos[pk], pos[pk + 1] - 0.2, pos[pk + 2]);
  }
  // height of the net surface at (x, z), or null outside the footprint
  st.netY = (x, z) => {
    const u = (x - N.x0) / W * n, v = (z - N.z0) / L * n;
    if (u < 0 || v < 0 || u > n || v > n) return null;
    const i = Math.min(n - 1, Math.floor(u)), j = Math.min(n - 1, Math.floor(v)), fu = u - i, fv = v - j;
    const y = (a, b) => pos[((j + b) * (n + 1) + i + a) * 3 + 1];
    return (y(0, 0) * (1 - fu) + y(1, 0) * fu) * (1 - fv) + (y(0, 1) * (1 - fu) + y(1, 1) * fu) * fv;
  };
  st.inside = (x, z, m) => x > N.x0 + m && x < N.x1 - m && z > N.z0 + m && z < N.z1 - m;

  function drawRopes() {
    const ys = { A: st.yN, B: st.yN, C: st.yF, D: st.yF };
    for (const k of 'ABCD') {
      const [cx, cz] = S.corners[k];
      ropes[k].set([V(cx, ys[k], cz), ...PN.route[k]]);
    }
    const e = [], at = (i, j) => V(pos[(j * (n + 1) + i) * 3], pos[(j * (n + 1) + i) * 3 + 1], pos[(j * (n + 1) + i) * 3 + 2]);
    for (let i = 0; i <= n; i += 4) e.push(at(i, 0));
    for (let j = 4; j <= n; j += 4) e.push(at(n, j));
    for (let i = n - 4; i >= 0; i -= 4) e.push(at(i, n));
    for (let j = n - 4; j >= 0; j -= 4) e.push(at(0, j));
    edge.set(e);
    const cw = C.cw, sc = S.cw, wz = C.winch.z + C.winch.drumR, top = cw.restY + st.cwY + cw.cageH + 0.22;
    const arcPts = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI; arcPts.push(V(cw.x, cw.sheaveY + Math.sin(a) * cw.sheaveR, sc.sheaveZ + Math.cos(a) * cw.sheaveR)); }
    cwRope.set([V(cw.x, C.winch.y, wz), ...arcPts, V(cw.x, top, cw.z)]);
  }

  function animateParts(dt) {
    for (const s of S.sheaves) {
      const travel = s.kind === 'CW' ? C.cw.drop - st.cwY : s.kind === 'A' || s.kind === 'B' ? st.sN : st.sF;
      s.wheel.rotation.y = s.sign * travel / s.radius;
    }
    S.drumNear.g.rotation.x = -st.sN / C.winch.drumR;
    S.drumFar.g.rotation.x = -st.sF / C.winch.drumR;
    S.ratchet.rotation.x = -st.sF / C.winch.drumR;
    const wn = 1 + 0.35 * st.sN / C.sMax, wf = 1 + 0.35 * st.sF / C.sMax;
    S.drumNear.wrap.scale.set(wn, 1, wn); S.drumFar.wrap.scale.set(wf, 1, wf);
    const lifting = st.mode === 'lift' && st.sF < C.sMax;
    const phi = C.winch.rest + 0.5 * C.winch.strokeRad * Math.sin(st.phase);
    S.lever.rotation.x = -phi;
    const rel = st.release = PN.lerp(st.release, st.mode === 'lower' ? 1 : 0, Math.min(1, dt * 8));
    S.release.rotation.x = -0.25 - 0.6 * rel;
    S.pawls.forEach((p, i) => { p.rotation.x = (i ? -1 : 1) * (0.5 * rel + (lifting ? 0.08 * Math.abs(Math.sin(st.phase * 4)) : 0)); });
    const sc = S.cw;
    sc.cage.position.y = C.cw.restY + st.cwY;
    sc.snapDrum.g.rotation.x = -(C.cw.drop - st.cwY) / C.winch.drumR;
    sc.snapDrum.wrap.scale.set(1 + 0.25 * st.cwY / C.cw.drop, 1, 1 + 0.25 * st.cwY / C.cw.drop);
    sc.crank.rotation.x = st.crankA;
    st.tripA = PN.lerp(st.tripA || 0, st.snapping ? 1 : 0, Math.min(1, dt * 10));
    sc.trip.rotation.x = -0.2 - 0.7 * st.tripA;
    sc.clutch.position.x = 0.8 + 0.05 * st.tripA;
    for (const k of 'AB') {
      const s = S.stops[k], on = st.sN >= C.sStop - 1e-3;
      s.ball.position.set(s.x, st.yN + 0.4, s.z);
      s.ball.material.emissive.setHex(on ? 0x2a8a3a : 0x000000);
    }
  }

  // ---------- loads (all in N) ----------
  function loads(vLift) {
    const g = C.g, fA = st.fAir;
    const rigW = C.rigMass * g * (fA + (1 - fA) * C.rig.subFrac);
    const fishW = st.fishKg * g;
    const Asub = (1 - fA) * C.netArea * C.solidity;
    const drag = 0.5 * C.rhoW * C.Cd * Asub * vLift * vLift;
    const total = rigW + fishW + drag;
    const onStop = st.sN >= C.sStop - 1e-3;
    const t = st.tilt, farShare = onStop ? 0.5 - 0.25 * t : 0.5;
    const T = { A: total * (1 - farShare) / 2, B: total * (1 - farShare) / 2, C: total * farShare / 2, D: total * farShare / 2 };
    const nearDrum = onStop ? 0 : (T.A + T.B) / C.etaNear;
    const farDrum = (T.C + T.D) / C.etaFar;
    const drum = nearDrum + farDrum;
    const opLift = drum * C.winch.drumR / (C.winch.lever * C.etaWinch);
    Object.assign(st.loads, { rigW, fishW, drag, total, T, drum, nearDrum, farDrum, opLift, onStop, cwDrive: st.snapping ? C.cw.W * C.cw.eta : 0 });
  }

  st.update = (dt, speed) => {
    let vLift = 0;
    const dts = dt * speed, cw = C.cw;
    if (st.snapping) {
      const m = cw.mass + C.rigMass + cw.waterMass + st.fishKg;
      for (let k = 0; k < 4; k++) {
        const h = dts / 4, fA = st.fAir, v = st.snapV;
        const need = (C.rigMass * C.g * (fA + (1 - fA) * C.rig.subFrac) + st.fishKg * C.g + C.dragK * (1 - fA) * v * v) / C.etaRopes;
        st.snapV = Math.max(0, v + (cw.W * cw.eta - need) / m * h);
        const ds = Math.min(st.snapV * h, st.cwY);
        st.cwY -= ds; st.sF += ds; st.sN = Math.min(C.sStop, st.sN + ds);
      }
      vLift = st.snapV * speed;
      if (st.cwY <= 1e-4) { st.cwY = 0; st.snapping = false; st.snapV = 0; }
    } else if (st.mode === 'charge') {
      if (st.cwY < cw.drop) { st.cwY = Math.min(cw.drop, st.cwY + cw.chargeSpeed * dts); st.crankA += cw.crankRps * 2 * Math.PI * dts; }
    } else if (st.mode === 'lift' && st.sF < C.sMax) {
      const prevPhi = Math.sin(st.phase);
      st.phase += dt * speed * Math.PI * C.strokesPerSec;
      const dphi = Math.abs(Math.sin(st.phase) - prevPhi) * 0.5 * C.winch.strokeRad;
      const ds = dphi * C.winch.drumR;
      st.strokes += dphi / C.winch.strokeRad;
      const nearLocked = st.sN >= C.sStop - 1e-6;
      st.sF = Math.min(C.sMax, st.sF + ds);
      if (!nearLocked) st.sN = Math.min(C.sStop, st.sF);
      vLift = ds / Math.max(dt, 1e-4);
    } else if (st.mode === 'lower' && st.sF > 0) {
      const ds = C.lowerSpeed * dt * speed;
      st.sF = Math.max(0, st.sF - ds);
      if (st.sN > st.sF) st.sN = st.sF;
      vLift = 0;
    } else if (st.mode !== 'lift') {
      st.phase = PN.lerp(st.phase, Math.round(st.phase / Math.PI) * Math.PI, Math.min(1, dt * 4));
    }
    st.rising = st.snapping || (st.mode === 'lift' && st.sF < C.sMax);
    const vPhys = Math.abs(vLift) / speed; st.vPhys = st.snapping ? vPhys : PN.lerp(st.vPhys || 0, vPhys, Math.min(1, dt * 3 * speed));
    const target = Math.min(0.9, 4 * st.vPhys);
    st.dragSag = PN.lerp(st.dragSag, st.mode === 'lift' || st.snapping ? target : 0, Math.min(1, dt * 2));
    shape();
    if (st.sF > 0.002) {
      if (!st.liftOn) { st.liftOn = true; st.liftId++; st.liftT = 0; st.clearT = null; st.method = st.snapping ? 'snap' : 'lever'; }
      st.liftT += dts;
      if (st.clearT === null && st.edgeMin > C.waterY + 0.02) { st.clearT = st.liftT; st.lastClear[st.method] = st.liftT; }
    } else st.liftOn = false;
    drawRopes();
    animateParts(dt);
    loads(st.vPhys);
    netFilm.visible = netMesh.visible;
  };

  st.canFire = () => st.snapping ? 'The counterweight is already falling.'
    : st.cwY < C.cw.drop - 1e-3 ? 'Tap "Snap fix" first: it raises the counterweight while the net soaks.'
    : st.sF > C.sStop - C.cw.drop + 1e-3 ? 'Snap release works from the soaking position: lower the net first.' : '';
  st.fire = () => { const r = st.canFire(); if (!r) { st.snapping = true; st.snapV = 0; } return r; };

  st.stage = () => {
    if (st.snapping) return 'Snap lift: the counterweight pulls the net up';
    if (st.mode === 'charge' && st.cwY < C.cw.drop) return 'Charging the counterweight while the net soaks';
    if (st.mode === 'lower' && st.sF > 0) return st.sF > st.sN ? 'Lowering far corners first (band brake)' : 'Lowering all four corners (band brake)';
    if (st.sF <= 0.01) return 'Net set on the bed, soaking';
    if (st.sF >= C.sMax - 1e-3) return 'Full lift: fish slide into the pocket';
    if (st.sN >= C.sStop - 1e-3) return 'Stage 2: far corners up, net tilts to the bank';
    return 'Stage 1: level lift, all four corners';
  };
  shape(); drawRopes(); animateParts(0); loads(0);
})(window.PN);
