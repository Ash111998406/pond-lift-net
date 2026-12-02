// Shared design constants. All lengths in metres, masses in kg, forces in N.
// Origin: x along the near bank, z into the pond, y up, water level y = 0.
window.PN = window.PN || {};
(function (PN) {
  const C = {
    g: 9.81,
    rhoW: 1000,
    // Pond
    waterY: 0,
    groundY: 0.6,
    bedY: -2.2,
    pond: { x0: -18, x1: 18, z0: 0, z1: 24 },
    // Net (12 x 12 m) and corners A (near-left), B (near-right), C (far-right), D (far-left)
    net: { x0: -6, x1: 6, z0: 1.6, z1: 13.6, n: 40 },
    pillarSize: 0.6,
    pillarTop: 5.4,
    pillarOff: 0.45,          // pillar centre sits this far outside the net corner
    pulleyY: 5.7,             // top corner sheave centre
    ropeY: 5.9,               // height at which ropes run along the tie beams
    sheaveR: 0.18,
    // Machine pillar M (on the bank, behind the catch deck)
    M: { x: 0, z: -1.0, size: 0.9, top: 5.9 },
    headY: 6.2,               // head sheave centre on M
    // Winch
    winch: { z: -2.5, y: 1.15, drumR: 0.15, lever: 1.2, strokeRad: Math.PI / 3, leverX: -0.78, rest: 0.9 },
    headZ: -1.7,              // head sheaves sit on a bracket behind M
    operator: { x: -0.55, z: -4.15 },
    deck: { x0: -0.9, x1: 0.9, z0: 0, z1: 1.3 },
    basket: { x: 0, z: 0.7, r: 0.42, h: 0.45 },
    // Lift kinematics
    y0: -1.6,                 // corner height when the net is set
    nearStopY: 2.3,           // stop collars on ropes A, B
    farTopY: 5.0,             // far corners C, D at full lift
    // Net + rigging masses (wet, in air)
    rig: {
      net: 22,      // nylon knotless 20 mm mesh, 144 m2, wet
      edge: 7,      // 14 mm polyester bolt rope, 48 m
      chain: 17,    // 6 mm galvanised sinker chain, 48 m
      fittings: 3,  // corner rings, shackles, fish pocket
      subFrac: 0.42 // fraction of weight still felt when fully submerged
    },
    solidity: 0.12,           // twine area / net area
    Cd: 1.3,
    etaSheave: 0.96,          // ball-bearing sheave efficiency
    etaWinch: 0.92,
    sheavesNear: 3,           // A/B: corner sheave, junction J, head on M
    sheavesFar: 4,            // C/D: corner sheave, turn at A/B, junction J, head on M
    comfortN: 200,
    maxN: 350,
    lowerSpeed: 0.28,         // band-brake controlled lowering speed, m/s
    strokesPerSec: 1.0,
    fishCount: 70,
    // Snap-lift counterweight: charged slowly during the soak, dropped to pull the net through the water fast
    cw: {
      mass: 300,              // concrete blocks in a steel cage
      drop: 1.8,              // fall = rope pulled = corner rise (corners -1.6 m to +0.2 m, edges just clear the water)
      x: 1.05, z: -2.95,      // cage centre (beside the winch)
      restY: 0.75,            // cage bottom when resting on its rubber buffer
      cageH: 0.6,
      sheaveY: 4.0, sheaveR: 0.3,
      eta: 0.95,              // tower sheave + snap drum
      crankGear: 12, crankR: 0.35, crankRps: 0.6, etaCrank: 0.85,
      waterMass: 100          // water dragged along by the net while it accelerates
    },
    // Simple fish behaviour: notice the rising net after a delay, then swim for the nearest edge
    fishReact: [0.5, 4.0],    // s
    fishNotice: 0.6,          // share of feeding fish that notice the rising net at all
    fishFlee: 0.8             // m/s burst swimming
  };
  C.sStop = C.nearStopY - C.y0;              // near rope travel to stop collar
  C.sMax = C.farTopY - C.y0;                 // far rope travel to full lift
  C.ropePerStroke = C.winch.drumR * C.winch.strokeRad;
  C.MA = C.winch.lever / C.winch.drumR;      // ideal lever/drum advantage
  C.netArea = (C.net.x1 - C.net.x0) * (C.net.z1 - C.net.z0);
  C.rigMass = C.rig.net + C.rig.edge + C.rig.chain + C.rig.fittings;
  C.etaNear = Math.pow(C.etaSheave, C.sheavesNear);
  C.etaFar = Math.pow(C.etaSheave, C.sheavesFar);
  C.etaRopes = (C.etaNear + C.etaFar) / 2;
  C.dragK = 0.5 * C.rhoW * C.Cd * C.netArea * C.solidity;          // drag = dragK * v^2 when fully submerged
  C.cw.W = C.cw.mass * C.g;
  C.cw.chargeSpeed = C.cw.crankRps * 2 * Math.PI * C.winch.drumR / C.cw.crankGear;   // m/s of counterweight rise
  C.cw.crankForce = C.cw.W * C.winch.drumR / (C.cw.crankGear * C.cw.crankR * C.cw.etaCrank);
  PN.C = C;

  // Snap lift from the bed, net submerged: m dv/dt = W_cw*eta - (W_sub + dragK v^2)/etaRopes
  PN.snapRun = () => {
    const cw = C.cw, Wsub = C.rigMass * C.g * C.rig.subFrac;   // fish in water weigh almost nothing
    const m = cw.mass + C.rigMass + cw.waterMass;
    let s = 0, v = 0, t = 0, vMax = 0;
    while (s < cw.drop && t < 30) {
      const a = (cw.W * cw.eta - (Wsub + C.dragK * v * v) / C.etaRopes) / m;
      v = Math.max(0, v + a * 0.005); s += v * 0.005; t += 0.005; vMax = Math.max(vMax, v);
    }
    return { t, vMax, peakDrag: C.dragK * vMax * vMax };
  };

  PN.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  PN.lerp = (a, b, t) => a + (b - a) * t;
  PN.smooth = (t) => t * t * (3 - 2 * t);
  let seed = 20261201;
  PN.rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  PN.fmtN = (n) => Math.round(n).toLocaleString('en-IN') + ' N';
})(window.PN);
