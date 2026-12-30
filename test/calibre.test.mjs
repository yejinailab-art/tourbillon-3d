import test from 'node:test';
import assert from 'node:assert/strict';
import { GEARS as G, AXES, ESCAPEMENT, BEAT_HZ, pose, ratios, escapement, heading } from '../src/calibre.js';
import { outline, centreDistance, meshAngle, radii } from '../src/gears.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const TAU = Math.PI * 2;

test('ratios: one turn a minute, 18,000 beats an hour, twelve to one', () => {
  const r = ratios();
  assert.equal(r.centreToCage, 60);
  assert.equal(r.escapePerCageTurn, 10);
  assert.equal(r.beatsPerHour, 18000);
  assert.equal(r.beatsPerHour, BEAT_HZ * 2 * 3600);
  near(r.minuteToHour, 12);
  assert.equal(r.barrelHours, 7);
});

test('layout: every pair of axes is exactly one centre distance apart', () => {
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  near(gap(AXES.barrel, AXES.centre), centreDistance(G.barrel, G.centrePinion));
  near(gap(AXES.centre, AXES.third), centreDistance(G.centreWheel, G.thirdPinion));
  near(gap(AXES.third, AXES.cage), centreDistance(G.thirdWheel, G.cagePinion));
  near(gap(AXES.centre, AXES.minute), centreDistance(G.cannon, G.minuteWheel));
  near(centreDistance(G.cannon, G.minuteWheel), centreDistance(G.minutePinion, G.hourWheel));
  near(ESCAPEMENT.escapeAt, centreDistance(G.fixedWheel, G.escapePinion));
});

function inside([x, y], poly) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}
function toEdge([x, y], poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j];
    const [bx, by] = poly[i];
    const l = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-12;
    const u = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l));
    best = Math.min(best, Math.hypot(x - ax - u * (bx - ax), y - ay - u * (by - ay)));
  }
  return best;
}
const place = (poly, [cx, cy], a) =>
  poly.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]);

const PAIRS = [
  ['barrel', 'centrePinion', 1],
  ['centreWheel', 'thirdPinion', -1],
  ['thirdWheel', 'cagePinion', 1],
  ['fixedWheel', 'escapePinion', 1],
  ['minutePinion', 'hourWheel', 1],
  ['cannon', 'minuteWheel', -1],
];
for (const [a, b, turn] of PAIRS) {
  test(`teeth of ${a} and ${b} touch without cutting into each other`, () => {
    const A = G[a];
    const B = G[b];
    const C = [centreDistance(A, B), 0];
    const pa = outline(A, B, 16);
    const pb = outline(B, A, 16);
    const reach = radii(B).tip * 1.05;
    let deepest = 0;
    let closest = Infinity;
    for (let i = 0; i < 24; i++) {
      const ta = turn * (i / 24) * (TAU / A.teeth);
      const A1 = place(pa, [0, 0], ta);
      const B1 = place(pb, C, meshAngle(A, B, 0, turn, ta));
      for (const p of A1)
        if (Math.hypot(p[0] - C[0], p[1]) < reach) {
          const d = toEdge(p, B1);
          closest = Math.min(closest, d);
          if (inside(p, B1)) deepest = Math.max(deepest, d);
        }
      for (const p of B1)
        if (Math.hypot(...p) < radii(A).tip) {
          const d = toEdge(p, A1);
          closest = Math.min(closest, d);
          if (inside(p, A1)) deepest = Math.max(deepest, d);
        }
    }
    assert.ok(deepest < 0.03 * A.module, `overlap ${(deepest / A.module).toFixed(3)} of a module`);
    assert.ok(closest < 0.05 * A.module, `gap ${(closest / A.module).toFixed(3)} of a module`);
  });
}

test('motion: hands show the asked time and the carriage is the seconds hand', () => {
  for (const clock of [0, 3600 * 3 + 60 * 15, 3600 * 10 + 8 * 60 + 24]) {
    const p = pose(0, clock);
    near(-p.minuteHand, (clock / 3600) * TAU, 0.002);
    near(-p.hourHand, (clock / 43200) * TAU, 0.0002);
    near((((-p.cage / TAU) % 1) + 1) % 1, (clock / 60) % 1, 0.01);
  }
});

test('motion: gears keep their ratio over an hour of running', () => {
  const a = pose(0);
  const b = pose(3600);
  near((b.cage - a.cage) / -TAU, 60, 1e-6);
  near((b.centre - a.centre) / -TAU, 1, 1e-8);
  near((b.third - a.third) / TAU, 8, 1e-7);
  near((b.barrel - a.barrel) / TAU, 1 / 7, 1e-8);
  near((b.hourWheel - a.hourWheel) / -TAU, 1 / 12, 1e-9);
  near(b.escapePinion - a.escapePinion, b.escapeInCage - a.escapeInCage, 1e-6);
});

test('escapement: continuous, one tooth per swing, rests between beats', () => {
  let last = escapement(0);
  let resting = 0;
  const dt = 1 / 4000;
  for (let i = 1; i <= 8000; i++) {
    const e = escapement(i * dt);
    assert.ok(e.halfTeeth >= last.halfTeeth - 1e-12, 'never runs backwards');
    assert.ok(e.halfTeeth - last.halfTeeth < 0.1 && Math.abs(e.lever - last.lever) < 0.02);
    if (!e.moving) resting++;
    last = e;
  }
  near(last.halfTeeth - escapement(0).halfTeeth, 2 * 2 * BEAT_HZ, 1e-9);
  assert.ok(resting / 8000 > 0.8);
});

test('escapement: the impulse jewel meets the fork at the edge of the lift angle', () => {
  const { leverAt, fork, jewel, lift, leverSwing } = ESCAPEMENT;
  near(jewel * Math.sin(lift), fork * Math.sin(leverSwing));
  near(jewel * Math.cos(lift) + fork * Math.cos(leverSwing), leverAt);
  assert.equal(typeof heading, 'function');
});
