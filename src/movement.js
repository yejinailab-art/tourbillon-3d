// Builds the movement as named parts and poses it from calibre.js.
import * as THREE from 'three';
import { AXES, ESCAPEMENT, ESCAPE_TEETH, GEARS as G, TOOTH, pose } from './calibre.js';
import { outline, polar, radii } from './gears.js';
import { Hairspring, capsule, circle, clubTeeth, crossings, lathe, merge, ring, rod, slab } from './shapes.js';
import { makeMaterials } from './materials.js';

const { centre, cage, barrel, third, minute } = AXES;
const deg = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

/** Slot along a long arm, clear of both ends. */
const window = (a, b, ra, rb) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (d < 7) return [];
  const at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  return [capsule(at((ra + 1.4) / d), at(1 - (rb + 1.4) / d), 0.34, 0.34, 8)];
};

const gear = (g, mate, z0, z1, { hub = 0.9, rim = 0.8, spokes = 5, width = 0.55, hole = 0.2 } = {}) => {
  const { root } = radii(g);
  const openings = spokes ? crossings(hub, root - rim, spokes, width) : [];
  return slab(outline(g, mate), [circle(hole, 20), ...openings], z0, z1, 0.02);
};
const leaves = (g, mate, z0, z1) => slab(outline(g, mate, 5), [], z0, z1, 0.02);

/** Screw head with a slot, as [head, slot] geometries. */
const screw = (at, z, r = 0.42, turn = 0.6) => {
  const slot = slab(capsule(polar(r * 0.74, turn), polar(-r * 0.74, turn), 0.06), [], z + 0.13, z + 0.185, 0).translate(
    at[0],
    at[1],
    0,
  );
  return [
    lathe(
      [
        [0, z + 0.18],
        [r * 0.82, z + 0.18],
        [r, z + 0.1],
        [r, z - 0.02],
      ].reverse(),
      at,
      28,
    ),
    slot,
  ];
};
/** Pierced jewel in a polished setting. */
const jewel = (at, z, r = 0.42) => [
  lathe(
    [
      [r * 0.24, z],
      [r * 0.24, z + 0.04],
      [r * 0.55, z + 0.1],
      [r, z + 0.1],
      [r, z],
    ],
    at,
    28,
  ),
  lathe(
    [
      [r, z],
      [r, z + 0.13],
      [r * 1.32, z + 0.13],
      [r * 1.42, z + 0.06],
      [r * 1.42, z],
    ],
    at,
    28,
  ),
];

export class Movement {
  constructor() {
    this.group = new THREE.Group();
    this.materials = makeMaterials();
    this.parts = new Map(); // id -> { node, lift, meshes }
    this.moving = {};
    this.build();
    this.set(0);
  }

