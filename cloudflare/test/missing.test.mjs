import test from 'node:test';
import assert from 'node:assert/strict';
import { withoutCachedErrors } from '../missing.mjs';

const DAY = 'public, max-age=86400';
const answer = (status, body = 'x') => new Response(body, { status, headers: { 'cache-control': DAY, 'content-type': 'text/html' } });

test('a missing file is never kept by the browser', async () => {
  const response = withoutCachedErrors(answer(404, 'not here'));
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('content-type'), 'text/html');
  assert.equal(await response.text(), 'not here');
});

test('a server error is never kept either', () => {
  assert.equal(withoutCachedErrors(answer(503)).headers.get('cache-control'), 'no-store');
});

test('files that exist keep their cache', () => {
  const original = answer(200);
  assert.equal(withoutCachedErrors(original), original);
  assert.equal(original.headers.get('cache-control'), DAY);
});
