// The movement itself: tooth counts, layout and motion. No three.js here.
// View from above the dial side: x right, y up, counter-clockwise is positive.
import { centreDistance, meshAngle, pitchRadius } from './gears.js';

const wheel = (teeth, module) => ({ teeth, module, pinion: false });
const pinion = (teeth, module) => ({ teeth, module, pinion: true });

export const BEAT_HZ = 2.5; // balance swings per second, 18,000 beats an hour
export const ESCAPE_TEETH = 15;

export const GEARS = {
  barrel: wheel(84, 0.17),
  centrePinion: pinion(12, 0.17),
  centreWheel: wheel(80, 0.17),
  thirdPinion: pinion(10, 0.17),
  thirdWheel: wheel(75, 0.16),
  cagePinion: pinion(10, 0.16),
  fixedWheel: wheel(80, 0.085),
  escapePinion: pinion(8, 0.085),
  cannon: pinion(12, 0.16),
  minuteWheel: wheel(36, 0.16),
  minutePinion: pinion(10, 0.1536),
  hourWheel: wheel(40, 0.1536),
};
const G = GEARS;

// ---- layout

const centre = [0, 5];
const cage = [0, -8.4];
const from = ([x, y], distance, angle) => [x + distance * Math.cos(angle), y + distance * Math.sin(angle)];

/** Where two circles around p and q meet, on the right-hand side. */
function meet(p, rp, q, rq) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const d = Math.hypot(dx, dy);
  const a = (rp * rp - rq * rq + d * d) / (2 * d);
  const h = Math.sqrt(rp * rp - a * a);
  return [p[0] + (a * dx - h * dy) / d, p[1] + (a * dy + h * dx) / d];
}

export const AXES = {
  centre,
  cage,
  barrel: from(centre, centreDistance(G.barrel, G.centrePinion), (165 * Math.PI) / 180),
  third: meet(centre, centreDistance(G.centreWheel, G.thirdPinion), cage, centreDistance(G.thirdWheel, G.cagePinion)),
  minute: from(centre, centreDistance(G.cannon, G.minuteWheel), (35 * Math.PI) / 180),
};
const heading = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

// Inside the carriage, measured from the balance axis along the carriage's own x axis.
const escapeRadius = 1.5;
const LIFT = (26 * Math.PI) / 180; // balance angle on each side while it touches the lever
const LEVER_SWING = (5 * Math.PI) / 180;
export const ESCAPEMENT = (() => {
  const escapeAt = centreDistance(G.fixedWheel, G.escapePinion);
  const leverAt = escapeAt - escapeRadius / Math.cos(Math.PI / 6);
  // The impulse jewel and the fork slot sit at the same height when they first touch.
  const ratio = Math.sin(LEVER_SWING) / Math.sin(LIFT);
  const fork = leverAt / (ratio * Math.cos(LIFT) + Math.cos(LEVER_SWING));
  return {
    escapeRadius,
    escapeAt,
    leverAt,
    fork,
    jewel: fork * ratio,
    lift: LIFT,
    leverSwing: LEVER_SWING,
    amplitude: (270 * Math.PI) / 180,
  };
})();

// ---- motion

const smooth = (x) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};
const TOOTH = (Math.PI * 2) / ESCAPE_TEETH;

/**
 * Balance, lever and escape wheel at a time in seconds, seen from inside the
 * carriage. The escape wheel moves half a tooth at each beat and rests between.
 */
export function escapement(seconds) {
  const { amplitude, lift, leverSwing } = ESCAPEMENT;
  const omega = Math.PI * 2 * BEAT_HZ;
  const balance = amplitude * Math.sin(omega * seconds);
  const beat = Math.round(seconds * 2 * BEAT_HZ); // the crossing we are nearest to
  const window = Math.asin(lift / amplitude) / omega;
  const u = (seconds - beat / (2 * BEAT_HZ) + window) / (2 * window);
  const side = beat % 2 === 0 ? 1 : -1;
  const lever = -side * leverSwing * (2 * smooth(u) - 1);
  // First the lever unlocks, then the tooth pushes it and drops on the other jewel.
  const halfTeeth = beat + smooth((u - 0.25) / 0.75);
  return { balance, lever, halfTeeth, moving: u > 0.25 && u < 1 };
}

/** Every angle in the movement. `clock` is seconds since 12:00, `seconds` runs the escapement. */
export function pose(seconds, clock = seconds) {
  const e = escapement(seconds);
  const escapeInCage = -(e.halfTeeth * TOOTH) / 2;
  const cageTurn = (escapeInCage * G.escapePinion.teeth) / G.fixedWheel.teeth;
  // Shift the train so that the hands show `clock`; whole-train ratios stay exact.
  const cageAngle = cageTurn - ((clock - seconds) / 60) * Math.PI * 2;
  const third = undrive(G.thirdWheel, G.cagePinion, heading(AXES.third, cage), 1, cageAngle);
  const middle = undrive(G.centreWheel, G.thirdPinion, heading(centre, AXES.third), -1, third);
  const barrel = undrive(G.barrel, G.centrePinion, heading(AXES.barrel, centre), 1, middle);
  const minuteHand = cageAngle / 60;
  const minute = meshAngle(G.cannon, G.minuteWheel, heading(centre, AXES.minute), -1, minuteHand);
  const hour = meshAngle(G.minutePinion, G.hourWheel, heading(AXES.minute, centre), 1, minute);
  // Seen from the carriage, the fixed wheel turns backwards and drives the escape pinion.
  const escapePinion = meshAngle(G.fixedWheel, G.escapePinion, 0, 1, -cageAngle);
  return {
    ...e,
    cage: cageAngle,
    third,
    centre: middle,
    barrel,
    minuteHand,
    minuteWheel: minute,
    hourWheel: hour,
    hourHand: minuteHand / 12,
    escapeInCage,
    escapePinion,
  };
}

/** The driver's angle for a given angle of the gear it drives. */
function undrive(driver, driven, axis, turn, drivenAngle) {
  const zero = meshAngle(driver, driven, axis, turn, 0);
  return ((zero - drivenAngle) * driven.teeth) / driver.teeth;
}

// ---- figures shown in the page and checked by the tests

export function ratios() {
  const perHour = (a, b) => a.teeth / b.teeth;
  const centreToCage = perHour(G.centreWheel, G.thirdPinion) * perHour(G.thirdWheel, G.cagePinion);
  const barrelHours = perHour(G.barrel, G.centrePinion);
  const escapePerCageTurn = perHour(G.fixedWheel, G.escapePinion);
  return {
    centreToCage,
    barrelHours,
    escapePerCageTurn,
    beatsPerHour: escapePerCageTurn * ESCAPE_TEETH * 2 * 60,
    minuteToHour: perHour(G.minuteWheel, G.cannon) * perHour(G.hourWheel, G.minutePinion),
  };
}
export { pitchRadius, heading, TOOTH };
