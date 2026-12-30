// Page logic: time, orbit, taking apart, picking. The renderer is passed in, so
// the tests can run the same code off screen.
import * as THREE from 'three';
import { Stage } from './stage.js';
import { PARTS, ownerOf } from './parts.js';
import { AXES, BEAT_HZ } from './calibre.js';

export const SPEEDS = [
  { rate: 1, name: '실제 속도' },
  { rate: 0.2, name: '5배 느리게' },
  { rate: 0.04, name: '25배 느리게' },
];
export const VIEWS = {
  whole: { name: '전체', target: [0, 0, 3], yaw: 0.35, tilt: 0.55, distance: 92 },
  carriage: { name: '캐리지', target: [0, -8.4, 5], yaw: 0.45, tilt: 0.72, distance: 38 },
  // Rides along on the carriage with the covering parts taken off.
  escapement: {
    name: '탈진기',
    ride: 2.35,
    target: [0, 0, 4.8],
    yaw: 0,
    tilt: 0.3,
    distance: 15,
    hide: [
      'cageUpper',
      'seconds',
      'hairspring',
      'balance',
      'escapeCock',
      'dial',
      'bridge',
      'cannon',
      'minuteWheel',
      'hourWheel',
      'hourHand',
      'minuteHand',
    ],
  },
  train: { name: '톱니', target: [1.4, -0.6, 3], yaw: -0.3, tilt: 0.3, distance: 46 },
};
const SHOWROOM = 10 * 3600 + 8 * 60;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class App {
  /** env: { doc, win, canvas, renderer, now } — now() returns a Date */
  constructor(env) {
    Object.assign(this, env);
    this.stage = new Stage(this.renderer, { shadow: env.shadow || 2048 });
    this.running = 0; // seconds the escapement has run
    this.offset = 0; // clock minus running
    this.goalOffset = 0;
    this.rate = 1;
    this.apart = 0;
    this.apartGoal = 0;
    this.selected = null;
    this.goal = null;
    this.glow = new Map();
    this.view = { ...VIEWS.whole, target: new THREE.Vector3(...VIEWS.whole.target) };
    this.live = false;
    this.ride = 0;
    this.controls();
    this.pointer();
    this.showTime(true);
    this.resize();
    this.win.addEventListener('resize', () => this.resize());
  }

  $(id) {
    return this.doc.getElementById(id);
  }

  controls() {
    const group = (host, items, on) => {
      const buttons = items.map(([key, name]) => {
        const b = this.doc.createElement('button');
        b.type = 'button';
        b.textContent = name;
        b.dataset.key = key;
        b.addEventListener('click', () => on(key));
        host.append(b);
        return b;
      });
      return (key) => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === String(key))));
    };
    this.markSpeed = group(
      this.$('speed'),
      SPEEDS.map((s, i) => [String(i), s.name]),
      (i) => this.setSpeed(Number(i)),
    );
    this.markView = group(
      this.$('views'),
      Object.entries(VIEWS).map(([k, v]) => [k, v.name]),
      (k) => this.goTo(k),
    );
    this.markTime = group(
      this.$('time'),
      [
        ['show', '10시 8분'],
        ['now', '지금 시각'],
      ],
      (k) => this.showTime(k === 'show'),
    );
    this.markPart = group(
      this.$('parts'),
      PARTS.map((p) => [p.id, p.name]),
      (id) => this.select(this.selected === id ? null : id),
    );
    this.markSpeed(0);
    this.markView('whole');
    const slider = this.$('apart');
    slider.addEventListener('input', () => this.takeApart(Number(slider.value) / 100));
    this.$('sound').addEventListener('click', () => this.toggleSound());
    this.doc.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.select(null);
    });
  }

  setSpeed(i) {
    this.rate = SPEEDS[i].rate;
    this.markSpeed(i);
    if (this.live && this.rate !== 1) this.showTime(true); // slow motion cannot show the real time
  }

  /** Showroom time, or the visitor's own clock. */
  showTime(showroom) {
    this.live = !showroom;
    this.markTime(showroom ? 'show' : 'now');
    if (this.live) {
      this.rate = 1;
      this.markSpeed(0);
      this.wind(this.wallClock());
    } else {
      this.wind(SHOWROOM);
    }
  }

  wallClock() {
    const d = this.now();
    return (d.getHours() % 12) * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000;
  }

  /** Turns the hands to a time the short way round; the whole train goes along. */
  wind(clock) {
    const half = 6 * 3600;
    const gap = clock - (this.running + this.offset);
    this.goalOffset = this.offset + ((((gap + half) % (2 * half)) + 2 * half) % (2 * half)) - half;
    if (!this.started) this.offset = this.goalOffset;
    this.started = true;
  }

  takeApart(amount) {
    this.apartGoal = clamp(amount, 0, 1);
    this.$('apart').value = String(Math.round(this.apartGoal * 100));
  }

  goTo(key) {
    const v = VIEWS[key];
    this.look(v);
    this.goal = { target: new THREE.Vector3(...v.target), yaw: v.yaw, tilt: v.tilt, distance: v.distance * this.fit() };
    this.markView(key);
  }

  look({ ride = 0, hide = [] }) {
    if (ride !== this.ride) {
      // Swap between the watch's frame and the carriage's without a jump.
      const cage = this.stage.movement.pose.cage;
      const turn = Math.atan2(Math.sin(cage), Math.cos(cage));
      this.view.yaw += ride ? -turn : turn;
      this.view.target.set(...(ride ? [0, 0] : AXES.cage), this.view.target.z);
      this.ride = ride;
    }
    for (const [id, part] of this.stage.movement.parts) part.node.visible = !hide.includes(id);
  }

  /** Narrow screens stand further back. */
  fit() {
    return Math.max(1, 0.95 / this.stage.camera.aspect);
  }

  select(id) {
    for (const [mesh, material] of this.glow) mesh.material = material;
    this.glow.clear();
    this.selected = id;
    this.markPart(id);
    const card = this.$('card');
    card.hidden = !id;
    if (!id) return;
    const part = PARTS.find((p) => p.id === id);
    this.$('card-name').textContent = part.name;
    this.$('card-text').textContent = part.text;
    this.$('card-figure').textContent = part.figure;
    for (const pid of [part.id, ...(part.also || [])]) {
      for (const mesh of this.stage.movement.parts.get(pid).meshes) {
        const lit = mesh.material.clone();
        lit.emissive.set('#ff7a1a');
        lit.emissiveIntensity = 0.28;
        this.glow.set(mesh, mesh.material);
        mesh.material = lit;
      }
    }
  }

  /** x and y are -1..1 across the canvas. */
  pick(x, y) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(x, y), this.stage.camera);
    this.stage.movement.group.updateMatrixWorld(true);
    const hit = ray
      .intersectObject(this.stage.movement.group, true)
      .find((h) => h.object.userData.part && this.stage.movement.parts.get(h.object.userData.part).node.visible);
    const owner = hit && ownerOf(hit.object.userData.part);
    return owner ? owner.id : null;
  }

  pointer() {
    const c = this.canvas;
    const down = new Map();
    let moved = 0;
    let gap = 0;
    c.addEventListener('pointerdown', (e) => {
      if (!down.size) moved = 0;
      down.set(e.pointerId, [e.clientX, e.clientY]);
      c.setPointerCapture?.(e.pointerId);
      gap = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const old = down.get(e.pointerId);
      if (!old) return;
      const dx = e.clientX - old[0];
      const dy = e.clientY - old[1];
      down.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 6) return;
      this.goal = null;
      this.markView('');
      if (down.size === 1) {
        this.view.yaw -= dx * 0.007;
        this.view.tilt = clamp(this.view.tilt - dy * 0.006, 0, 1.45);
        return;
      }
      const [a, b] = [...down.values()];
      const now = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) this.zoom(gap / now);
      gap = now;
    });
    const up = (e) => {
      const at = down.get(e.pointerId);
      down.delete(e.pointerId);
      gap = 0;
      if (!at || moved >= 6 || down.size || e.type === 'pointercancel') return;
      const box = c.getBoundingClientRect();
      this.select(this.pick(((at[0] - box.left) / box.width) * 2 - 1, 1 - ((at[1] - box.top) / box.height) * 2));
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.goal = null;
        this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0016));
      },
      { passive: false },
    );
  }

  zoom(by) {
    this.view.distance = clamp(this.view.distance * by, 18, 240);
  }

  toggleSound() {
    const Audio = this.win.AudioContext || this.win.webkitAudioContext;
    if (!this.audio && Audio) this.audio = new Audio();
    this.ticking = !this.ticking && !!this.audio;
    if (this.ticking) this.audio.resume();
    this.$('sound').setAttribute('aria-pressed', String(this.ticking));
  }

  /** One short click: two filtered bursts, a little different for tick and tock. */
  tick(even) {
    const a = this.audio;
    const n = Math.floor(a.sampleRate * 0.03);
    const buffer = a.createBuffer(1, n, a.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.11));
    const src = a.createBufferSource();
    src.buffer = buffer;
    const band = a.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = even ? 4300 : 3500;
    band.Q.value = 3;
    const gain = a.createGain();
    gain.gain.value = 0.35;
    src.connect(band).connect(gain).connect(a.destination);
    src.start();
  }

  resize() {
    const w = this.canvas.clientWidth || this.win.innerWidth;
    const h = this.canvas.clientHeight || this.win.innerHeight;
    this.renderer.setPixelRatio(Math.min(2, this.win.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    const before = this.stage.camera.aspect;
    this.stage.resize(w, h);
    if (!this.sized || Math.abs(before - w / h) > 0.2) {
      this.view.distance = VIEWS.whole.distance * this.fit();
      this.sized = true;
    }
  }

  frame(dt) {
    dt = Math.min(dt, 0.1);
    const beat = Math.floor(this.running * 2 * BEAT_HZ);
    this.running += dt * this.rate;
    if (this.live) this.wind(this.wallClock());
    const left = this.goalOffset - this.offset;
    this.offset = Math.abs(left) < 0.02 ? this.goalOffset : this.offset + left * (1 - Math.exp(-dt * 2.6));
    const next = Math.floor(this.running * 2 * BEAT_HZ);
    if (this.ticking && next !== beat) this.tick(next % 2 === 0);

    const ease = 1 - Math.exp(-dt * 5);
    this.apart += (this.apartGoal - this.apart) * ease;
    if (Math.abs(this.apart - this.apartGoal) < 0.0005) this.apart = this.apartGoal;
    const v = this.view;
    if (this.goal) {
      const g = this.goal;
      v.target.lerp(g.target, ease);
      for (const k of ['yaw', 'tilt', 'distance']) v[k] += (g[k] - v[k]) * ease;
      if (Math.abs(v.distance - g.distance) < 0.02 && v.target.distanceTo(g.target) < 0.01) this.goal = null;
    }
    this.stage.movement.set(this.running, this.running + this.offset);
    this.stage.explode(this.apart);
    // A tall stack of parts needs a higher and more distant look.
    const lift = this.apart * 9;
    const cage = this.stage.movement.pose.cage;
    const at = this.ride
      ? [AXES.cage[0] + this.ride * Math.cos(cage), AXES.cage[1] + this.ride * Math.sin(cage)]
      : [0, 0];
    this.stage.aim({
      target: new THREE.Vector3(v.target.x + at[0], v.target.y + at[1], v.target.z + lift),
      yaw: v.yaw + (this.ride ? cage : 0),
      tilt: v.tilt,
      distance: v.distance * (1 + this.apart * 0.62),
    });
    this.stage.render();
  }
}
