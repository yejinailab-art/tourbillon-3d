// Renders the demo clip by driving the real page code off screen.
//   node tools/capture.mjs [--from 0] [--to N] [--every 1] [--frames dir] [--out clip.mp4]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { headless } from './headless.mjs';
import { App, VIEWS } from '../src/app.js';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
};
const W = 1080;
const H = 1350;
const FPS = 30;
const every = Number(arg('every', 1));
const dir = resolve(arg('frames', join(tmpdir(), 'tourbillon-frames')));
const out = arg('out', '');
GlobalFonts.registerFromPath(
  join(
    dirname(createRequire(import.meta.url).resolve('pretendard/package.json')),
    'dist/public/static/Pretendard-Bold.otf',
  ),
  'Pre',
);

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const { window: win } = new JSDOM(html, { url: 'http://localhost/' });
const canvas = win.document.getElementById('view');
Object.defineProperty(canvas, 'clientWidth', { value: W });
Object.defineProperty(canvas, 'clientHeight', { value: H });
const gl = headless(W, H);
const app = new App({
  doc: win.document,
  win,
  canvas,
  renderer: gl.renderer,
  now: () => new Date(2026, 0, 5, 3, 42, 0),
  shadow: 4096,
});
const paint = () => gl.draw(app.stage.scene, app.stage.camera);
app.stage.render = () => {};

const smooth = (u) => {
  const c = Math.min(1, Math.max(0, u));
  return c * c * (3 - 2 * c);
};
/** Eases the camera from one view to another over a scene. */
const glide = (a, b) => (u) => {
  const k = smooth(u);
  const mix = (p, q) => p + (q - p) * k;
  app.goal = null;
  app.view.target.set(...a.target.map((v, i) => mix(v, b.target[i])));
  for (const key of ['yaw', 'tilt', 'distance']) app.view[key] = mix(a[key], b[key]);
};

const scenes = [
  {
    secs: 3.6,
    move: glide(
      { target: [0, -8.4, 5], yaw: 0.15, tilt: 0.85, distance: 33 },
      { target: [0, -8.4, 5], yaw: 0.6, tilt: 0.62, distance: 38 },
    ),
  },
  {
    secs: 4.4,
    start: () => {
      app.look(VIEWS.escapement);
      app.setSpeed(2);
    },
    note: '25배 느리게',
    move: glide(
      { target: [0, 0, 4.8], yaw: -0.25, tilt: 0.55, distance: 15.5 },
      { target: [0, 0, 4.8], yaw: 0.2, tilt: 0.3, distance: 13.5 },
    ),
  },
  {
    secs: 5.6,
    start: () => {
      app.look(VIEWS.whole);
      app.setSpeed(0);
    },
    at: (t) => {
      if (t > 0.5) app.apart = app.apartGoal = smooth((t - 0.5) / 3.6);
    },
    move: glide(
      { target: [0, 0, 3], yaw: 0.1, tilt: 0.75, distance: 92 },
      { target: [0, 0, 5], yaw: 0.85, tilt: 1.08, distance: 88 },
    ),
  },
  {
    secs: 3.2,
    at: (t) => {
      app.apart = app.apartGoal = 1 - smooth(t / 2.7);
    },
    move: glide(
      { target: [0, 0, 5], yaw: 0.85, tilt: 1.08, distance: 88 },
      { target: [0, 0, 3], yaw: 0.45, tilt: 0.6, distance: 84 },
    ),
  },
  {
    secs: 3.4,
    start: () => app.showTime(false),
    move: glide(
      { target: [0.4, 2.4, 4], yaw: -0.15, tilt: 0.3, distance: 44 },
      { target: [0.2, 1.6, 4], yaw: 0.1, tilt: 0.42, distance: 47 },
    ),
  },
  {
    secs: 2.6,
    start: () => app.setSpeed(0),
    move: glide(
      { target: [0, 0, 2.6], yaw: 0.3, tilt: 0.42, distance: 92 },
      { target: [0, 0, 2.6], yaw: 0.5, tilt: 0.55, distance: 86 },
    ),
  },
];

mkdirSync(dir, { recursive: true });
const total = scenes.reduce((n, s) => n + Math.round(s.secs * FPS), 0);
const from = Number(arg('from', 0));
const to = Number(arg('to', total));
const flat = createCanvas(W, H);
const x = flat.getContext('2d');
const image = x.createImageData(W, H);
const marks = [];
let n = 0;
for (const s of scenes) {
  const frames = Math.round(s.secs * FPS);
  marks.push(Number((n / FPS).toFixed(2)));
  s.start?.();
  for (let i = 0; i < frames; i++, n++) {
    s.at?.(i / FPS);
    s.move(i / (frames - 1));
    app.frame(1 / FPS);
    if (n < from || n >= to || (n - from) % every) continue;
    paint();
    image.data.set(gl.read());
    x.putImageData(image, 0, 0);
    if (s.note) {
      x.font = '44px Pre';
      x.fillStyle = '#23201b';
      x.fillText(s.note, 60, 1270);
    }
    writeFileSync(join(dir, `f${String(n).padStart(4, '0')}.jpg`), flat.toBuffer('image/jpeg', 97));
  }
}
console.log(JSON.stringify(marks), total, 'frames');
if (out) {
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-framerate',
      String(FPS),
      '-i',
      join(dir, 'f%04d.jpg'),
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-vf',
      'scale=in_range=full:out_range=tv:out_color_matrix=bt709',
      '-movflags',
      '+faststart',
      '-an',
      out,
    ],
    { stdio: 'inherit' },
  );
  if (r.status) process.exit(r.status);
}
process.exit(0);
