import test from 'node:test';
import assert from 'node:assert/strict';

const base = 'https://glass-tasks.wsb9pgpzgj.workers.dev';
const get = (path) => fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(15000) });

test('public homepage serves application', async () => {
  const response = await get('/');
  assert.equal(response.status, 200, 'Expected homepage 200, got ' + response.status);
  const content = await response.text();
  assert.ok(content.includes('id="app"'), 'App root not found in deployed HTML');
});
test('D1 is bound and users/tasks schema exists', async () => {
  const response = await get('/api/health');
  assert.equal(response.status, 200, 'Expected database ready (200), got ' + response.status);
  const body = await response.json();
  assert.deepEqual(body, {ready:true});
});
test('unauthenticated tasks are rejected', async () => {
  const response = await get('/api/tasks');
  assert.equal(response.status, 401, 'Expected unauthorized 401, got ' + response.status);
});
test('Google OAuth is configured with correct callback', async () => {
  const response = await get('/auth/google');
  assert.equal(response.status, 302, 'Expected OAuth redirect 302, got ' + response.status);
  const location = response.headers.get('location')||'';
  const redirect = new URL(location);
  assert.equal(redirect.origin, 'https://accounts.google.com');
  assert.equal(redirect.searchParams.get('redirect_uri'), base + '/auth/callback');
  assert.ok(response.headers.get('set-cookie')?.includes('oauth_state='));
});

test('Workers AI binding is configured in production', async () => {
  const response = await get('/api/ai/status');
  assert.equal(response.status, 200, 'Expected AI status endpoint 200, got ' + response.status);
  const data = await response.json();
  assert.equal(data.bindingConfigured, true, 'Missing Workers AI binding on live Worker');
  assert.equal(data.model, '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'Production model not updated');
});
