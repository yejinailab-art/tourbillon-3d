// Metals, rubies and the studio they reflect. All of it is made in code.
import * as THREE from 'three';

/** Straight Geneva-style stripes as a normal map: each band is a shallow curve. */
function stripes(size = 256, tilt = 0.08) {
  const data = new Uint8Array(size * 4 * 4);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1;
      const nx = u * tilt;
      const nz = Math.sqrt(1 - nx * nx);
      data.set([Math.round((nx * 0.5 + 0.5) * 255), 128, Math.round((nz * 0.5 + 0.5) * 255), 255], (y * size + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, size, 4);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.repeat.set(1 / 1.7, 1);
  t.rotation = 0.42;
  t.needsUpdate = true;
  return t;
}

const metal = (color, roughness, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, ...extra });

export function makeMaterials() {
  return {
    plate: metal('#3f4650', 0.42, { normalMap: stripes(256, 0.1) }),
    bridge: metal('#bcc1c8', 0.32, { normalMap: stripes(256, 0.06) }),
    steel: metal('#aeb4bc', 0.24),
    satin: metal('#8f96a0', 0.38),
    brass: metal('#e3b45c', 0.28),
    rose: metal('#e79c78', 0.27),
    blue: metal('#2c4aa0', 0.26),
    ruby: new THREE.MeshPhysicalMaterial({
      color: '#c4122f',
      roughness: 0.08,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      emissive: '#3d0010',
    }),
    dial: new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.42, metalness: 0 }),
    ink: new THREE.MeshStandardMaterial({ color: '#20242c', roughness: 0.5, metalness: 0 }),
  };
}

/** A white room with bright panels, baked into an environment map. */
export function studio(renderer) {
  const room = new THREE.Scene();
  const glow = (color, power) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
  room.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(60, 32, 16),
      new THREE.MeshBasicMaterial({ color: '#8c8e93', side: THREE.BackSide }),
    ),
  );
  const panel = (w, h, at, color, power) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow(color, power));
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  panel(34, 14, [-14, 26, 34], '#ffffff', 3.4);
  panel(12, 40, [38, -2, 20], '#ffe9cf', 2.4);
  panel(12, 36, [-40, -10, 14], '#d9e6ff', 1.7);
  panel(46, 8, [0, -36, 22], '#ffffff', 1.3);
  panel(60, 60, [0, 0, -50], '#6a665f', 1);
  // Dark strips give polished edges something to draw a line with.
  panel(5, 46, [16, 14, 36], '#0b0c0e', 1);
  panel(40, 4, [0, -12, 44], '#0b0c0e', 1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(room, 0.012, 0.1, 200).texture;
  pmrem.dispose();
  return map;
}
