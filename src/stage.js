// Scene, light and camera around the movement. Works with any WebGLRenderer.
import * as THREE from 'three';
import { Movement } from './movement.js';
import { studio } from './materials.js';

export const BACKDROP = '#dccbad';

export function setupRenderer(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;
  return renderer;
}

export class Stage {
  constructor(renderer, { shadow = 2048 } = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BACKDROP);
    this.scene.environment = studio(renderer);
    this.scene.environmentIntensity = 0.95;
    this.movement = new Movement();
    this.scene.add(this.movement.group);

    const key = (this.key = new THREE.DirectionalLight('#fff1dc', 1.7));
    key.position.set(-16, 24, 44);
    key.castShadow = true;
    key.shadow.mapSize.set(shadow, shadow);
    Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 110 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.03;
    key.shadow.radius = 4;
    this.scene.add(key);

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.ShadowMaterial({ color: '#4a3d2c', opacity: 0.26 }),
    );
    this.floor.position.z = -1.4;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 400);
    this.view = { target: new THREE.Vector3(0, 0, 3), yaw: -0.35, tilt: 0.62, distance: 88 };
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** yaw turns around the movement, tilt 0 looks straight down on the dial. */
  aim({ target, yaw, tilt, distance } = this.view) {
    const flat = Math.sin(tilt) * distance;
    this.camera.up.set(0, 0, 1);
    if (tilt < 0.02) this.camera.up.set(Math.sin(-yaw), Math.cos(yaw), 0);
    this.camera.position.set(
      target.x + Math.sin(yaw) * flat,
      target.y - Math.cos(yaw) * flat,
      target.z + Math.cos(tilt) * distance,
    );
    this.camera.lookAt(target);
    // The studio walks around with the viewer, so the metal never goes flat.
    this.scene.environmentRotation.z = yaw - 0.45;
  }

  explode(amount, spread = 1) {
    this.movement.explode(amount, spread);
    this.floor.position.z = -1.4 - 9.4 * spread * amount * amount * (3 - 2 * amount);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
