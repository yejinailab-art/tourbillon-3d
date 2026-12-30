// Cycloidal gear outlines, the family clockmakers use.
// A wheel tooth has a radial flank below the pitch circle and an epicycloid above it.
// The generating circle is half as big as the mating pinion, which makes the
// pinion flank a plain radial line. Everything here is pure 2D maths.
const TAU = Math.PI * 2;

/** Half of the tooth thickness at the pitch circle, as an angle. */
export function halfTooth(gear) {
  return (Math.PI / 2 / gear.teeth) * (gear.pinion ? 0.7 : 0.94);
}

export const pitchRadius = (gear) => (gear.teeth * gear.module) / 2;

export function radii(gear) {
  const pitch = pitchRadius(gear);
  if (gear.pinion) return { pitch, tip: pitch + gear.module * 0.6, root: pitch - gear.module * 1.45 };
  return { pitch, tip: pitch + gear.module * 1.25, root: pitch - gear.module * 1.4 };
}

/** Point of the epicycloid after the generating circle has rolled by angle a. */
function epicycloid(pitch, rolling, a) {
  const sum = pitch + rolling;
  const k = sum / rolling;
  const x = sum * Math.cos(a) - rolling * Math.cos(k * a);
  const y = sum * Math.sin(a) - rolling * Math.sin(k * a);
  return { r: Math.hypot(x, y), angle: Math.atan2(y, x) };
}

/** One side of a tooth from root to tip: [radius, angle from the tooth centre]. */
function flank(gear, mate, steps) {
  const { pitch, tip, root } = radii(gear);
  const half = halfTooth(gear);
  const side = [
    [root, half],
    [pitch, half],
  ];
  if (gear.pinion) {
    // A pinion leaf is driven on its straight flank; the cap is only rounded.
    for (let i = 1; i <= steps; i++) {
      const u = (i / steps) * (Math.PI / 2);
      side.push([pitch + (tip - pitch) * Math.sin(u), half * Math.cos(u)]);
    }
    return side;
  }
  const rolling = pitchRadius(mate) / 2;
  let last = null;
  for (let a = 0.0005; a < 1; a += 0.0005) {
    const p = epicycloid(pitch, rolling, a);
    if (p.r >= tip || p.angle >= half) break;
    last = p;
    if (side.length === 2 || p.r - side[side.length - 1][0] > (tip - pitch) / steps) side.push([p.r, half - p.angle]);
  }
  if (last && last.r > side[side.length - 1][0]) side.push([last.r, half - last.angle]);
  return side;
}

/** Closed outline, counter-clockwise, tooth 0 centred on angle 0. */
export function outline(gear, mate, steps = 7) {
  const side = flank(gear, mate, steps);
  const points = [];
  for (let t = 0; t < gear.teeth; t++) {
    const centre = (t / gear.teeth) * TAU;
    for (const [r, a] of side) points.push(polar(r, centre - a));
    for (let i = side.length - 1; i >= 0; i--) {
      const [r, a] = side[i];
      if (a > 1e-9 || i < side.length - 1) points.push(polar(r, centre + a));
    }
  }
  return points;
}

export const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];

/**
 * Angle of the driven gear for a given angle of the driver, with the working
 * flanks touching. `axis` is the direction from driver to driven gear and
 * `turn` is +1 when the driver turns counter-clockwise, -1 when clockwise.
 */
export function meshAngle(driver, driven, axis, turn, driverAngle) {
  const driverTooth = axis - turn * halfTooth(driver);
  const drivenTooth = axis + Math.PI - turn * halfTooth(driven);
  return drivenTooth - (driver.teeth / driven.teeth) * (driverAngle - driverTooth);
}

export const centreDistance = (a, b) => pitchRadius(a) + pitchRadius(b);
