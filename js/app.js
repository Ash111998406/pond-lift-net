// Four-key phone controls, automatic feeding and collecting, operator animation, status chip and the main loop.
(function (PN) {
  const C = PN.C, Wd = PN.world, S = PN.struct, rig = PN.rig, F = PN.fish, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const $ = (id) => document.getElementById(id);
  const speed = 1;
  let input = 'idle', latched = null, wantSnap = false;

  // ---------- toast ----------
  let toastT = 0;
  function toast(msg, secs) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); toastT = secs || 3.6; }

  // ---------- four keys ----------
  // Pull, Release and Snap fix run while held. A quick tap latches the key on until its job is done or the key is tapped again.
  const holdBtn = { lift: $('lift'), lower: $('lower'), charge: $('charge') };
  const done = { lift: () => rig.sF >= C.sMax - 1e-3, lower: () => rig.sF <= 0, charge: () => rig.cwY >= C.cw.drop - 1e-3 };
  const latchMsg = { lift: 'Pumping the lever. Tap Pull again to stop.', lower: 'Lowering on the band brake. Tap Release again to stop.', charge: 'Cranking the counterweight up. Tap Snap fix again to stop.' };
  const doneMsg = { lift: 'The net is fully up. Tap Release to lower it.', lower: 'The net is already down on the bed.', charge: 'The counterweight is already up. Tap Snap release when fish are over the net.' };
  function setInput(m) { input = m; for (const k in holdBtn) holdBtn[k].classList.toggle('on', k === m); }
  function unlatch() { if (latched) holdBtn[latched].classList.remove('latched'); latched = null; }
  let downAt = 0, downKey = null;
  for (const k in holdBtn) {
    const b = holdBtn[k];
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const was = latched; unlatch(); downKey = null;
      if (was === k) { setInput('idle'); return; }
      if (done[k]()) { setInput('idle'); toast(doneMsg[k]); return; }
      downAt = performance.now(); downKey = k; setInput(k);
      try { b.setPointerCapture(e.pointerId); } catch (_) { }
    });
    b.addEventListener('pointerup', () => {
      if (downKey !== k) return;
      downKey = null;
      if (performance.now() - downAt < 280) { latched = k; b.classList.add('latched'); toast(latchMsg[k]); }
      else setInput('idle');
    });
    b.addEventListener('pointercancel', () => { if (downKey === k) { downKey = null; setInput('idle'); } });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function snap() {
    const r = rig.canFire();
    if (r) { toast(r); return; }
    unlatch(); setInput('idle'); wantSnap = true;
  }
  $('snap').addEventListener('click', snap);
  $('snap').addEventListener('contextmenu', (e) => e.preventDefault());

  const keys = { KeyW: 'lift', ArrowUp: 'lift', Space: 'lift', KeyS: 'lower', ArrowDown: 'lower', KeyR: 'charge' };
  addEventListener('keydown', (e) => {
    if (keys[e.code]) { e.preventDefault(); if (!e.repeat) { unlatch(); setInput(keys[e.code]); } }
    else if (e.code === 'KeyX') snap();
  });
  addEventListener('keyup', (e) => { if (keys[e.code] && input === keys[e.code] && !latched) setInput('idle'); });
  addEventListener('blur', () => { if (!latched) setInput('idle'); });

  // ---------- feed pellets (thrown automatically each time the net is set) ----------
  const pellets = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshStandardMaterial({ color: 0xc89a4a, transparent: true }), 60);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) { m4.makeTranslation(PN.lerp(-4, 4, PN.rand()), 0.02, PN.lerp(4, 11, PN.rand())); pellets.setMatrixAt(i, m4); }
  Wd.scene.add(pellets);

  // ---------- operator: three stations (lever winch, charging crank, catch deck) ----------
  const op = S.op, gy = C.groundY;
  const ST = { winch: { p: V(C.operator.x, gy, C.operator.z), face: 0 }, crank: { p: V(2.05, gy, C.winch.z), face: -Math.PI / 2 }, deck: { p: V(-0.55, gy, 0.45), face: 0 } };
  const via = { crank: [V(2.05, gy, C.operator.z)], deck: [V(-1.6, gy, -3.6), V(-1.6, gy, -0.25)] };
  const opS = { at: 'winch', pos: ST.winch.p.clone(), path: null, to: null, walk: 0, timer: 0 };
  op.g.position.copy(opS.pos);
  function goTo(name) {
    if (opS.path || opS.at === name) return;
    const back = opS.at === 'winch' ? [] : via[opS.at].slice().reverse().concat([ST.winch.p]);
    const fwd = name === 'winch' ? [] : via[name].concat([ST[name].p]);
    opS.path = back.concat(fwd); opS.to = name; opS.at = null;
  }
  function setArm(arm, from, to) {
    const d = to.clone().sub(from), len = Math.min(d.length(), 0.68);
    d.setLength(len);
    arm.position.copy(from).addScaledVector(d, 0.5);
    arm.scale.set(1, len, 1);
    arm.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  }
  function collect() {
    if (opS.path || opS.at === 'deck') return;
    if (rig.sF < C.sMax - 0.01) return;
    goTo('deck');
  }
  function updateOperator(dt) {
    const g = op.g;
    if (opS.path) {
      const tgt = opS.path[0], d = tgt.clone().sub(opS.pos); d.y = 0;
      const step = 1.4 * dt;
      if (d.length() <= step) {
        opS.pos.copy(tgt); opS.path.shift();
        if (!opS.path.length) {
          opS.path = null; opS.at = opS.to; opS.timer = 0;
          if (opS.at === 'deck') { const n = F.collect(); toast(n ? `${n} fish into the basket (${F.harvestedKg.toFixed(1)} kg caught so far). Tap Release to set the net again.` : 'The pocket is empty this time. Tap Release to set the net again.', 5); }
        }
      } else { opS.pos.addScaledVector(d.normalize(), step); g.rotation.y = Math.atan2(d.x, d.z); }
      opS.walk += dt * 9;
    } else {
      g.rotation.y = ST[opS.at].face; opS.walk = 0;
      if (opS.at === 'deck') { opS.timer += dt; if (opS.timer > 2.6) goTo('winch'); }
    }
    g.position.copy(opS.pos);
    const walking = !!opS.path;
    op.legs[0].rotation.x = walking ? Math.sin(opS.walk) * 0.5 : 0;
    op.legs[1].rotation.x = walking ? -Math.sin(opS.walk) * 0.5 : 0;
    const L = C.winch.lever, phi = C.winch.rest + 0.5 * C.winch.strokeRad * Math.sin(rig.phase);
    op.torso.rotation.x = opS.at === 'winch' ? 0.12 + 0.28 * (1 - (phi - C.winch.rest + 0.5 * C.winch.strokeRad) / C.winch.strokeRad)
      : opS.at === 'deck' ? 0.35 : opS.at === 'crank' ? 0.2 + 0.1 * Math.sin(rig.crankA) : 0.05;
    g.updateMatrixWorld(true);
    const sh = op.shoulders.map(s => op.torso.localToWorld(s.clone()));
    let hands;
    if (opS.at === 'winch') {
      [S.lever, S.release, S.cw.trip].forEach(o => o.updateMatrixWorld(true));
      const gripL = S.lever.localToWorld(V(0.03, L, 0)), gripR = S.lever.localToWorld(V(0.38, L, 0));
      hands = rig.mode === 'lower' ? [S.release.localToWorld(V(0, 0.82, 0)), gripR]
        : rig.snapping ? [S.cw.trip.localToWorld(V(0, 0.72, 0)), gripR] : [gripL, gripR];
    } else if (opS.at === 'crank') {
      S.cw.crank.updateMatrixWorld(true);
      const hnd = S.cw.crank.localToWorld(V(0.1, C.cw.crankR, 0));
      hands = [hnd, hnd.clone().add(V(0.05, 0, 0))];
    } else if (opS.at === 'deck') {
      const pk = rig.pocketPos.clone(); pk.y -= 0.3;
      hands = [pk.clone().add(V(-0.1, 0, 0)), pk.clone().add(V(0.1, 0, 0))];
    } else hands = sh.map((s) => s.clone().add(V(0, -0.6, 0)));
    setArm(op.arms[0], sh[0], hands[0]); setArm(op.arms[1], sh[1], hands[1]);
    S.chute.visible = opS.at === 'deck';
    if (S.chute.visible) {
      const a = rig.pocketPos.clone().add(V(0, -0.45, 0)), b = V(C.basket.x, gy + C.basket.h + 0.05, C.basket.z);
      S.chute.position.copy(a).add(b).multiplyScalar(0.5); S.chute.scale.z = a.distanceTo(b); S.chute.lookAt(b);
    }
  }

  // ---------- jobs that no longer need a key ----------
  // After a full lift the operator empties the pocket into the basket; each time the net is set, feed is thrown over it.
  let fullT = -1, wasSet = true, wasCharged = true, shownClear = 0;
  function autoJobs(dt) {
    if (rig.sF >= C.sMax - 1e-3) {
      if (fullT < 0) { fullT = 0; toast('Full lift: the fish slide into the pocket. The operator empties it into the basket.'); }
      else if (fullT < 99) { fullT += dt; if (fullT > 2.2 && opS.at === 'winch' && !opS.path && input !== 'lower') { fullT = 99; collect(); } }
    } else if (rig.sF < C.sMax - 0.1) fullT = -1;
    const set = rig.sF <= 0.01;
    if (set && !wasSet) { F.bait = 60; toast('Net set on the bed. Feed thrown: fish gather over it while it soaks.'); }
    wasSet = set;
    const charged = rig.cwY >= C.cw.drop - 1e-3;
    if (charged && !wasCharged) toast('Counterweight up and locked. Tap Snap release when fish are over the net.');
    wasCharged = charged;
    if (rig.liftOn && F.recorded === rig.liftId && shownClear !== rig.liftId) {
      shownClear = rig.liftId;
      const e = F.lastEsc[rig.method], got = e && e.of ? `, ${e.esc} of ${e.of} fish got away` : '';
      toast(rig.method === 'snap' ? `Edges out of the water in ${rig.clearT.toFixed(1)} s${got}. Now Pull to lift the rest.`
        : `Edges out of the water after ${rig.clearT.toFixed(1)} s of pumping${got}. Snap release is faster.`, 5);
    }
  }

  // ---------- camera: frame the rig for the screen shape ----------
  function frameView() {
    const a = innerWidth / innerHeight;
    if (a < 0.8) { Wd.camera.position.set(2.6, 23, -19); Wd.controls.target.set(0, -0.6, 5.4); }
    else if (a < 1.3) { Wd.camera.position.set(14, 14, -18); Wd.controls.target.set(-0.5, 1, 5); }
    else { Wd.camera.position.set(17, 12.5, -15); Wd.controls.target.set(-1, 1.5, 5.5); }
    Wd.controls.update();
  }
  frameView();
  function view(p, t) { Wd.camera.position.copy(p); Wd.controls.target.copy(t); Wd.controls.update(); }

  // ---------- status chip ----------
  let fSm = 0, hudT = 0;
  const stageCol = (s) => /Snap/.test(s) ? '#b48cff' : /Charging/.test(s) ? '#8fb0e8' : /Full/.test(s) ? '#5fd38a' : /Stage 2/.test(s) ? '#3fa7ff' : /Stage 1/.test(s) ? '#ffb347' : /Lower/.test(s) ? '#ff7a6e' : '#7d8f87';
  function updateHud(dt) {
    const Lo = rig.loads, cw = C.cw;
    fSm = PN.lerp(fSm, Lo.opLift, Math.min(1, dt * 4));
    hudT -= dt; if (hudT > 0) return; hudT = 0.12;
    const cranking = opS.at === 'crank' && rig.mode === 'charge' && rig.cwY < cw.drop;
    $('force').textContent = rig.snapping ? 'hands off' : `${((cranking ? cw.crankForce : rig.mode === 'lower' ? 25 : fSm) / C.g).toFixed(1)} kgf`;
    $('fbask').textContent = `${F.harvested} fish` + (F.harvested ? `, ${F.harvestedKg.toFixed(1)} kg` : '');
    const stg = rig.stage();
    $('stageTxt').textContent = stg;
    $('stage').firstElementChild.style.background = stageCol(stg);
    $('charge').querySelector('.fill').style.width = (rig.cwY / cw.drop * 100).toFixed(1) + '%';
    $('snap').classList.toggle('wait', !!rig.canFire());
    $('snap').classList.toggle('on', rig.snapping);
  }

  // ---------- main loop ----------
  toast('Tap or hold Pull to lift the net. For a fast lift: Snap fix, then Snap release.', 6);
  let last = performance.now(), time = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
    if (latched && done[latched]()) { unlatch(); setInput('idle'); }
    const need = input === 'charge' ? 'crank' : (input === 'lift' || input === 'lower' || wantSnap) ? 'winch' : null;
    if (need && !opS.path && opS.at !== need && opS.at !== 'deck') goTo(need);
    rig.mode = need && opS.at === need && !rig.snapping ? input : 'idle';
    if (wantSnap && opS.at === 'winch') {
      wantSnap = false;
      const r = rig.fire();
      toast(r || 'Trip pulled: the 300 kg counterweight drops 1.8 m and snaps the net up through the water.');
    }
    autoJobs(dt);
    rig.update(dt, speed);
    F.update(dt * speed);
    updateOperator(dt);
    Wd.updateWater(time);
    Wd.controls.update();
    const cp = Wd.camera.position, under = cp.y < 0 && cp.x > C.pond.x0 && cp.x < C.pond.x1 && cp.z > C.pond.z0 && cp.z < C.pond.z1;
    const fg = under ? Wd.waterFog : Wd.airFog;
    Wd.scene.fog.color.copy(fg.color); Wd.scene.fog.near = fg.near; Wd.scene.fog.far = fg.far;
    pellets.visible = F.bait > 0 && rig.sF < 0.5; pellets.material.opacity = Math.min(1, F.bait / 10);
    updateHud(dt);
    toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show');
    Wd.renderer.render(Wd.scene, Wd.camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  PN.app = { toast, collect, snap, view, frameView, setInput, goTo, opS, autoJobs, updateHud };
})(window.PN);
