// Off-screen WebGL2 renderer for the tests and the demo clip.
import * as THREE from 'three';
import { createCanvas } from 'gl';
import { setupRenderer } from '../src/stage.js';

export function headless(w, h, { antialias = true } = {}) {
  const canvas = createCanvas(w, h);
  const gl = canvas.getContext('webgl2', { antialias });
  if (!gl) throw new Error('WebGL2 is not available');
  const renderer = setupRenderer(new THREE.WebGLRenderer({ canvas, context: gl, antialias }));
  renderer.setSize(w, h, false);
  // The off-screen context has no multisampling of its own, so draw through a target that has.
  const target = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
  const copy = new THREE.ShaderMaterial({
    uniforms: { map: { value: target.texture } },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader:
      'uniform sampler2D map; varying vec2 v; void main() { gl_FragColor = texture2D(map, v);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    depthTest: false,
  });
  const screen = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy);
  quad.frustumCulled = false;
  screen.add(quad);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const draw = (scene, camera) => {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(screen, eye);
  };
  const px = new Uint8Array(w * h * 4);
  const read = (out = new Uint8ClampedArray(w * h * 4)) => {
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let y = 0; y < h; y++) out.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    return out;
  };
  return { renderer, draw, read, w, h };
}
