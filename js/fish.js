// Fish: swim, get trapped above the rising net, slide down the tilted net, go into the basket.
(function (PN) {
  const C = PN.C, scene = PN.world.scene, rig = PN.rig, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const P = C.pond, N = C.net;
  const kinds = [
    { name: 'Catla', color: 0x6f7c80, fin: 0x4a5558, kg: 1.3, s: 1.15 },
    { name: 'Rohu', color: 0xa3aeb0, fin: 0xc0574a, kg: 0.95, s: 1.0 },
    { name: 'Mrigal', color: 0xb9ad8f, fin: 0x9b7f55, kg: 0.75, s: 0.92 },
    { name: 'Tilapia', color: 0x5f6e5c, fin: 0x3f4a3c, kg: 0.45, s: 0.75 }
  ];
  const bodyG = new THREE.SphereGeometry(1, 12, 8); bodyG.scale(0.2, 0.075, 0.055);
  const tailG = new THREE.ConeGeometry(0.07, 0.13, 4); tailG.rotateZ(Math.PI / 2); tailG.scale(1, 1, 0.25);
  const finG = new THREE.ConeGeometry(0.04, 0.08, 3); finG.scale(1, 1, 0.2);
  const eyeG = new THREE.SphereGeometry(0.014, 6, 4), eyeM = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const mats = kinds.map(k => [new THREE.MeshStandardMaterial({ color: k.color, metalness: 0.45, roughness: 0.35 }), new THREE.MeshStandardMaterial({ color: k.fin, roughness: 0.6 })]);

  const fish = [];
  function makeFish() {
    const ki = Math.floor(PN.rand() * kinds.length), k = kinds[ki];
    const g = new THREE.Group(); g.rotation.order = 'YXZ';
    const body = new THREE.Mesh(bodyG, mats[ki][0]);
    const tailPivot = new THREE.Group(); tailPivot.position.x = -0.17;
    const tail = new THREE.Mesh(tailG, mats[ki][1]); tail.position.x = -0.06; tailPivot.add(tail);
    const fin = new THREE.Mesh(finG, mats[ki][1]); fin.position.set(0.01, 0.075, 0);
    for (const z of [-0.035, 0.035]) { const e = new THREE.Mesh(eyeG, eyeM); e.position.set(0.15, 0.02, z); g.add(e); }
    g.add(body, tailPivot, fin);
    const sc = k.s * (0.85 + PN.rand() * 0.3);
    g.scale.setScalar(sc * 1.25);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    return { g, tailPivot, kind: k.name, mass: +(k.kg * sc * sc).toFixed(2), p: V(0, 0, 0), vel: V(0, 0, 0), state: 'swim', side: 0,
      yaw: 0, wig: PN.rand() * 6, hop: 0, hopV: 0, nextHop: 1, tDepth: -1, offs: V((PN.rand() - 0.5) * 8, 0, (PN.rand() - 0.5) * 8), t: 0, delay: 0 };
  }
  function place(f, overNet) {
    if (overNet) f.p.set(PN.lerp(N.x0 + 1.5, N.x1 - 1.5, PN.rand()), PN.lerp(-1.4, -0.4, PN.rand()), PN.lerp(N.z0 + 1.5, N.z1 - 1.5, PN.rand()));
    else f.p.set(PN.lerp(P.x0 + 1, P.x1 - 1, PN.rand()), PN.lerp(C.bedY + 0.3, -0.3, PN.rand()), PN.lerp(15, P.z1 - 1, PN.rand()));
    const a = PN.rand() * Math.PI * 2; f.vel.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
    f.state = 'swim'; f.side = 0; f.g.visible = true; f.tDepth = PN.lerp(C.bedY + 0.4, -0.3, PN.rand());
  }
  for (let i = 0; i < C.fishCount; i++) { const f = makeFish(); place(f, i < 40); fish.push(f); }

  const F = PN.fish = { list: fish, withFish: true, bait: 60, harvested: 0, harvestedKg: 0, basketN: 0, spawnT: 0 };
  const baitPt = V(0, -0.9, (N.z0 + N.z1) / 2);

  function swim(f, dt) {
    const p = f.p, v = f.vel;
    // steering
    const desired = V(v.x, 0, v.z);
    const ang = (PN.rand() - 0.5) * 2.2 * dt;
    desired.applyAxisAngle(V(0, 1, 0), ang);
    if (F.withFish && F.bait > 0) {
      const tx = baitPt.x + f.offs.x - p.x, tz = baitPt.z + f.offs.z - p.z, d = Math.hypot(tx, tz);
      if (d > 0.8) desired.add(V(tx / d, 0, tz / d).multiplyScalar(0.9 * dt * 3));
    }
    if (!F.withFish) {   // keep away from the net area
      const cx = PN.clamp(p.x, N.x0 - 1.5, N.x1 + 1.5), cz = PN.clamp(p.z, N.z0 - 1.5, N.z1 + 1.5);
      if (cx === p.x && cz === p.z) { const ox = p.x, oz = p.z - (N.z0 + N.z1) / 2 - 4, d = Math.hypot(ox, oz) || 1; desired.add(V(ox / d, 0, oz / d).multiplyScalar(dt * 6)); }
    }
    if (p.x < P.x0 + 1) desired.x += dt * 3; if (p.x > P.x1 - 1) desired.x -= dt * 3;
    if (p.z < P.z0 + 0.8) desired.z += dt * 3; if (p.z > P.z1 - 1) desired.z -= dt * 3;
    // a fish above the rising net notices it after a delay, then bolts for the nearest edge near the surface
    const overNet = f.side === 1 && rig.inside(p.x, p.z, 0);
    if (!rig.liftOn) f.alarm = null;
    else if (overNet && rig.rising && f.alarm == null) f.alarm = PN.rand() < C.fishNotice ? PN.lerp(C.fishReact[0], C.fishReact[1], PN.rand()) : 1e9;
    let sp = 0.42 + 0.15 * Math.sin(f.wig * 0.3), fleeing = false;
    if (f.alarm != null && overNet) {
      f.alarm -= dt;
      if (f.alarm <= 0) {
        const dl = p.x - N.x0, dr = N.x1 - p.x, dn = p.z - N.z0, df = N.z1 - p.z, m = Math.min(dl, dr, dn, df);
        desired.set(m === dl ? -1 : m === dr ? 1 : 0, 0, m === dn ? -1 : m === df ? 1 : 0);
        sp = C.fishFlee; f.tDepth = -0.3; fleeing = true;
      }
    }
    desired.setLength(sp);
    v.x = desired.x; v.z = desired.z;
    if (!fleeing && PN.rand() < dt * 0.3) f.tDepth = PN.lerp(C.bedY + 0.4, -0.3, PN.rand());
    v.y = PN.clamp((f.tDepth - p.y) * (fleeing ? 2 : 0.8), fleeing ? -0.5 : -0.25, fleeing ? 0.5 : 0.25);
    const next = p.clone().addScaledVector(v, dt);
    // net interaction
    const inNow = rig.inside(p.x, p.z, 0), inNext = rig.inside(next.x, next.z, 0);
    if (inNow && !inNext && f.side === 1) {
      const ey = rig.netY(PN.clamp(next.x, N.x0 + 0.01, N.x1 - 0.01), PN.clamp(next.z, N.z0 + 0.01, N.z1 - 0.01));
      if (p.y < ey + 0.08) {       // net edge is above the fish: blocked, turn back
        if (next.x <= N.x0 || next.x >= N.x1) v.x = -v.x;
        if (next.z <= N.z0 || next.z >= N.z1) v.z = -v.z;
        next.copy(p);
      } else if (rig.liftOn && f.startLift === rig.liftId && f.escId !== rig.liftId) { f.escId = rig.liftId; F.escaped++; f.alarm = null; }
    }
    p.copy(next);
    p.x = PN.clamp(p.x, P.x0 + 0.3, P.x1 - 0.3); p.z = PN.clamp(p.z, P.z0 + 0.3, P.z1 - 0.3);
    p.y = PN.clamp(p.y, C.bedY + 0.15, C.waterY - 0.12);
    if (rig.inside(p.x, p.z, 0)) {
      const ny = rig.netY(p.x, p.z);
      if (!f.side) f.side = p.y > ny ? 1 : -1;
      if (f.side === 1) {
        if (ny + 0.12 > C.waterY - 0.12) { f.state = 'stranded'; f.vel.set(0, 0, 0); f.hop = 0; return; }
        p.y = Math.max(p.y, ny + 0.12);
      } else {
        if (ny - 0.12 < C.bedY + 0.15) f.side = 1; else p.y = Math.min(p.y, ny - 0.12);
      }
    } else f.side = 0;
    f.yaw = Math.atan2(-v.z, v.x);
    f.g.position.copy(p);
    f.g.rotation.set(0, f.yaw, v.y * 0.8);
    f.tailPivot.rotation.y = Math.sin(f.wig * 9) * 0.45;
  }

  function stranded(f, dt) {
    const p = f.p, h = 0.12;
    const gx = (rig.netY(PN.clamp(p.x + h, N.x0, N.x1), p.z) - rig.netY(PN.clamp(p.x - h, N.x0, N.x1), p.z)) / (2 * h);
    const gz = (rig.netY(p.x, PN.clamp(p.z + h, N.z0, N.z1)) - rig.netY(p.x, PN.clamp(p.z - h, N.z0, N.z1))) / (2 * h);
    f.vel.x += -gx * C.g * 0.55 * dt; f.vel.z += -gz * C.g * 0.55 * dt;
    const damp = Math.exp(-2.2 * dt); f.vel.x *= damp; f.vel.z *= damp;
    f.nextHop -= dt;
    if (f.nextHop < 0) { f.hopV = 1 + PN.rand() * 0.9; f.nextHop = 0.6 + PN.rand() * 1.6; f.vel.x += (PN.rand() - 0.5) * 0.6; f.vel.z += (PN.rand() - 0.5) * 0.6; }
    f.hop = Math.max(0, f.hop + f.hopV * dt); f.hopV -= C.g * dt; if (f.hop === 0) f.hopV = 0;
    p.x = PN.clamp(p.x + f.vel.x * dt, N.x0 + 0.25, N.x1 - 0.25);
    p.z = PN.clamp(p.z + f.vel.z * dt, N.z0 + 0.25, N.z1 - 0.25);
    const ny = rig.netY(p.x, p.z);
    p.y = ny + 0.05;
    if (ny < C.waterY - 0.25) { f.state = 'swim'; f.side = 1; p.y = ny + 0.14; return; }
    f.g.position.set(p.x, p.y + f.hop, p.z);
    f.g.rotation.set(Math.PI / 2 + Math.sin(f.wig * 14) * (f.hop > 0 ? 0.6 : 0.08), f.yaw, 0);
    f.tailPivot.rotation.y = Math.sin(f.wig * 20) * (f.hop > 0 ? 0.7 : 0.15);
  }

  const B = C.basket;
  function slot(k) {
    const layer = Math.floor(k / 9), a = k * 2.4, rr = 0.06 + 0.24 * Math.sqrt((k % 9) / 9);
    return V(B.x + Math.cos(a) * rr, C.groundY + 0.06 + layer * 0.07, B.z + Math.sin(a) * rr);
  }
  function toBasket(f, dt) {
    f.t += dt;
    const s = PN.clamp((f.t - f.delay) / 0.9, 0, 1);
    if (s <= 0) return;
    const a = f.from, b = f.to, c = V((a.x + b.x) / 2, Math.max(a.y, b.y) + 0.5, (a.z + b.z) / 2);
    const q = (x, y, z) => (1 - s) * (1 - s) * x + 2 * (1 - s) * s * y + s * s * z;
    f.g.position.set(q(a.x, c.x, b.x), q(a.y, c.y, b.y), q(a.z, c.z, b.z));
    f.g.rotation.set(Math.PI / 2, f.yaw + s * 3, 0);
    if (s >= 1) { f.state = 'basket'; f.p.copy(b); }
  }

  F.collect = () => {
    const pk = rig.pocketPos;
    const ready = fish.filter(f => f.state === 'stranded' && Math.hypot(f.p.x - pk.x, f.p.z - pk.z) < 2.6);
    let i = 0;
    for (const f of ready) {
      if (F.basketN >= 54) { const old = fish.find(o => o.state === 'basket'); if (old) { old.state = 'gone'; old.g.visible = false; F.basketN--; } }
      f.state = 'toBasket'; f.t = 0; f.delay = i++ * 0.07; f.from = f.g.position.clone(); f.to = slot(F.basketN++);
      F.harvested++; F.harvestedKg += f.mass;
    }
    return ready.length;
  };
  F.setWithFish = (on) => {
    F.withFish = on;
    if (!on) for (const f of fish) if (f.state === 'stranded' || (f.state === 'swim' && f.side === 1)) { place(f, false); }
    if (on) F.bait = 60;
  };
  F.escaped = 0; F.overAtStart = 0; F.liftId = 0; F.recorded = 0; F.lastEsc = {};
  F.update = (dt) => {
    F.bait = Math.max(0, F.bait - dt);
    if (rig.liftId !== F.liftId) {
      F.liftId = rig.liftId; F.escaped = 0;
      const over = fish.filter(f => f.state === 'swim' && f.side === 1 && rig.inside(f.p.x, f.p.z, 0));
      over.forEach(f => { f.startLift = rig.liftId; });
      F.overAtStart = over.length;
    }
    if (rig.clearT !== null && F.recorded !== rig.liftId && rig.liftOn) { F.recorded = rig.liftId; F.lastEsc[rig.method] = { esc: F.escaped, of: F.overAtStart, t: rig.clearT }; }
    let kg = 0, onNet = 0, pond = 0, trapped = 0;
    for (const f of fish) {
      f.wig += dt;
      if (f.state === 'swim') { swim(f, dt); pond++; if (f.side === 1 && rig.inside(f.p.x, f.p.z, 0)) trapped++; }
      else if (f.state === 'stranded') { stranded(f, dt); kg += f.mass; onNet++; }
      else if (f.state === 'toBasket') toBasket(f, dt);
    }
    rig.fishKg = kg;
    F.onNet = onNet; F.kgOnNet = kg; F.inPond = pond; F.trapped = trapped;
    // restock: new fish drift in from the far end while the net is set
    F.spawnT -= dt;
    if (rig.sF < 0.05 && pond < C.fishCount * 0.6 && F.spawnT < 0) {
      let f = fish.find(o => o.state === 'gone');
      if (!f && fish.length < 150) { f = makeFish(); fish.push(f); }
      if (f) { place(f, false); f.p.z = P.z1 - 1; F.spawnT = 1.2; }
    }
  };
})(window.PN);
