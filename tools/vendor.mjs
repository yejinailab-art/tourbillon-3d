// Copies the exact three.js and Pretendard files from node_modules into vendor/.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const req = createRequire(import.meta.url),
  out = fileURLToPath(new URL('../vendor/', import.meta.url));
const three = join(dirname(req.resolve('three')), '..'),
  pre = dirname(req.resolve('pretendard/package.json'));
const copy = (dir, list) => {
  mkdirSync(join(out, dir), { recursive: true });
  for (const [a, b] of list) {
    copyFileSync(a, join(out, dir, b));
    console.log(`${dir}/${b}`);
  }
};
copy('three', [
  [join(three, 'build/three.module.js'), 'three.module.js'],
  [join(three, 'build/three.core.js'), 'three.core.js'],
  [join(three, 'LICENSE'), 'LICENSE'],
]);
copy('pretendard', [
  ...['SemiBold', 'ExtraBold'].map((w) => [
    join(pre, `dist/web/static/woff2-subset/Pretendard-${w}.subset.woff2`),
    `Pretendard-${w}.subset.woff2`,
  ]),
  [join(pre, 'dist/LICENSE.txt'), 'LICENSE.txt'],
]);
const v = (d) => JSON.parse(readFileSync(join(d, 'package.json'), 'utf8')).version;
writeFileSync(join(out, 'versions.json'), `${JSON.stringify({ three: v(three), pretendard: v(pre) }, null, 2)}\n`);
