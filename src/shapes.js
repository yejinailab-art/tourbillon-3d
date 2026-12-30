// Small geometry kit: flat metal parts with a fine bevel, turned parts, springs.
import * as THREE from 'three';
import { polar } from './gears.js';

const TAU = Math.PI * 2;

const toShape = (points, holes = []) => {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return shape;
};

/** A flat part between heights z0 and z1. */
export function slab(points, holes, z0, z1, bevel = 0.035) {
  const g = new THREE.ExtrudeGeometry(toShape(points, holes), {
    depth: z1 - z0 - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
  });
  return g.translate(0, 0, z0 + bevel);
}

export const circle = (r, n = 48, at = [0, 0], start = 0) =>
  Array.from({ length: n }, (_, i) => polar(r, start + (i / n) * TAU)).map(([x, y]) => [x + at[0], y + at[1]]);

export const ring = (inner, outer, z0, z1, bevel = 0.035, n = 96) =>
  slab(circle(outer, n), [circle(inner, n)], z0, z1, bevel);

export function rod(r, z0, z1, at = [0, 0], n = 24) {
  return new THREE.CylinderGeometry(r, r, z1 - z0, n).rotateX(Math.PI / 2).translate(at[0], at[1], (z0 + z1) / 2);
}

/** A turned part from a list of [radius, height] points. */
export function lathe(profile, at = [0, 0], n = 40) {
  return new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    n,
  )
    .rotateX(Math.PI / 2)
    .translate(at[0], at[1], 0);
}

/** Straight bar with round ends. */
export function capsule(a, b, ra, rb = ra, n = 14) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const lean = Math.acos((ra - rb) / d);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const [x, y] = polar(rb, heading - lean + (i / n) * 2 * lean);
    pts.push([b[0] + x, b[1] + y]);
  }
  for (let i = 0; i <= n; i++) {
    const [x, y] = polar(ra, heading + lean + (i / n) * (TAU - 2 * lean));
    pts.push([a[0] + x, a[1] + y]);
  }
  return pts;
}

/** Openings between `count` straight spokes of constant width. */
export function crossings(inner, outer, count, width, start = 0) {
  const holes = [];
  for (let k = 0; k < count; k++) {
    const a0 = start + (k / count) * TAU;
    const a1 = start + ((k + 1) / count) * TAU;
    const wo = Math.asin(width / 2 / outer);
    const wi = Math.asin(width / 2 / inner);
    const hole = [];
    for (let i = 0; i <= 14; i++) hole.push(polar(outer, a0 + wo + (i / 14) * (a1 - a0 - 2 * wo)));
    for (let i = 0; i <= 8; i++) hole.push(polar(inner, a1 - wi - (i / 8) * (a1 - a0 - 2 * wi)));
    holes.push(hole);
  }
  return holes;
}

/** Outline of the escape wheel: club teeth that lock on their front corner. */
export function clubTeeth(teeth, r) {
  const pts = [];
  const step = TAU / teeth;
  const deg = Math.PI / 180;
  for (let t = 0; t < teeth; t++) {
    const a = t * step;
    pts.push(
      polar(r * 0.74, a + 3.4 * deg),
      polar(r, a),
      polar(r * 1.035, a + 4.6 * deg),
      polar(r * 0.93, a + 5.6 * deg),
      polar(r * 0.76, a + 10 * deg),
      polar(r * 0.72, a + 18 * deg),
    );
  }
  return pts;
}

/** Joins geometries of one material into a single mesh. */
export function merge(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ]) {
    const total = parts.reduce((n, g) => n + g.attributes[name].array.length, 0);
    const data = new Float32Array(total);
    let at = 0;
    for (const g of parts) {
      data.set(g.attributes[name].array, at);
      at += g.attributes[name].array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  return out;
}

/** Flat spiral spring whose inner end turns with the balance. */
export class Hairspring {
  constructor(inner, outer, turns, z, height, thickness = 0.035, steps = 540) {
    Object.assign(this, { inner, outer, turns, z, height, thickness, steps });
    const g = (this.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((steps + 1) * 12), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((steps + 1) * 12), 3));
    const index = [];
    for (let i = 0; i < steps; i++) {
      const a = i * 4;
      const b = a + 4;
      for (const [p, q] of [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ])
        index.push(a + p, b + p, b + q, a + p, b + q, a + q);
    }
    g.setIndex(index);
    this.wind(0);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, z), outer * 1.2);
  }

  /** angle: turn of the inner end from rest. The outer end stays put. */
  wind(angle) {
    const { inner, outer, turns, z, height, thickness, steps } = this;
    const pos = this.geometry.attributes.position;
    const nor = this.geometry.attributes.normal;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = turns * TAU * (u - 1) + angle * (1 - u);
      const r = inner + (outer - inner) * u;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const corners = [
        [r - thickness, z],
        [r + thickness, z],
        [r + thickness, z + height],
        [r - thickness, z + height],
      ];
      const normals = [
        [-0.7, -0.7],
        [0.7, -0.7],
        [0.7, 0.7],
        [-0.7, 0.7],
      ];
      corners.forEach(([q, h], k) => {
        pos.setXYZ(i * 4 + k, q * c, q * s, h);
        nor.setXYZ(i * 4 + k, normals[k][0] * c, normals[k][0] * s, normals[k][1]);
      });
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }
}
