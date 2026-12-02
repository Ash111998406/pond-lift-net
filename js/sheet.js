// Design sheet: specification, worked load cases and operating sequence, computed from the same constants as the model.
(function (PN) {
  const C = PN.C, g = C.g;
  const rigAir = C.rigMass * g, rigSub = rigAir * C.rig.subFrac;
  const Asub = C.netArea * C.solidity, vAvg = C.ropePerStroke * C.strokesPerSec;
  const dragAvg = 0.5 * C.rhoW * C.Cd * Asub * vAvg * vAvg;
  const cw = C.cw, sr = PN.snapRun(), Wsub = rigSub;
  const tLever = cw.drop / vAvg, tCharge = cw.drop / cw.chargeSpeed;
  let vHuman = 0; while ((Wsub + C.dragK * vHuman * vHuman) * vHuman / C.etaRopes < 250 * C.etaWinch) vHuman += 0.001;
  const snapCorner = (Wsub + sr.peakDrag) / 4;
  function op(total, stage2, t) {
    const far = stage2 ? 0.5 - 0.25 * t : 0.5;
    const drum = (stage2 ? 0 : total * (1 - far) / C.etaNear) + total * far / C.etaFar;
    return { corner: total / 4, drum, f: drum * C.winch.drumR / (C.winch.lever * C.etaWinch) };
  }
  const cases = [
    ['Start of lift, net under water, empty', rigSub + dragAvg, false, 0],
    ['Net just clear of water, empty', rigAir, false, 0],
    ['Net just clear of water, 40 kg of fish', rigAir + 40 * g, false, 0],
    ['Full tilt, 40 kg of fish (near ropes on stops)', rigAir + 40 * g, true, 1],
    ['Net just clear of water, 100 kg of fish', rigAir + 100 * g, false, 0]
  ].map(([name, total, s2, t]) => ({ name, total, ...op(total, s2, t) }));
  cases.unshift({ name: `Snap lift at peak speed ${sr.vMax.toFixed(2)} m/s (counterweight drives)`, total: Wsub + sr.peakDrag, corner: snapCorner, drum: (Wsub + sr.peakDrag) / C.etaRopes, f: 0, cwRow: true });
  const n0 = (x) => Math.round(x).toLocaleString('en-IN');
  const s1 = C.sStop / C.ropePerStroke, s2 = (C.sMax - C.sStop) / C.ropePerStroke, s1b = (C.sStop - cw.drop) / C.ropePerStroke;

  const spec = [
    ['Net', `12 × 12 m (${C.netArea} m²) nylon knotless net, 20 mm mesh; 14 mm polyester edge rope; 6 mm galvanised sinker chain on the edge so the net sinks flat; fish pocket 600 mm across with a drawstring at the near-edge centre`],
    ['Corner pillars A–D', `600 × 600 mm brick masonry in 1:4 cement mortar around a 300 × 300 mm RCC core (4 × 16 mm bars); ${(C.pillarTop - C.bedY).toFixed(1)} m tall from the pond bed, ${C.pillarTop} m above water; RCC footing 1.2 × 1.2 × 0.45 m`],
    ['Tie beams', 'ISMB 200 steel joists, galvanised, bolted to the pillar caps so the four pillars act as one portal frame (no guy ropes needed)'],
    ['Machine pillar M', '900 × 900 mm brick pillar on the bank; carries the twin-channel jib from the near beam and the four head sheaves'],
    ['Sheaves (wheels)', '14 nos, 360 mm diameter, cast nylon on sealed ball bearings (about 96% efficient each), galvanised forks'],
    ['Corner ropes', '12 mm polyester, breaking load about 28 kN; A and B about 22 m, C and D about 34 m long; near pair orange, far pair blue'],
    ['Stop collars', `Steel ball clamped on ropes A and B; it reaches a bracket on pillars A and B when the near corners are at +${C.nearStopY} m. It shows the operator the near side is at height and backs up the clutch trip; the near load stays on the near drum's own pawl`],
    ['Snap-lift counterweight', `${cw.mass} kg of concrete blocks in a steel cage running in a 4 m steel guide tower beside the winch; 12 mm steel wire over a 600 mm sheave to a snap drum the same size as the net drums; charged by a ${cw.crankGear}:1 hand crank; the green trip lever engages its clutch and lets it fall ${cw.drop} m onto a rubber buffer`],
    ['Winch', `Twin drums ${C.winch.drumR * 2000} mm diameter on one shaft; ${C.winch.lever} m pump lever with double-acting ratchet (push and pull both wind); dog clutch on the near drum, thrown out by a hand lever or by a travelling-nut trip after ${C.sStop.toFixed(1)} m of rope; band brake worked by the red release lever; a third, snap drum on the same shaft driven by the counterweight`],
    ['Catch deck', '1.8 × 1.3 m RCC cantilever from the bank wall with hand rails; the basket stands here, under the fish pocket']
  ];
  const compare = [
    ['Net area', '≈ 3 × 3 m (9 m²)', `12 × 12 m (${C.netArea} m²), 16× larger`],
    ['Frame', 'Two crossed bamboo poles, bent', 'Four fixed brick pillars + steel tie beams'],
    ['Lifting', 'Body weight on one long pole', `Ratchet winch, ${C.MA}:1 lever, ropes over sheaves`],
    ['Holding the load', 'Operator must hold it', 'Ratchet pawls hold it; hands free'],
    ['Collecting fish', 'Scoop from the low centre', 'Net tilts toward the bank; fish slide into a pocket over the basket'],
    ['Portable', 'Yes', 'No, a permanent installation']
  ];
  const row = (r) => '<tr>' + r.map((c, i) => `<td${i && typeof c === 'number' ? ' class="n"' : ''}>${c}</td>`).join('') + '</tr>';
  document.getElementById('sheetBody').innerHTML = `
    <p>The traditional Manipur four-stick lift net is light and portable but limited to a few square metres, because one person must lift the whole frame with body weight. This design gives up portability: fixed brick pillars carry the frame, so only the net, ropes and catch are lifted, and wheels plus a ratchet winch turn a ${n0(cases[3].total)} N load into a push of about ${n0(cases[3].f)} N. A ${cw.mass} kg counterweight, charged while the net soaks, snaps the net out of the water in about ${sr.t.toFixed(0)} s so the fish have no time to escape.</p>
    <h3>Traditional and engineered, side by side</h3>
    <div class="scroll"><table><thead><tr><th></th><th>Traditional bamboo</th><th>This rig</th></tr></thead><tbody>${compare.map(row).join('')}</tbody></table></div>
    <h3>Is a winch that pulls one side more than the other real?</h3>
    <p>Yes. Two drums on one shaft, each with its own clutch and brake, is the normal layout of a trawler's net winch (one drum per towing cable, so the crew can haul or slack each side separately), and of cable excavators and logging winches.</p>
    <ul>
      <li>Clutch in: a toothed dog clutch locks the near drum to the shaft, so both drums wind the same length of rope.</li>
      <li>Clutch out: the near drum is held by its own ratchet pawl and only the far drum turns. The near corners stay where they are and the far corners keep rising.</li>
      <li>Throwing the clutch: the simplest version is a hand lever the operator moves when the orange stop ball reaches its bracket. The automatic version is a travelling-nut trip: a nut on a screw geared to the near drum moves along as rope winds and knocks the clutch out after exactly ${C.sStop.toFixed(1)} m of rope, the same principle as the geared limit switch on a crane hoist.</li>
      <li>Lowering: the far drum unwinds first. When it is back level with the near drum the clutch teeth line up and a spring pushes the clutch back in, or the operator puts it back by hand.</li>
    </ul>
    <h3>Lifting fast enough that fish cannot escape</h3>
    <p>Speed only matters until the net's edges break the surface: about ${cw.drop} m of corner travel from the soaking depth. After that the fish are trapped in the bag and a slow lift is fine.</p>
    <p>A person cannot simply pump faster. Water drag on the net grows with the square of speed, so with a sustained 250 W the best possible hand speed through the water is about ${vHuman.toFixed(2)} m/s, whatever the gearing. The lever winch averages ${vAvg.toFixed(2)} m/s, so the edges take about ${tLever.toFixed(0)} s to clear the water.</p>
    <p>The answer is to store energy slowly and release it quickly. While the net soaks (20 to 40 minutes), the operator cranks a ${cw.mass} kg counterweight up ${cw.drop} m: ${(cw.W * cw.drop / 1000).toFixed(1)} kJ, about ${tCharge.toFixed(0)} s at the crank with a ${n0(cw.crankForce)} N push. When fish are over the net, one pull on the trip drops the weight, and it drives the drums at up to ${sr.vMax.toFixed(2)} m/s. The edges clear the water in about ${sr.t.toFixed(1)} s instead of ${tLever.toFixed(0)} s. The big Chinese fishing nets of Kochi use stone counterweights for the same reason.</p>
    <div class="scroll"><table><thead><tr><th></th><th>Lever only</th><th>Snap lift</th></tr></thead><tbody>
      <tr><td>Time for the edges to clear the water</td><td class="n">${tLever.toFixed(1)} s</td><td class="n">${sr.t.toFixed(1)} s</td></tr>
      <tr><td>Peak lift speed through the water</td><td class="n">${(vAvg * Math.PI / 2).toFixed(2)} m/s</td><td class="n">${sr.vMax.toFixed(2)} m/s</td></tr>
      <tr><td>Peak water drag on the net</td><td class="n">${n0(C.dragK * (vAvg * Math.PI / 2) ** 2)} N</td><td class="n">${n0(sr.peakDrag)} N</td></tr>
      <tr><td>Distance a fish swims at ${C.fishFlee} m/s in that time</td><td class="n">${(tLever * C.fishFlee).toFixed(1)} m</td><td class="n">${(sr.t * C.fishFlee).toFixed(1)} m</td></tr>
    </tbody></table></div>
    <p>With the snap lift the edges rise past swimming depth in about 3 s, so only a fish already close to an edge that reacts at once can get out. With the lever, a fish almost anywhere on the net has time to reach an edge. Two cheaper helpers: set the net shallower (1.0 m instead of 1.6 m shortens the critical lift by a third), and use thinner twine with a slightly larger mesh to cut drag. In the model, about ${Math.round(C.fishNotice * 100)}% of the feeding fish notice the net, ${C.fishReact[0]} to ${C.fishReact[1]} s after it starts moving, and swim for the nearest edge; try a lever-only lift and a snap lift and compare the escape counts in the panel.</p>
    <h3>Why two corners go higher than the other two</h3>
    <p>If all four corners rise together, the centre of the net sags into a deep bag, deeper again while it is pulled through the water and when it holds fish. The catch ends up 6 m from every bank. So the lift has two stages:</p>
    <ol>
      <li>While soaking: crank the counterweight up (about ${tCharge.toFixed(0)} s).</li>
      <li>Stage 1, level lift: pull the trip. The counterweight winds both drums together and the corners jump from ${C.y0} m to +${(C.y0 + cw.drop).toFixed(1)} m in about ${sr.t.toFixed(0)} s, so the edges are out of the water and the fish are trapped. The lever takes the corners on to +${C.nearStopY} m, about ${Math.round(s1b)} strokes (${Math.round(s1)} without the snap lift).</li>
      <li>Stage 2, tilt: stop collars seat on pillars A and B, the near drum's clutch trips, and only the far corners C and D keep rising to +${C.farTopY} m. The net becomes a slope toward the bank and the fish slide into the pocket above the catch deck. About ${Math.round(s2)} more strokes.</li>
      <li>Collect: open the pocket drawstring over the chute; the fish drop into the basket.</li>
      <li>Lower: pull the red release lever. Both pawls lift and the band brake lets the net down at about ${C.lowerSpeed} m/s: far corners first, then all four together once the drums line up again and the clutch re-engages.</li>
    </ol>
    <h3>Loads and operator force</h3>
    <p>Rig weight ${C.rigMass} kg wet (net ${C.rig.net}, edge rope ${C.rig.edge}, sinker chain ${C.rig.chain}, fittings ${C.rig.fittings}); under water only ${Math.round(C.rig.subFrac * 100)}% of it is felt. Water drag uses twine area ${Math.round(Asub)} m² (solidity ${C.solidity}), C<sub>d</sub> ${C.Cd}, average lift speed ${vAvg.toFixed(2)} m/s. Lever advantage ${C.winch.lever} m ÷ ${C.winch.drumR} m drum radius = ${C.MA}:1; sheave losses ${C.sheavesNear} sheaves on near ropes, ${C.sheavesFar} on far ropes; winch efficiency ${C.etaWinch}.</p>
    <div class="scroll"><table><thead><tr><th>Case</th><th>Total load</th><th>Per corner</th><th>Drum pull</th><th>Operator</th></tr></thead>
    <tbody>${cases.map(c => `<tr><td>${c.name}</td><td class="n">${n0(c.total)} N</td><td class="n">${n0(c.corner)} N</td><td class="n">${n0(c.drum)} N</td><td class="n">${c.cwRow ? 'hands off' : `${n0(c.f)} N (${(c.f / g).toFixed(0)} kgf)`}</td></tr>`).join('')}</tbody></table></div>
    <p>A fit adult can push and pull about ${C.comfortN} N repeatedly and ${C.maxN} N in short bursts, so catches up to about 80 kg are within one person's comfortable range. A full lift is about ${Math.round(s1 + s2)} strokes, under a minute at one stroke a second. Lifting faster through the water raises drag with the square of speed, so the first strokes should be slow.</p>
    <h3>Spec</h3>
    <div class="scroll"><table><tbody>${spec.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join('')}</tbody></table></div>
    <h3>Safety</h3>
    <ul>
      <li>If the operator lets go mid-lift, the ratchet pawls hold the net where it is.</li>
      <li>The worst corner tension in the table is about ${n0(Math.max(...cases.map(c => c.corner)))} N against a rope breaking load of about 28 kN, a large margin for wear, sunlight and knots.</li>
      <li>Nobody stands on the deck under the pocket while the far corners are rising; fit a mesh guard over the drums.</li>
      <li>The counterweight runs inside a closed guide tower and lands on a rubber buffer; the trip has a safety pin so it cannot be knocked by accident.</li>
      <li>The pillars sit in water: use a sulphate-resisting cement and plaster the brickwork up to 0.5 m above high-water level.</li>
    </ul>
    <p class="k">Masses, efficiencies and drag coefficients are typical published values for this class of equipment, not measured on a real rig.</p>`;
})(window.PN);
