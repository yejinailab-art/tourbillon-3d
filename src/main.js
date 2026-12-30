import * as THREE from 'three';
import { App } from './app.js';
import { setupRenderer } from './stage.js';

const note = document.getElementById('note');
try {
  const canvas = document.getElementById('view');
  const renderer = setupRenderer(
    new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }),
  );
  const app = new App({
    doc: document,
    win: window,
    canvas,
    renderer,
    now: () => new Date(),
    shadow: window.innerWidth < 700 ? 1024 : 2048,
  });
  note.remove();
  let last = performance.now();
  const loop = (t) => {
    app.frame((t - last) / 1000);
    last = t;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
} catch (e) {
  console.error(e);
  note.textContent = `이 브라우저에서 3D 화면을 열지 못했어요: ${e.message}`;
}
