import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { headless } from '../tools/headless.mjs';
import { App, VIEWS } from '../src/app.js';
import { PARTS } from '../src/parts.js';

const W = 400;
const H = 500;
function boot(date = new Date(2026, 0, 5, 15, 40, 20)) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(
    /<script[\s\S]*?<\/script>/g,
    '',
  );
  const { window: win } = new JSDOM(html, { url: 'http://localhost/' });
  const canvas = win.document.getElementById('view');
  Object.defineProperty(canvas, 'clientWidth', { value: W });
  Object.defineProperty(canvas, 'clientHeight', { value: H });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H });
  const gl = headless(W, H);
  const app = new App({ doc: win.document, win, canvas, renderer: gl.renderer, now: () => date, shadow: 512 });
  const press = (text) => {
    const b = [...win.document.querySelectorAll('button')].find((n) => n.textContent === text);
    assert.ok(b, `no button ${text}`);
    b.click();
    return b;
  };
  const fire = (type, x, y, id = 1) => {
    const e = new win.MouseEvent(type, { clientX: x, clientY: y, bubbles: true });
    Object.defineProperty(e, 'pointerId', { value: id });
    canvas.dispatchEvent(e);
  };
  return { app, win, doc: win.document, gl, press, fire };
}
const { app, win, doc, gl, press, fire } = boot();
test.after(() => win.close());
// Moves time without drawing; pictures are only made where a test looks at them.
const run = (n) => {
  const { render } = app.stage;
  app.stage.render = () => {};
  for (let i = 0; i < n; i++) app.frame(1 / 30);
  app.stage.render = render;
};

test('the picture is drawn and changes as the movement runs', () => {
  const seen = () => {
    app.frame(1 / 30);
    return gl.read();
  };
  const a = seen();
  run(10);
  const b = seen();
  const colours = new Set();
  let changed = 0;
  for (let i = 0; i < a.length; i += 4) {
    colours.add((a[i] >> 3) * 1024 + (a[i + 1] >> 3) * 32 + (a[i + 2] >> 3));
    if (Math.abs(a[i] - b[i]) > 12) changed++;
  }
  assert.ok(colours.size > 400, `${colours.size} colours`);
  assert.ok(changed > 200, `${changed} pixels changed`);
  assert.equal(gl.renderer.getContext().getError(), 0);
});

test('own clock: the hands follow the date that is passed in', () => {
  press('지금 시각');
  run(240);
  const p = app.stage.movement.pose;
  assert.ok(Math.abs(-p.minuteHand / (Math.PI * 2) - (3 + (40 + 20 / 60) / 60)) < 0.001);
  assert.equal(press('지금 시각').getAttribute('aria-pressed'), 'true');
});

test('slow motion leaves the real clock and slows the balance', () => {
  press('25배 느리게');
  assert.equal(app.live, false);
  const before = app.running;
  run(30);
  assert.ok(Math.abs(app.running - before - 0.04) < 1e-6);
  press('실제 속도');
});

test('the slider takes the movement apart and puts it back exactly', () => {
  const { parts } = app.stage.movement;
  const slider = doc.getElementById('apart');
  slider.value = '100';
  slider.dispatchEvent(new doc.defaultView.Event('input'));
  run(90);
  const z = [...parts.values()].map((p) => p.node.position.z);
  assert.ok(Math.max(...z) > 25 && Math.min(...z) < -5);
  app.takeApart(0);
  run(90);
  for (const p of parts.values()) assert.equal(Math.abs(p.node.position.z), 0);
});

test('every part in the list has a card and lights up its own meshes only', () => {
  for (const part of PARTS) {
    press(part.name);
    assert.equal(doc.getElementById('card').hidden, false);
    assert.equal(doc.getElementById('card-name').textContent, part.name);
    const lit = [...app.glow.keys()].map((m) => m.userData.part);
    assert.ok(lit.length && lit.every((id) => id === part.id || part.also?.includes(id)));
  }
  const named = PARTS.flatMap((p) => [p.id, ...(p.also || [])]).sort();
  assert.deepEqual(named, [...app.stage.movement.parts.keys()].sort());
  app.select(null);
  assert.equal(app.glow.size, 0);
  assert.equal(doc.getElementById('card').hidden, true);
});

test('tapping picks a part, dragging turns the view instead', () => {
  app.goTo('carriage');
  run(200);
  fire('pointerdown', W / 2, H / 2);
  fire('pointerup', W / 2, H / 2);
  assert.ok(app.selected, 'something in the middle of the carriage is hit');
  app.select(null);
  const { yaw } = app.view;
  fire('pointerdown', 100, 100);
  fire('pointermove', 180, 130);
  fire('pointerup', 180, 130);
  assert.notEqual(app.view.yaw, yaw);
  assert.equal(app.selected, null);
});

test('the escapement view rides on the carriage and gives the covers back afterwards', () => {
  const { parts } = app.stage.movement;
  press('탈진기');
  run(150);
  assert.deepEqual(
    VIEWS.escapement.hide.filter((id) => parts.get(id).node.visible),
    [],
  );
  const eye = () => app.stage.movement.carriageNode.worldToLocal(app.stage.camera.position.clone());
  const a = eye();
  run(90);
  assert.ok(a.distanceTo(eye()) < 0.05, 'the camera keeps its place on the carriage');
  press('전체');
  assert.ok([...parts.values()].every((p) => p.node.visible));
});
