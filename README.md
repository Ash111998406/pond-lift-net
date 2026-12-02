# Pond Lift-Net Rig

A 3D browser model of an engineered pond lift net: a 12 × 12 m net on four brick pillars that one person can lift. A lever winch with twin drums lifts the far corners higher than the near ones, so the fish slide into a pocket over the basket. A 300 kg counterweight snaps the net out of the water in about 4 s, before the fish can escape.

**Live page:** https://ash111998406.github.io/pond-lift-net/

## Controls (made for phones)

| Button | What it does |
|---|---|
| Pull | Pumps the lever winch to lift the net. Hold it, or tap once to keep it running. |
| Release | Lowers the net on the band brake. Hold or tap. |
| Snap fix | Cranks the counterweight up while the net soaks. Hold or tap. |
| Snap release | Drops the counterweight to snap the net up through the water. |

Drag to rotate the view and pinch to zoom. After a full lift the operator empties the pocket into the basket automatically.

On a computer, W / S / R / X do the same as the four buttons.

## Files

- `index.html`: page and styles
- `js/config.js`: dimensions, masses and physics constants
- `js/world.js`, `js/structure.js`: scene, pond, pillars, sheaves and winch
- `js/rig.js`: rope lengths, net shape and loads
- `js/fish.js`: fish behaviour and the catch
- `js/app.js`: controls and main loop
- `js/sheet.js`: design-sheet calculations (not loaded by the page at the moment)

Built with three.js r147 from the jsDelivr CDN; no build step.
