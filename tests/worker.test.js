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

test('AI status reports binding without exposing secrets',async()=>{
  const absent=await worker.fetch(new Request('https://example.test/api/ai/status'),{});
  assert.deepEqual(await absent.json(),{bindingConfigured:false,model:'@cf/meta/llama-3.3-70b-instruct-fp8-fast'});
  const present=await worker.fetch(new Request('https://example.test/api/ai/status'),{AI:{run:async()=>({})}});
  assert.equal((await present.json()).bindingConfigured,true);
});
const aiRequest=async(env,text='旅行の予約と持ち物の確認')=>{
  const token=await sign({sub:'tester',exp:Date.now()+60000},'test-secret');
  return worker.fetch(new Request('https://example.test/api/ai/parse',{
    method:'POST',
    headers:{origin:'https://example.test',cookie:'session='+encodeURIComponent(token),'content-type':'application/json'},
    body:JSON.stringify({text})
  }),{SESSION_SECRET:'test-secret',...env});
};
test('task splitting uses active JSON Mode model and parses object response',async()=>{
  let called;
  const r=await aiRequest({AI:{run:async(model,request)=>{
    called={model,request};
    return {response:{tasks:[' 旅館を予約する ','持ち物を確認する','旅館を予約する']}};
  }}});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{tasks:['旅館を予約する','持ち物を確認する']});
  assert.equal(called.model,'@cf/meta/llama-3.3-70b-instruct-fp8-fast');
  assert.equal(called.request.response_format.type,'json_schema');
  assert.equal(called.request.response_format.json_schema.properties.tasks.type,'array');
});
test('task splitting accepts JSON string response',async()=>{
  const r=await aiRequest({AI:{run:async()=>({response:'{"tasks":["会議資料を作成","上司に提出"]}'})}});
  assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{tasks:['会議資料を作成','上司に提出']});
});
test('task splitting fails clearly when AI binding is missing',async()=>{
  const r=await aiRequest({});
  assert.equal(r.status,503);
  assert.match((await r.json()).error,/Workers AI/);
});
test('task splitting rejects invalid empty responses',async()=>{
  const r=await aiRequest({AI:{run:async()=>({response:'invalid'})}});
  assert.equal(r.status,502);
});
test('task splitting sanitizes upstream model errors',async()=>{
  const r=await aiRequest({AI:{run:async()=>{throw Error('model unavailable internal details')}}});
  assert.equal(r.status,502);
  assert.doesNotMatch((await r.json()).error,/internal details/);
});
