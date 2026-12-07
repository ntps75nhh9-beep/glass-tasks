import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { sign, verify, pathsafe } from '../src/worker.js';

test('session signature verifies', async () => {
  const token = await sign({ sub: 'user-1', exp: Date.now() + 10000 }, 'test-secret');
  assert.equal((await verify(token, 'test-secret')).sub, 'user-1');
});
test('modified session is rejected', async () => {
  const token = await sign({ sub: 'user-1', exp: Date.now() + 10000 }, 'test-secret');
  assert.equal(await verify(token + 'x', 'test-secret'), null);
});
test('expired session is rejected', async () => {
  const token = await sign({ sub: 'user-1', exp: Date.now() - 1000 }, 'test-secret');
  assert.equal(await verify(token, 'test-secret'), null);
});
test('unsafe task IDs are rejected', () => {
  assert.equal(pathsafe('../bad'), false);
  assert.equal(pathsafe('valid_12'), true);
});
test('health endpoint reports ready when both tables exist', async () => {
  const env = { DB: { prepare: () => ({ all: async () => ({ results: [{ name: 'users' }, { name: 'tasks' }] }) }) } };
  const response = await worker.fetch(new Request('https://example.test/api/health'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ready: true });
});
test('health endpoint reports 503 for missing schema', async () => {
  const env = { DB: { prepare: () => ({ all: async () => ({ results: [{ name: 'users' }] }) }) } };
  const response = await worker.fetch(new Request('https://example.test/api/health'), env);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { ready: false });
});
test('health endpoint reports 503 when no D1 binding exists', async () => {
  const response = await worker.fetch(new Request('https://example.test/api/health'), {});
  assert.equal(response.status, 503);
});
test('task API requires a valid session', async () => {
  const response = await worker.fetch(new Request('https://example.test/api/tasks'), {});
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Unauthorized' });
});
test('Google auth endpoint requires OAuth secrets', async () => {
  const response = await worker.fetch(new Request('https://example.test/auth/google'), {});
  assert.equal(response.status, 503);
});