  /** Adds a part. `lift` is how far it travels when the movement is taken apart. */
  part(id, lift, layers, { at = [0, 0], parent = this.group } = {}) {
    const node = new THREE.Group();
    node.name = id;
    node.position.set(at[0], at[1], 0);
    const spin = new THREE.Group();
    node.add(spin);
    const meshes = [];
    for (const [material, list] of Object.entries(layers)) {
      const mesh = new THREE.Mesh(merge(list), this.materials[material]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.part = id;
      spin.add(mesh);
      meshes.push(mesh);
    }
    parent.add(node);
    this.parts.set(id, { node, spin, lift, meshes });
    this.moving[id] = spin;
    return node;
  }

  build() {
    this.base();
    this.train();
    this.bridges();
    this.carriage();
    this.face();
  }

  base() {
    const screws = [0, 1, 2, 3, 4, 5].map((k) => polar(16.9, (k * 60 + 30) * deg));
    const heads = screws.map((p, k) => screw(p, 1.2, 0.5, k));
    const bar = [slab(capsule([-7.2, cage[1]], [7.2, cage[1]], 1.15), [circle(0.5, 24, cage)], 0.15, 0.85)];
    const seats = [barrel, centre, third].map((p) => jewel(p, 1.2, 0.5));
    const low = jewel(cage, 0.85, 0.5);
    this.part('plate', -9, {
      plate: [slab(circle(18, 160), [circle(6.4, 96, cage)], 0, 1.2, 0.09), ...bar],
      satin: [ring(17.25, 18, 1.2, 1.32, 0.03, 160)],
      blue: heads.map((h) => h[0]),
      ink: heads.map((h) => h[1]),
      ruby: [...seats, low].map((j) => j[0]),
      brass: [...seats, low].map((j) => j[1]),
    });
  }

  train() {
    const drum = radii(G.barrel).root - 0.35;
    this.part(
      'barrel',
      -5.4,
      {
        brass: [
          slab(outline(G.barrel, G.centrePinion), [circle(0.5, 24)], 1.55, 2.05, 0.02),
          lathe(
            [
              [0.5, 3.15],
              [drum - 0.12, 3.15],
              [drum, 3.03],
              [drum, 2.05],
            ].reverse(),
            [0, 0],
            120,
          ),
        ],
        satin: [ring(drum - 1.5, drum - 1.25, 3.15, 3.2, 0.01, 120), ring(2.1, 2.25, 3.15, 3.2, 0.01, 80)],
        steel: [
          rod(0.5, 1.3, 4.35),
          lathe(
            [
              [1.3, 3.15],
              [1.3, 3.3],
              [1.1, 3.36],
              [0.5, 3.36],
            ],
            [0, 0],
            48,
          ),
        ],
      },
      { at: barrel },
    );
    this.part(
      'centre',
      -1.6,
      {
        brass: [gear(G.centreWheel, G.thirdPinion, 3.6, 3.9, { hub: 1.25 })],
        steel: [
          leaves(G.centrePinion, G.barrel, 1.45, 2.3),
          rod(0.42, 1.2, 5.1),
          lathe(
            [
              [0.8, 3.45],
              [0.8, 4.0],
              [0.6, 4.05],
              [0.4, 4.05],
            ],
            [0, 0],
            32,
          ),
        ],
      },
      { at: centre },
    );
    this.part(
      'third',
      -3.6,
      {
        brass: [gear(G.thirdWheel, G.cagePinion, 2.42, 2.68, { hub: 1.15 })],
        steel: [
          leaves(G.thirdPinion, G.centreWheel, 3.35, 4.1),
          rod(0.3, 1.2, 4.4),
          lathe(
            [
              [0.7, 2.3],
              [0.7, 2.8],
              [0.5, 2.86],
              [0.28, 2.86],
            ],
            [0, 0],
            32,
          ),
        ],
      },
      { at: third },
    );
  }

  bridges() {
    // The fixed wheel sits on its own cock, above the third wheel.
    const feet = [150, 205, 262].map((a) => polar(7.35, a * deg));
    const held = feet.map((p, k) => screw(p, 3.28, 0.42, k));
    this.part(
      'fixed',
      2,
      {
        satin: [
          ...feet.map((p) => slab(capsule(polar(2.6, Math.atan2(p[1], p[0])), p, 0.5, 0.75), [], 3.0, 3.28, 0.03)),
          ring(1.5, 3.05, 3.0, 3.28),
          ...feet.map((p) => rod(0.6, 1.2, 3.05, p)),
        ],
        rose: [slab(outline(G.fixedWheel, G.escapePinion), [circle(2.35, 80)], 3.3, 3.6, 0.02)],
        blue: held.map((h) => h[0]),
        ink: held.map((h) => h[1]),
      },
      { at: cage },
    );

    const foot = [
      [-6.6, 15.6],
      [10.9, 2.6],
      [-11.2, -3.4],
    ];
    const arms = [
      [foot[0], barrel, 1.05, 1.25],
      [barrel, foot[2], 1.25, 1.05],
      [barrel, centre, 1.25, 1.3],
      [centre, third, 1.3, 0.95],
      [third, foot[1], 0.95, 1.05],
      [centre, minute, 1.3, 0.75],
    ];
    const heads = foot.map((p, k) => screw(p, 4.72, 0.55, k * 1.1));
    const seats = [jewel(centre, 4.72, 0.55), jewel(third, 4.72, 0.42)];
    this.part('bridge', 6.5, {
      bridge: [
        ...arms.map(([a, b, ra, rb]) => slab(capsule(a, b, ra, rb), window(a, b, ra, rb), 4.3, 4.72, 0.05)),
        ...foot.map((p) => rod(0.85, 1.2, 4.32, p, 32)),
      ],
      blue: heads.map((h) => h[0]),
      ink: heads.map((h) => h[1]),
      ruby: seats.map((j) => j[0]),
      brass: seats.map((j) => j[1]),
    });

    const ratchet = { teeth: 40, module: 0.15, pinion: false };
    const cap = screw([0, 0], 5.12, 0.8, 0.3);
    this.part(
      'ratchet',
      10,
      {
        steel: [slab(outline(ratchet, { teeth: 14, module: 0.15, pinion: true }), [circle(0.4, 20)], 4.78, 5.1, 0.02)],
        satin: [ring(1.2, 2.3, 5.1, 5.13, 0.005, 64)],
        blue: [cap[0]],
        ink: [cap[1]],
      },
      { at: barrel },
    );
  }

  carriage() {
    const { escapeAt, leverAt, escapeRadius, fork, jewel: pin } = ESCAPEMENT;
    const root = (this.carriageNode = new THREE.Group());
    root.position.set(cage[0], cage[1], 0);
    this.group.add(root);
    const inCage = { parent: root };
    const posts = [60, 180, 300].map((a) => polar(5.25, a * deg));
    const arm = (p, z0, z1, a, b) => slab(capsule([0, 0], p, a, b), [], z0, z1, 0.04);

    const low = jewel([escapeAt, 0], 4.2, 0.3);
    this.part(
      'cageLower',
      6,
      {
        steel: [
          ring(4.95, 5.5, 4.0, 4.2, 0.04, 120),
          ...posts.map((p) => arm(p, 4.0, 4.2, 0.75, 0.36)),
          slab(capsule([0, 0], [5.1, 0], 0.75, 0.42), [circle(0.12, 12, [escapeAt, 0])], 4.0, 4.2, 0.04),
          ...posts.map((p) => rod(0.17, 4.2, 7.3, p)),
          leaves(G.cagePinion, G.thirdWheel, 2.15, 2.95),
          rod(0.34, 0.9, 4.05),
        ],
        ruby: [low[0]],
        brass: [low[1]],
      },
      inCage,
    );

    // Phase that puts a tooth on the upper pallet after an odd beat, the lower after an even one.
    const phase = 150 * deg + TOOTH / 2;
    const teeth = clubTeeth(ESCAPE_TEETH, escapeRadius).map(([x, y]) => [
      x * Math.cos(phase) - y * Math.sin(phase),
      x * Math.sin(phase) + y * Math.cos(phase),
    ]);
    this.part(
      'escapeWheel',
      9.5,
      {
        brass: [slab(teeth, [circle(0.1, 12), ...crossings(0.32, 0.92, 4, 0.17, 0.3)], 4.82, 4.98, 0.012)],
      },
      { at: [escapeAt, 0], ...inCage },
    );
    this.part(
      'escapePinion',
      9.5,
      { steel: [leaves(G.escapePinion, G.fixedWheel, 3.25, 3.68), rod(0.1, 3.1, 5.3)] },
      { at: [escapeAt, 0], ...inCage },
    );

    const pallets = [1, -1].map((s) =>
      sub([escapeAt - escapeRadius * Math.cos(30 * deg), s * escapeRadius * Math.sin(30 * deg)], [leverAt, 0]),
    );
    const stone = ([x, y]) => {
      const out = Math.atan2(y, x);
      const tip = [x + 0.03, y - Math.sign(y) * 0.02];
      const back = [
        tip[0] - 0.5 * Math.cos(out - Math.sign(y) * 1.25),
        tip[1] - 0.5 * Math.sin(out - Math.sign(y) * 1.25),
      ];
      return slab(capsule(back, tip, 0.075), [], 4.84, 5.02, 0.01);
    };
    this.part(
      'lever',
      12,
      {
        satin: [
          ...pallets.map(([x, y]) => slab(capsule([0, 0], [x - 0.16, y * 1.12], 0.2, 0.13), [], 4.86, 5.0, 0.015)),
          slab(capsule([0, 0], [-fork + 0.32, 0], 0.17, 0.12), [], 4.86, 5.0, 0.015),
          ...[1, -1].map((s) =>
            slab(capsule([-fork + 0.32, s * 0.05], [-fork - 0.06, s * 0.17], 0.09, 0.055), [], 4.86, 5.0, 0.01),
          ),
          rod(0.07, 4.2, 5.25),
        ],
        ruby: pallets.map(stone),
      },
      { at: [leverAt, 0], ...inCage },
    );

    const legs = [
      [4.85, 1.85],
      [4.85, -1.85],
    ];
    const caps = [jewel([escapeAt, 0], 5.36, 0.24), jewel([leverAt, 0], 5.36, 0.22)];
    const bolts = legs.map((p) => screw(p, 5.36, 0.24, 0.4));
    this.part(
      'escapeCock',
      14.5,
      {
        rose: [
          slab(capsule([escapeAt, 0], [leverAt, 0], 0.38, 0.34), [], 5.2, 5.36, 0.025),
          ...legs.map((p) => slab(capsule([escapeAt, 0], p, 0.36, 0.3), [], 5.2, 5.36, 0.025)),
          ...legs.map((p) => rod(0.2, 4.2, 5.22, p)),
        ],
        ruby: caps.map((j) => j[0]),
        brass: caps.map((j) => j[1]),
        blue: bolts.map((b) => b[0]),
        ink: bolts.map((b) => b[1]),
      },
      inCage,
    );

    const weights = [35, 145, 215, 325].map((a) => polar(3.72, a * deg));
    this.part(
      'balance',
      17.5,
      {
        rose: [
          ring(3.42, 3.85, 5.95, 6.35, 0.04, 120),
          slab(capsule([-3.5, 0], [0, 0], 0.2, 0.42), [], 6.05, 6.25, 0.03),
          slab(capsule([3.5, 0], [0, 0], 0.2, 0.42), [], 6.05, 6.25, 0.03),
        ],
        steel: [
          lathe(
            [
              [0.42, 6.25],
              [0.42, 6.6],
              [0.3, 6.66],
              [0.1, 6.66],
            ],
            [0, 0],
            28,
          ),
        ],
        blue: weights.map((p) => screw(p, 6.33, 0.17, 1)[0]),
      },
      inCage,
    );
    // Staff and roller turn with the balance; the ruby pin flips the lever.
    this.part(
      'roller',
      17.5,
      {
        steel: [
          rod(0.1, 4.25, 7.45),
          lathe(
            [
              [0.1, 5.42],
              [0.55, 5.42],
              [0.55, 5.56],
              [0.1, 5.56],
            ],
            [0, 0],
            36,
          ),
        ],
        ruby: [slab(capsule([pin - 0.015, 0], [pin + 0.015, 0], 0.075), [], 4.84, 5.45, 0.01)],
      },
      inCage,
    );

    this.spring = new Hairspring(0.5, 2.25, 9, 6.75, 0.2);
    const node = this.part(
      'hairspring',
      21,
      { blue: [slab(capsule([2.25, 0], [2.7, 0], 0.13), [], 6.7, 7.32, 0.02)] },
      inCage,
    );
    const coil = new THREE.Mesh(this.spring.geometry, this.materials.blue);
    coil.castShadow = true;
    coil.userData.part = 'hairspring';
    node.children[0].add(coil);
    this.parts.get('hairspring').meshes.push(coil);

    const top = jewel([0, 0], 7.5, 0.42);
    const tops = posts.map((p, k) => screw(p, 7.5, 0.27, k));
    this.part(
      'cageUpper',
      24.5,
      {
        steel: [
          ...posts.map((p) => arm(p, 7.3, 7.5, 0.6, 0.27)),
          slab(capsule([0, 0], [2.7, 0], 0.6, 0.18), [], 7.3, 7.5, 0.04),
        ],
        ruby: [top[0]],
        brass: [top[1]],
        blue: tops.map((t) => t[0]),
        ink: tops.map((t) => t[1]),
      },
      inCage,
    );
    // The carriage turns once a minute, so one arm carries the seconds hand.
    this.part(
      'seconds',
      27,
      {
        blue: [
          slab(capsule([0.7, 0], [6.15, 0], 0.13, 0.05), [], 7.72, 7.82, 0.015),
          rod(0.13, 7.4, 7.74, [0.9, 0], 16),
          rod(0.13, 7.4, 7.74, [2.55, 0], 16),
        ],
      },
      inCage,
    );
  }

  face() {
    const inner = 5.75;
    const outer = 7.1;
    const marks = Array.from({ length: 12 }, (_, h) => {
      const a = 90 * deg - h * 30 * deg;
      const long = h % 3 === 0;
      return slab(capsule(polar(long ? 6.0 : 6.2, a), polar(6.72, a), long ? 0.13 : 0.085), [], 7.18, 7.32, 0.02);
    });
    const ticks = Array.from({ length: 60 }, (_, m) =>
      slab(capsule(polar(6.88, m * 6 * deg), polar(6.99, m * 6 * deg), 0.018, 0.018, 3), [], 7.18, 7.186, 0),
    );
    const legs = [80, 200, 330].map((a) => polar(6.45, a * deg));
    this.part(
      'dial',
      23,
      {
        dial: [ring(inner, outer, 7.0, 7.18, 0.04, 140)],
        steel: [ring(outer, outer + 0.16, 6.95, 7.24, 0.03, 140), ring(inner - 0.14, inner, 6.95, 7.24, 0.03, 140)],
        blue: marks,
        ink: ticks,
        satin: legs.map((p) => rod(0.18, 4.72, 7.0, p)),
      },
      { at: centre },
    );
    this.part(
      'minuteWheel',
      17,
      {
        brass: [gear(G.minuteWheel, G.cannon, 5.2, 5.45, { hub: 0.7, rim: 0.5, spokes: 4, width: 0.4 })],
        steel: [leaves(G.minutePinion, G.hourWheel, 5.45, 6.25), rod(0.2, 4.7, 6.35)],
      },
      { at: minute },
    );
    this.part(
      'cannon',
      13,
      { steel: [leaves(G.cannon, G.minuteWheel, 5.1, 5.6), rod(0.36, 5.6, 8.05)] },
      { at: centre },
    );
    this.part(
      'hourWheel',
      20,
      {
        brass: [
          gear(G.hourWheel, G.minutePinion, 5.9, 6.15, { hub: 0.95, rim: 0.5, spokes: 4, width: 0.42, hole: 0.4 }),
        ],
        steel: [slab(circle(0.62, 32), [circle(0.4, 32)], 6.15, 7.62, 0.02)],
      },
      { at: centre },
    );
    const hand = (len, z, w, r) => [
      slab(capsule([0, 0], [0, len], w, 0.05), [circle(r * 0.5, 20)], z, z + 0.12, 0.03),
      slab(capsule([0, 0], [0, -1.4], w * 0.9, w * 0.55), [circle(r * 0.5, 20)], z, z + 0.12, 0.03),
      slab(circle(r, 32), [circle(r * 0.5, 20)], z - 0.03, z + 0.16, 0.03),
    ];
    this.part('hourHand', 26.5, { blue: hand(4.1, 7.5, 0.24, 0.75) }, { at: centre });
    this.part(
      'minuteHand',
      29.5,
      {
        blue: hand(6.1, 7.86, 0.2, 0.62),
        steel: [
          lathe(
            [
              [0.3, 7.95],
              [0.3, 8.1],
              [0.2, 8.17],
              [0, 8.17],
            ],
            [0, 0],
            24,
          ),
        ],
      },
      { at: centre },
    );
  }

  /** seconds: running time of the escapement. clock: time shown, in seconds since 12:00. */
  set(seconds, clock = seconds) {
    const p = (this.pose = pose(seconds, clock));
    const m = this.moving;
    m.barrel.rotation.z = p.barrel;
    m.centre.rotation.z = p.centre;
    m.third.rotation.z = p.third;
    this.carriageNode.rotation.z = p.cage;
    m.escapeWheel.rotation.z = p.escapeInCage;
    m.escapePinion.rotation.z = p.escapePinion;
    m.lever.rotation.z = p.lever;
    m.balance.rotation.z = p.balance;
    m.roller.rotation.z = p.balance;
    this.spring.wind(p.balance);
    m.minuteWheel.rotation.z = p.minuteWheel;
    m.cannon.rotation.z = p.minuteHand;
    m.hourWheel.rotation.z = p.hourWheel;
    m.hourHand.rotation.z = p.hourHand;
    m.minuteHand.rotation.z = p.minuteHand;
  }

  /** amount 0..1. Parts leave from the top down, a little after each other. */
  explode(amount, spread = 1) {
    for (const { node, lift } of this.parts.values()) {
      const order = lift > 0 ? 1 - lift / 30 : 0.6;
      const u = Math.min(1, Math.max(0, amount * 1.45 - order * 0.45));
      node.position.z = lift * spread * u * u * (3 - 2 * u);
    }
  }
}
