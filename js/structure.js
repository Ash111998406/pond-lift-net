// Brick pillars, tie beams, sheaves (wheels), machine pillar M, twin-drum lever winch, catch deck, basket, operator.
(function (PN) {
  const C = PN.C, M = PN.mats, scene = PN.world.scene, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const r = C.sheaveR, W = C.winch;
  let S_cw = null;
  const shadow = (o) => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const add = (o) => { scene.add(shadow(o)); return o; };
  function box(w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
  function cyl(rt, rb, h, mat, seg) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat); }
  // Beam (or rod) between two points
  function beam(a, b, w, h, mat) {
    const len = a.distanceTo(b), m = box(w, h, len, mat, 0, 0, 0);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.lookAt(b);
    return add(m);
  }
  function brickBox(w, h, d, x, y, z) {
    const mat = new THREE.MeshStandardMaterial({ map: PN.brick(w, h), roughness: 0.95 });
    return add(box(w, h, d, mat, x, y, z));
  }

  // ---------- sheave (pulley wheel) ----------
  const sheaves = [];
  function sheave(pos, axis, radius, kind, ropeMat) {
    const g = new THREE.Group(), wheel = new THREE.Group();
    const rim = cyl(radius, radius, 0.07, M.galv, 24);
    const groove = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.01, 0.018, 6, 28), ropeMat || M.dark);
    groove.rotation.x = Math.PI / 2;
    wheel.add(rim, groove);
    for (let k = 0; k < 3; k++) { const s = box(radius * 1.7, 0.075, 0.035, M.dark, 0, 0, 0); s.rotation.y = k * Math.PI / 3; wheel.add(s); }
    const hub = cyl(0.04, 0.04, 0.16, M.yellow, 10);
    g.add(wheel, hub);
    const cheek = box(0.02, radius * 2.2, radius * 2.2, M.yellow, 0, 0, 0);
    cheek.rotation.z = Math.PI / 2; cheek.position.y = 0.06; g.add(cheek);
    if (axis === 'x') g.rotation.z = Math.PI / 2;
    if (axis === 'z') g.rotation.x = Math.PI / 2;
    g.position.copy(pos);
    add(g);
    const s = { g, wheel, kind, radius, sign: 1 };
    sheaves.push(s);
    return s;
  }

  // ---------- four brick pillars with RCC footing and cap ----------
  const N = C.net, o = C.pillarOff, S = C.pillarSize, top = C.pillarTop;
  const corners = { A: [N.x0, N.z0], B: [N.x1, N.z0], C: [N.x1, N.z1], D: [N.x0, N.z1] };
  const pillars = {};
  for (const k of 'ABCD') {
    const [cx, cz] = corners[k];
    const px = cx + Math.sign(cx) * o, pz = cz + (k === 'A' || k === 'B' ? -o : o);
    pillars[k] = V(px, 0, pz);
    add(box(1.2, 0.45, 1.2, M.concrete, px, C.bedY + 0.22, pz));
    const h = top - 0.25 - (C.bedY + 0.45);
    brickBox(S, h, S, px, C.bedY + 0.45 + h / 2, pz);
    add(box(0.8, 0.25, 0.8, M.concrete, px, top - 0.125, pz));
  }
  // ---------- steel tie beams (portal frame) ----------
  const by = top + 0.15;
  const P = pillars;
  [['A', 'B'], ['B', 'C'], ['C', 'D'], ['D', 'A']].forEach(([a, b]) =>
    beam(V(P[a].x, by, P[a].z), V(P[b].x, by, P[b].z), 0.2, 0.3, M.steel));

  // ---------- rope route (fixed waypoints after each corner) ----------
  const yN = C.ropeY = C.pulleyY + r;         // near ropes run at this height
  const pF = C.pulleyY + 0.25, yF = pF + r;   // far ropes run one level higher
  const lane = { A: -0.4, B: -0.2, D: 0.2, C: 0.4 };
  const hY = C.headY = 6.25, hZ = C.headZ;
  const zA = N.z0, zD = N.z0 + 0.25, sx = 6.3;
  const arc = (c, a0, a1, rad, y, n) => { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(V(c.x + Math.cos(a) * rad, y, c.z + Math.sin(a) * rad)); } return pts; };
  const varc = (cx, cy, cz, axis, a0, a1, rad, n) => { const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(axis === 'z' ? V(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, cz) : V(cx, cy + Math.sin(a) * rad, cz + Math.cos(a) * rad)); } return pts; };
  function tail(x, ylev) {   // from junction J back over the head sheave on M and down to the drum
    return [V(x, ylev, 1.0), ...varc(x, hY, hZ, 'x', Math.PI / 2, Math.PI * 1.08, r + 0.02, 5), V(x, W.y + W.drumR * 0.98, W.z + W.drumR * 0.2)];
  }
  const route = {};
  // A: up corner sheave, +x along the near beam, turn at J, back to M
  route.A = [...varc(N.x0 + r, C.pulleyY, zA, 'z', Math.PI, Math.PI / 2, r, 4), ...arc(V(lane.A - r, 0, zA - r), Math.PI / 2, 0, r, yN, 4), ...tail(lane.A, yN)];
  route.B = [...varc(N.x1 - r, C.pulleyY, zA, 'z', 0, Math.PI / 2, r, 4), ...arc(V(lane.B + r, 0, zA - r), Math.PI / 2, Math.PI, r, yN, 4), ...tail(lane.B, yN)];
  // D: up far sheave, -z along the side beam, turn at A, +x along the near beam, turn at J
  route.D = [...varc(N.x0, pF, N.z1 - r, 'x', 0, Math.PI / 2, r, 4), V(-sx, yF, N.z1 - 0.6),
    ...arc(V(-sx + r, 0, zD + r), Math.PI, Math.PI * 1.5, r, yF, 4), ...arc(V(lane.D - r, 0, zD - r), Math.PI / 2, 0, r, yF, 4), ...tail(lane.D, yF)];
  route.C = [...varc(N.x1, pF, N.z1 - r, 'x', 0, Math.PI / 2, r, 4), V(sx, yF, N.z1 - 0.6),
    ...arc(V(sx - r, 0, zD + r), 0, -Math.PI / 2, r, yF, 4), ...arc(V(lane.C + r, 0, zD - r), Math.PI / 2, Math.PI, r, yF, 4), ...tail(lane.C, yF)];
  PN.route = route;

  // sheaves on the route
  const nm = M.near, fm = M.far;
  sheave(V(N.x0 + r, C.pulleyY, zA), 'z', r, 'A', nm);
  sheave(V(N.x1 - r, C.pulleyY, zA), 'z', r, 'B', nm).sign = -1;
  sheave(V(N.x1, pF, N.z1 - r), 'x', r, 'C', fm);
  sheave(V(N.x0, pF, N.z1 - r), 'x', r, 'D', fm);
  sheave(V(-sx + r, yF, zD + r), 'y', r, 'D', fm);
  sheave(V(sx - r, yF, zD + r), 'y', r, 'C', fm).sign = -1;
  sheave(V(lane.A - r, yN, zA - r), 'y', r, 'A', nm);
  sheave(V(lane.B + r, yN, zA - r), 'y', r, 'B', nm).sign = -1;
  sheave(V(lane.D - r, yF, zD - r), 'y', r, 'D', fm);
  sheave(V(lane.C + r, yF, zD - r), 'y', r, 'C', fm).sign = -1;
  for (const k of 'ABCD') sheave(V(lane[k], hY, hZ), 'x', r + 0.02, k, k === 'A' || k === 'B' ? nm : fm);
  // short posts carrying corner sheaves above the caps
  for (const k of 'ABCD') { const p = P[k], ht = (k === 'A' || k === 'B' ? C.pulleyY : pF) - top; add(box(0.1, ht, 0.1, M.yellow, (p.x + corners[k][0]) / 2, top + ht / 2, (p.z + corners[k][1]) / 2)); }
  // roller outriggers along the runs
  function roller(x, y, z, bx, bz) {
    add(box(0.06, y - 0.05 - (by + 0.15), 0.06, M.yellow, bx, (y - 0.05 + by + 0.15) / 2, bz));
    beam(V(bx, y - 0.06, bz), V(x, y - 0.06, z), 0.05, 0.05, M.yellow);
    const c = cyl(0.04, 0.04, 0.14, M.galv, 8); c.rotation.z = Math.PI / 2; c.position.set(x, y - 0.04, z); add(c);
  }
  for (let x = -4.5; x <= 4.5; x += 3) { roller(x, yN, zA, x, P.A.z); roller(x, yF, zD, x, P.A.z); }
  for (let z = 4.5; z <= 12; z += 3.5) { roller(-sx, yF, z, P.D.x, z); roller(sx, yF, z, P.C.x, z); }

  // ---------- machine pillar M, jib and head bracket ----------
  const Mz = C.M.z, Mtop = 5.35;
  brickBox(C.M.size, Mtop - C.groundY, C.M.size, 0, (Mtop + C.groundY) / 2, Mz);
  add(box(1.05, 0.2, 1.05, M.concrete, 0, Mtop + 0.1, Mz));
  add(box(1.3, 0.5, 1.3, M.concrete, 0, C.groundY - 0.2, Mz));
  beam(V(-0.35, 5.68, 2.1), V(-0.35, 5.68, hZ - 0.1), 0.12, 0.25, M.steel);
  beam(V(0.35, 5.68, 2.1), V(0.35, 5.68, hZ - 0.1), 0.12, 0.25, M.steel);
  add(box(1.3, 0.04, 0.9, M.steel, 0, 5.82, 1.55));
  add(box(1.2, 0.08, 0.3, M.steel, 0, 5.82, hZ));
  for (const x of [-0.55, 0.55]) add(box(0.06, hY - 5.82, 0.06, M.yellow, x, (hY + 5.82) / 2, hZ));
  const axleH = cyl(0.025, 0.025, 1.15, M.galv, 8); axleH.rotation.z = Math.PI / 2; axleH.position.set(0, hY, hZ); add(axleH);

  // ---------- stop collars on near ropes ----------
  const stops = {};
  for (const k of 'AB') {
    const [cx, cz] = corners[k];
    const pz = P[k].z, px = P[k].x;
    const bracket = beam(V(px, C.nearStopY + 0.4, pz), V(cx, C.nearStopY + 0.4, cz), 0.08, 0.08, M.yellow);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16), M.yellow);
    ring.rotation.x = Math.PI / 2; ring.position.set(cx, C.nearStopY + 0.4, cz); add(ring);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0x000000 }));
    add(ball);
    stops[k] = { ball, x: cx, z: cz, bracket };
  }

  // ---------- twin-drum double-acting lever winch ----------
  const wz = W.z, wy = W.y;
  add(box(1.9, 0.3, 1.1, M.concrete, -0.1, C.groundY + 0.15, wz));
  for (const x of [-0.62, 0.62]) {
    const f = new THREE.Group();
    const l1 = box(0.06, 0.7, 0.08, M.yellow, 0, 0, 0); l1.position.set(0, -0.15, 0.22); l1.rotation.x = 0.55;
    const l2 = l1.clone(); l2.position.z = -0.22; l2.rotation.x = -0.55;
    f.add(l1, l2, box(0.08, 0.06, 0.7, M.yellow, 0, -0.43, 0));
    f.position.set(x, wy, wz); add(f);
  }
  const shaft = cyl(0.035, 0.035, 1.75, M.galv, 10); shaft.rotation.z = Math.PI / 2; shaft.position.set(-0.03, wy, wz); add(shaft);
  function drum(x0, x1, wrapMat) {
    const g = new THREE.Group(), len = x1 - x0;
    const core = cyl(W.drumR - 0.02, W.drumR - 0.02, len, M.dark, 20); core.rotation.z = Math.PI / 2; g.add(core);
    const wrap = cyl(W.drumR, W.drumR, len - 0.06, wrapMat, 20); wrap.rotation.z = Math.PI / 2; g.add(wrap);
    for (const s of [-1, 1]) {
      const fl = cyl(W.drumR + 0.08, W.drumR + 0.08, 0.025, M.yellow, 24); fl.rotation.z = Math.PI / 2; fl.position.x = s * len / 2; g.add(fl);
      const sp = box(0.03, (W.drumR + 0.07) * 2, 0.04, M.dark, s * (len / 2 + 0.015), 0, 0); g.add(sp);
    }
    g.position.set((x0 + x1) / 2, wy, wz); add(g);
    return { g, wrap };
  }
  const drumNear = drum(-0.55, -0.05, M.near), drumFar = drum(0.05, 0.55, M.far);
  // ratchet wheel + two pawls (double acting)
  const ratchet = new THREE.Group();
  const rw = cyl(0.2, 0.2, 0.05, M.galv, 24); rw.rotation.z = Math.PI / 2; ratchet.add(rw);
  for (let i = 0; i < 16; i++) { const t = box(0.05, 0.06, 0.05, M.galv, 0, 0, 0); const a = i / 16 * Math.PI * 2; t.position.set(0, Math.cos(a) * 0.21, Math.sin(a) * 0.21); t.rotation.x = -a; ratchet.add(t); }
  ratchet.position.set(-0.7, wy, wz); add(ratchet);
  const pawls = [0.3, -0.3].map((zz) => { const p = new THREE.Group(); const b = box(0.04, 0.04, 0.2, M.red, 0, 0, -Math.sign(zz) * 0.1); p.add(b); p.position.set(-0.7, wy + 0.23, wz + zz); add(p); return p; });
  // brake drum + band on the right
  const brake = cyl(0.17, 0.17, 0.1, M.dark, 24); brake.rotation.z = Math.PI / 2; brake.position.set(0.72, wy, wz); add(brake);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 28), M.galv); band.rotation.y = Math.PI / 2; band.position.set(0.72, wy, wz); add(band);
  // pump lever (pivots on the shaft, swings toward the operator)
  const lever = new THREE.Group();
  const arm = cyl(0.03, 0.035, W.lever, M.yellow, 8); arm.position.y = W.lever / 2; lever.add(arm);
  const grip = cyl(0.025, 0.025, 0.42, M.dark, 8); grip.rotation.z = Math.PI / 2; grip.position.set(0.2, W.lever, 0); lever.add(grip);
  lever.position.set(W.leverX, wy, wz); add(lever);
  // release lever (lifts both pawls and controls the band brake)
  const release = new THREE.Group();
  const ra = cyl(0.022, 0.025, 0.8, M.red, 8); ra.position.y = 0.4; release.add(ra);
  const rk = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), M.red); rk.position.y = 0.82; release.add(rk);
  release.position.set(-0.98, wy - 0.15, wz); add(release);
  add(box(0.06, 0.06, 0.5, M.galv, -0.98, wy - 0.15, wz));

  // ---------- snap-lift counterweight ----------
  const CW = C.cw, wire = new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.6, roughness: 0.4 });
  M.wire = wire;
  const shaft2 = cyl(0.035, 0.035, 0.75, M.galv, 10); shaft2.rotation.z = Math.PI / 2; shaft2.position.set(1.1, wy, wz); add(shaft2);
  add(box(0.5, 0.25, 1.1, M.concrete, 1.15, C.groundY + 0.125, wz));
  { const f = new THREE.Group(); const l1 = box(0.06, 0.55, 0.08, M.yellow, 0, -0.2, 0.15); l1.rotation.x = 0.5; const l2 = l1.clone(); l2.position.z = -0.15; l2.rotation.x = -0.5; f.add(l1, l2); f.position.set(1.33, wy, wz); add(f); }
  const snapDrum = drum(0.86, 1.24, wire);                       // same radius as the net drums
  const gearRing = cyl(0.35, 0.35, 0.03, M.yellow, 32); gearRing.rotation.z = Math.PI / 2; snapDrum.g.add(gearRing); gearRing.position.x = 0.21;
  const clutch = cyl(0.07, 0.07, 0.08, M.red, 16); clutch.rotation.z = Math.PI / 2; clutch.position.set(0.8, wy, wz); add(clutch);
  // charging crank on a countershaft above the snap drum (12:1 to the drum)
  const crankAxle = V(1.45, wy + 0.42, wz);
  add(box(0.06, 0.5, 0.06, M.yellow, 1.38, wy + 0.17, wz));
  const crank = new THREE.Group();
  const pin = cyl(0.07, 0.07, 0.05, M.dark, 12); pin.rotation.z = Math.PI / 2; pin.position.x = -0.12; crank.add(pin);
  const carm = box(0.04, CW.crankR, 0.05, M.yellow, 0.02, CW.crankR / 2, 0); crank.add(carm);
  const chand = cyl(0.022, 0.022, 0.16, M.dark, 8); chand.rotation.z = Math.PI / 2; chand.position.set(0.1, CW.crankR, 0); crank.add(chand);
  crank.position.copy(crankAxle); add(crank);
  // guide tower, top sheave, rubber buffer and the concrete cage
  const sz = wz + W.drumR - CW.sheaveR;                          // sheave centre z: rope leaves the drum front vertically
  for (const x of [0.72, 1.38]) for (const z of [CW.z - 0.25, sz + 0.4]) add(box(0.06, CW.sheaveY + 0.1 - C.groundY, 0.06, M.steel, x, (CW.sheaveY + 0.1 + C.groundY) / 2, z));
  for (const x of [0.72, 1.38]) beam(V(x, CW.sheaveY + 0.1, CW.z - 0.25), V(x, CW.sheaveY + 0.1, sz + 0.4), 0.07, 0.1, M.steel);
  const ax = cyl(0.03, 0.03, 0.66, M.galv, 8); ax.rotation.z = Math.PI / 2; ax.position.set(CW.x, CW.sheaveY, sz); add(ax);
  const cwSheave = sheave(V(CW.x, CW.sheaveY, sz), 'x', CW.sheaveR, 'CW', wire);
  add(box(0.56, CW.restY - C.groundY, 0.46, new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 1 }), CW.x, (CW.restY + C.groundY) / 2, CW.z));
  const cage = new THREE.Group();
  const blk = box(0.48, CW.cageH, 0.38, M.concrete, 0, CW.cageH / 2, 0); cage.add(blk);
  for (const y of [0.05, CW.cageH - 0.05]) cage.add(box(0.52, 0.05, 0.42, M.steel, 0, y, 0));
  cage.add(box(0.04, 0.25, 0.04, M.steel, 0, CW.cageH + 0.12, 0));
  cage.position.set(CW.x, CW.restY, CW.z); add(cage);
  // trip lever (green) beside the release lever, rod linkage to the snap-drum clutch
  const trip = new THREE.Group();
  const ta = cyl(0.022, 0.025, 0.7, new THREE.MeshStandardMaterial({ color: 0x2fa84f, roughness: 0.5 }), 8); ta.position.y = 0.35; trip.add(ta);
  const tk = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), ta.material); tk.position.y = 0.72; trip.add(tk);
  trip.position.set(-1.12, wy - 0.2, wz); add(trip);
  beam(V(-1.12, wy - 0.22, wz - 0.34), V(0.8, wy - 0.22, wz - 0.34), 0.025, 0.025, M.galv);
  S_cw = { cage, cwSheave, snapDrum, crank, trip, clutch, sheaveZ: sz };

  // ---------- catch deck, basket, chute ----------
  const D = C.deck;
  add(box(D.x1 - D.x0, 0.15, D.z1 - D.z0, M.concrete, 0, C.groundY - 0.075, (D.z0 + D.z1) / 2));
  for (const x of [D.x0, D.x1]) {
    beam(V(x, C.groundY + 0.95, D.z0 - 0.3), V(x, C.groundY + 0.95, D.z1), 0.04, 0.04, M.galv);
    for (const z of [D.z0, D.z1]) add(box(0.04, 0.95, 0.04, M.galv, x, C.groundY + 0.475, z));
  }
  const weave = new THREE.CanvasTexture((() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#9a7a45'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#6e5228'; x.lineWidth = 3; for (let i = 0; i < 64; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); x.beginPath(); x.moveTo(0, i + 4); x.lineTo(64, i + 4); x.stroke(); } return c; })());
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(6, 2); weave.encoding = THREE.sRGBEncoding;
  const B = C.basket;
  const basket = new THREE.Group();
  const bw = new THREE.Mesh(new THREE.CylinderGeometry(B.r, B.r * 0.8, B.h, 24, 1, true), new THREE.MeshStandardMaterial({ map: weave, side: THREE.DoubleSide, roughness: 0.9 }));
  bw.position.y = B.h / 2; basket.add(bw);
  const bb = cyl(B.r * 0.8, B.r * 0.8, 0.02, M.wood, 24); bb.position.y = 0.01; basket.add(bb);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(B.r, 0.025, 6, 24), M.wood); brim.rotation.x = Math.PI / 2; brim.position.y = B.h; basket.add(brim);
  basket.position.set(B.x, C.groundY, B.z); add(basket);
  const chute = box(0.5, 0.03, 1, M.galv, 0, 0, 0); chute.visible = false; add(chute);

  // ---------- operator ----------
  function human() {
    const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0xa8714a, roughness: 0.8 });
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2b7bbd, roughness: 0.8 }), pants = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.9 });
    const legs = [-0.1, 0.1].map(x => { const l = new THREE.Group(); const m = cyl(0.07, 0.06, 0.9, pants, 8); m.position.y = -0.45; l.add(m); l.position.set(x, 0.92, 0); g.add(l); return l; });
    const torso = new THREE.Group(); torso.position.y = 0.92; g.add(torso);
    const body = box(0.38, 0.58, 0.22, shirt, 0, 0.29, 0); torso.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), skin); head.position.y = 0.74; torso.add(head);
    const hat = cyl(0.02, 0.26, 0.12, new THREE.MeshStandardMaterial({ color: 0xd9c48f, roughness: 0.9 }), 16); hat.position.y = 0.86; torso.add(hat);
    const arms = [0, 1].map(() => { const a = cyl(0.045, 0.04, 1, shirt, 8); scene.add(shadow(a)); return a; });
    return { g: add(g), legs, torso, arms, shoulders: [V(-0.2, 0.5, 0), V(0.2, 0.5, 0)] };
  }
  const op = human();

  PN.struct = { cw: S_cw, sheaves, pillars, corners, stops, drumNear, drumFar, ratchet, pawls, lever, release, basket, chute, op, lane,
    labelPts: {
      'Pillar A': V(P.A.x, top + 0.9, P.A.z), 'Pillar B': V(P.B.x, top + 0.9, P.B.z), 'Pillar C': V(P.C.x, top + 0.9, P.C.z), 'Pillar D': V(P.D.x, top + 0.9, P.D.z),
      'Machine pillar M + head sheaves': V(0, hY + 0.5, hZ), 'Junction sheaves J': V(0, yF + 0.4, 1.7),
      'Twin-drum lever winch': V(0.6, wy + 0.6, wz), 'Catch deck + basket': V(-1.9, C.groundY + 0.5, 0.6),
      'Stop collar (near ropes)': V(P.B.x - 0.4, C.nearStopY + 0.75, P.B.z + 0.5), 'Steel tie beam': V(-6.45, by + 0.5, 8),
      'Traditional 3 × 3 m bamboo net': PN.world.tradPos,
      'Snap-lift counterweight 300 kg': V(C.cw.x, C.cw.sheaveY + 0.6, C.cw.z)
    }
  };
})(window.PN);
