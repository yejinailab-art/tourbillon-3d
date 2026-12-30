import test from 'node:test';
import assert from 'node:assert/strict';
import { server } from '../tools/serve.mjs';

test('a browser can load every file from the static server', async (t) => {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}/`;
  const get = async (path, type) => {
    const r = await fetch(new URL(path, base));
    assert.equal(r.status, 200, path);
    if (type) assert.match(r.headers.get('content-type'), type);
    return r.text();
  };
  const html = await get('./', /text\/html/);
  const map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
  const todo = [new URL('./src/main.js', base).href];
  const seen = new Set();
  while (todo.length) {
    const url = todo.pop();
    if (seen.has(url)) continue;
    seen.add(url);
    const code = await get(url, /javascript/);
    for (const [, s] of code.matchAll(/^\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]/gm)) {
      assert.doesNotMatch(s, /^node:/);
      todo.push(s.startsWith('.') ? new URL(s, url).href : new URL(map[s], base).href);
    }
  }
  assert.ok(seen.size >= 11, `${seen.size} modules`);
  const css = await get('./style.css', /css/);
  for (const [, u] of css.matchAll(/url\("([^"]+)"\)/g)) await get(u);
  assert.equal((await fetch(new URL('/.gitignore', base))).status, 404);
  assert.equal((await fetch(new URL('/..%2f..%2fpackage.json', base))).status, 404);
});
