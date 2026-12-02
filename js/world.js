// Renderer, scene, terrain, pond, water, trees and a traditional bamboo net for scale.
(function (PN) {
  const C = PN.C;
  if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;   // treat hex colours as sRGB
  const host = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, 400);
  camera.position.set(17, 12.5, -15);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.target.set(-1, 1.5, 5.5);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxDistance = 120;
  controls.minDistance = 2;
  controls.maxPolarAngle = Math.PI * 0.95;

  // ---------- canvas textures ----------
  function canvasTex(w, h, draw, rx, ry) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx || 1, ry || 1);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function noise(ctx, w, h, n, alpha, light) {
    for (let i = 0; i < n; i++) {
      const v = PN.rand();
      ctx.fillStyle = light ? `rgba(255,255,255,${alpha * v})` : `rgba(0,0,0,${alpha * v})`;
      ctx.fillRect(PN.rand() * w, PN.rand() * h, 2, 2);
    }
  }
  // one tile = 2 bricks wide (0.48 m) x 8 courses (0.68 m)
  const brickTile = canvasTex(256, 360, (ctx, w, h) => {
    ctx.fillStyle = '#c9bfae'; ctx.fillRect(0, 0, w, h);
    const ch = h / 8, bw = w / 2;
    for (let r = 0; r < 8; r++) {
      const off = r % 2 ? bw / 2 : 0;
      for (let k = -1; k < 3; k++) {
        const hue = 8 + PN.rand() * 10, l = 34 + PN.rand() * 12;
        ctx.fillStyle = `hsl(${hue},55%,${l}%)`;
        ctx.fillRect(k * bw + off + 3, r * ch + 3, bw - 6, ch - 6);
      }
    }
    noise(ctx, w, h, 2500, 0.18);
  });
  PN.brick = (wm, hm) => { const t = brickTile.clone(); t.needsUpdate = true; t.repeat.set(wm / 0.48, hm / 0.68); return t; };
  const grassT = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#5f7f34'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = `hsl(${80 + PN.rand() * 30},${35 + PN.rand() * 20}%,${22 + PN.rand() * 18}%)`;
      ctx.fillRect(PN.rand() * w, PN.rand() * h, 2, 3);
    }
  }, 40, 40);
  const earthT = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6b5a43'; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 6000, 0.35); noise(ctx, w, h, 2000, 0.12, true);
  }, 30, 2);
  const mudT = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4a4232'; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 6000, 0.3); noise(ctx, w, h, 1500, 0.1, true);
  }, 10, 7);
  const concT = canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#a7a59e'; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 3000, 0.25); noise(ctx, w, h, 1000, 0.15, true);
  });
  PN.tex = { grass: grassT, earth: earthT, mud: mudT, concrete: concT };

  // ---------- shared materials ----------
  PN.mats = {
    concrete: new THREE.MeshStandardMaterial({ map: concT, roughness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x55606a, metalness: 0.6, roughness: 0.45 }),
    galv: new THREE.MeshStandardMaterial({ color: 0xb8c0c6, metalness: 0.8, roughness: 0.3 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xf2b21c, metalness: 0.3, roughness: 0.5 }),
    red: new THREE.MeshStandardMaterial({ color: 0xd8342a, roughness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x22282c, metalness: 0.5, roughness: 0.5 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a6a3e, roughness: 0.8 }),
    bamboo: new THREE.MeshStandardMaterial({ color: 0xb59a52, roughness: 0.7 }),
    near: new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.6 }),
    far: new THREE.MeshStandardMaterial({ color: 0x3fa7ff, roughness: 0.6 }),
    rope: new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.8 }),
    chain: new THREE.MeshStandardMaterial({ color: 0x3b4247, metalness: 0.6, roughness: 0.5 })
  };

  // ---------- sky, fog, light ----------
  scene.background = canvasTex(4, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#6fa6d6'); g.addColorStop(0.55, '#bcd8e6'); g.addColorStop(1, '#e8efe6');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  scene.background.wrapS = scene.background.wrapT = THREE.ClampToEdgeWrapping;
  scene.fog = new THREE.Fog(0xd2e2e4, 70, 190);
  const airFog = { color: new THREE.Color(0xd2e2e4), near: 70, far: 190 };
  const waterFog = { color: new THREE.Color(0x2f5a4c), near: 1, far: 22 };
  scene.add(new THREE.HemisphereLight(0xe4f1ff, 0x4d5a30, 0.7));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.35);
  sun.position.set(-28, 42, 8);
  sun.target.position.set(0, 0, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 120 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  // ---------- ground around the pond (grass planes) and the four pond walls ----------
  const P = C.pond, gy = C.groundY, wallH = gy - C.bedY;
  function grass(x0, x1, z0, z1) {
    const w = x1 - x0, d = z1 - z0, t = grassT.clone();
    t.needsUpdate = true; t.repeat.set(w / 3, d / 3);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, gy, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
  }
  grass(-90, 90, -70, P.z0); grass(-90, 90, P.z1, 80); grass(-90, P.x0, P.z0, P.z1); grass(P.x1, 90, P.z0, P.z1);
  function wall(len, x, z, rotY, brick) {
    let map;
    if (brick) map = PN.brick(len, wallH);
    else { map = earthT.clone(); map.needsUpdate = true; map.repeat.set(len / 4, wallH / 4); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, wallH), new THREE.MeshStandardMaterial({ map, roughness: 0.95 }));
    m.position.set(x, C.bedY + wallH / 2, z);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    scene.add(m);
  }
  const pw = P.x1 - P.x0, pd = P.z1 - P.z0;
  wall(pw, 0, P.z0, 0, true);               // near bank: brick retaining wall facing the pond
  wall(pw, 0, P.z1, Math.PI);               // far bank
  wall(pd, P.x0, pd / 2, Math.PI / 2);      // west bank
  wall(pd, P.x1, pd / 2, -Math.PI / 2);     // east bank
  // coping on the brick wall
  const coping = new THREE.Mesh(new THREE.BoxGeometry(P.x1 - P.x0, 0.12, 0.35), PN.mats.concrete);
  coping.position.set(0, gy + 0.06, -0.15);
  coping.receiveShadow = coping.castShadow = true;
  scene.add(coping);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0),
    new THREE.MeshStandardMaterial({ map: mudT, roughness: 1 }));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(0, C.bedY, (P.z0 + P.z1) / 2);
  bed.receiveShadow = true;
  scene.add(bed);

  // ---------- water ----------
  const wGeo = new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0, 72, 48);
  wGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x3d7a5e, roughness: 0.3, metalness: 0, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide
  });
  const water = new THREE.Mesh(wGeo, waterMat);
  water.position.set(0, C.waterY, (P.z0 + P.z1) / 2);
  water.renderOrder = 2;
  scene.add(water);
  const wBase = wGeo.attributes.position.array.slice();
  function updateWater(t) {
    const a = wGeo.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) {
      const x = wBase[i], z = wBase[i + 2];
      a[i + 1] = 0.025 * Math.sin(x * 0.7 + t * 1.3) + 0.02 * Math.sin(z * 0.9 - t * 1.1);
    }
    wGeo.attributes.position.needsUpdate = true;
    wGeo.computeVertexNormals();
  }

  // ---------- trees ----------
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4330, roughness: 1 });
  const leafMats = [0x3f6a2a, 0x4f7d30, 0x5c8a35].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
  const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 3, 6), leafG = new THREE.IcosahedronGeometry(1.8, 0);
  for (let i = 0; i < 46; i++) {
    const x = (PN.rand() - 0.5) * 110, z = -30 + PN.rand() * 90;
    const inPond = x > P.x0 - 3 && x < P.x1 + 3 && z > P.z0 - 3 && z < P.z1 + 3;
    const inYard = Math.abs(x) < 14 && z < 0 && z > -14;
    if (inPond || inYard) continue;
    const s = 0.8 + PN.rand() * 0.9;
    const tr = new THREE.Group();
    const trunk = new THREE.Mesh(trunkG, trunkMat); trunk.position.y = 1.5;
    tr.add(trunk);
    for (let k = 0; k < 3; k++) {
      const l = new THREE.Mesh(leafG, leafMats[k]);
      l.position.set((PN.rand() - 0.5) * 1.4, 3.4 + k * 0.8, (PN.rand() - 0.5) * 1.4);
      l.scale.setScalar(1 - k * 0.22);
      tr.add(l);
    }
    tr.traverse(o => { o.castShadow = true; });
    tr.scale.setScalar(s);
    tr.position.set(x, gy, z);
    scene.add(tr);
  }

  // ---------- traditional bamboo lift net (for scale) ----------
  const trad = new THREE.Group();
  const tc = new THREE.Vector3(-13, 0, 3.2), hs = 1.5, apexY = 2.0, cornerY = -0.55;
  const corners = [[-hs, -hs], [hs, hs], [hs, -hs], [-hs, hs]];
  for (let k = 0; k < 2; k++) {
    const a = corners[k * 2], b = corners[k * 2 + 1];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(a[0], cornerY, a[1]), new THREE.Vector3(a[0] * 0.5, apexY - 0.35, a[1] * 0.5),
      new THREE.Vector3(0, apexY, 0), new THREE.Vector3(b[0] * 0.5, apexY - 0.35, b[1] * 0.5), new THREE.Vector3(b[0], cornerY, b[1])]);
    trad.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.04, 6), PN.mats.bamboo));
  }
  const tNetG = new THREE.PlaneGeometry(2 * hs, 2 * hs, 12, 12);
  tNetG.rotateX(-Math.PI / 2);
  const tp = tNetG.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const u = tp.getX(i) / hs, v = tp.getZ(i) / hs;
    tp.setY(i, cornerY - 0.45 * Math.cos(u * Math.PI / 2) * Math.cos(v * Math.PI / 2));
  }
  trad.add(new THREE.Mesh(tNetG, new THREE.MeshBasicMaterial({ color: 0xdedbd0, wireframe: true, transparent: true, opacity: 0.6 })));
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1, 6), PN.mats.bamboo);
  const p0 = new THREE.Vector3(0, apexY, 0), p1 = new THREE.Vector3(0.4, C.groundY + 1.1 - 0, -tc.z - 1.2);
  pole.position.copy(p0).add(p1).multiplyScalar(0.5);
  pole.scale.y = p0.distanceTo(p1);
  pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize());
  trad.add(pole);
  trad.position.copy(tc);
  trad.traverse(o => { if (o.isMesh) o.castShadow = true; });
  scene.add(trad);

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // tall phone screens: widen the vertical field so the 12 m net still fits across
    camera.fov = camera.aspect >= 1 ? 45 : Math.min(64, 2 * Math.atan(Math.tan(Math.PI / 8) / Math.pow(camera.aspect, 0.6)) * 180 / Math.PI);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  PN.world = { scene, camera, renderer, controls, water, waterMat, updateWater, airFog, waterFog, tradPos: tc.clone().setY(apexY + 0.3) };
})(window.PN);
