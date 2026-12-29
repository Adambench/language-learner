import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { helper, loadToken } from './server.mjs';

const token = 'test-code-that-is-long-enough-000';
let server, url, seen;
before(async () => {
  server = helper(token, async function* (input) {
    seen = input;
    yield 'مرحبا ';
    yield 'there';
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const auth = { authorization: `Bearer ${token}` };
const post = (body, headers = auth) => fetch(`${url}/ask`, { method: 'POST', headers, body });

test('refuses a missing or wrong code', async () => {
  assert.equal((await fetch(`${url}/health`)).status, 401);
  assert.equal((await post('{}', { authorization: 'Bearer nope' })).status, 401);
  assert.equal((await fetch(`${url}/health`, { headers: auth })).status, 200);
});

test('streams an answer and allows the app origin only', async () => {
  const r = await post(JSON.stringify({ system: 's', turns: [{ role: 'user', content: 'q' }] }), { ...auth, origin: 'https://localhost' });
  assert.equal(await r.text(), 'مرحبا there');
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://localhost');
  assert.equal(seen.turns[0].content, 'q');
  const other = await fetch(`${url}/health`, { headers: { ...auth, origin: 'https://example.com' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('rejects bad and oversized requests', async () => {
  assert.equal((await post('not json')).status, 400);
  assert.equal((await post(JSON.stringify({ system: 's', turns: [] }))).status, 400);
  assert.equal((await post('x'.repeat(300_000))).status, 413);
});

test('keeps one code between runs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'helper-'));
  assert.equal(loadToken(dir), loadToken(dir));
});
