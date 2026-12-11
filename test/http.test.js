import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, unlinkSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const databaseFile = resolve(root, 'prisma/test.db');
let server;
let prisma;
let baseUrl;

before(async () => {
  // Use an isolated database. Never delete or modify the student's dev.db.
  if (existsSync(databaseFile)) unlinkSync(databaseFile);
  process.env.DATABASE_URL = 'file:./prisma/test.db';
  const cli = resolve(root, 'node_modules/prisma/build/index.js');
  execFileSync(process.execPath, [cli, 'migrate', 'deploy'], {
    cwd: root, env: { ...process.env, DATABASE_URL: 'file:./prisma/test.db' }, stdio: 'pipe',
  });
  const { app } = await import('../src/app.js');
  ({ prisma } = await import('../src/db.js'));
  server = app.listen(0);
  await new Promise(resolveListening => server.once('listening', resolveListening));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise(resolveClosing => server.close(resolveClosing));
  if (prisma) await prisma.$disconnect();
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    const file = databaseFile + suffix;
    if (existsSync(file)) unlinkSync(file);
  }
});

async function request(path, method = 'GET', body) {
  const response = await fetch(baseUrl + '/api' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.status === 204 ? null : await response.json();
  return { status: response.status, data };
}

async function createStory(title) {
  const result = await request('/stories', 'POST', { title });
  assert.equal(result.status, 201);
  return result.data;
}
async function createScene(storyId, title, isEnding = false) {
  const result = await request(`/stories/${storyId}/scenes`, 'POST', { title, isEnding });
  assert.equal(result.status, 201);
  return result.data;
}

test('HTTP integration: cross-story choice 400, publish 409, illegal move 409, 204 delete', async () => {
  const a = await createStory('Story A');
  const b = await createStory('Story B');
  const start = await createScene(a.id, 'Start');
  const ending = await createScene(a.id, 'The End');
  const orphan = await createScene(a.id, 'Unreachable');
  const foreign = await createScene(b.id, 'Foreign');

  const badChoice = await request(`/scenes/${start.id}/choices`, 'POST', { text: 'Cross worlds', toSceneId: foreign.id });
  assert.equal(badChoice.status, 400); // Rule 1

  const goodChoice = await request(`/scenes/${start.id}/choices`, 'POST', { text: 'Go to end', toSceneId: ending.id });
  assert.equal(goodChoice.status, 201);
  assert.equal((await request(`/stories/${a.id}`, 'PATCH', { startSceneId: start.id })).status, 200);
  const refused = await request(`/stories/${a.id}/publish`, 'POST');
  assert.equal(refused.status, 409); // Rule 3
  assert.ok(refused.data.details.unreachable.some(item => item.id === orphan.id));
  assert.ok(refused.data.details.deadEnds.some(item => item.id === ending.id));

  assert.equal((await request(`/scenes/${ending.id}`, 'PATCH', { isEnding: true })).status, 200);
  assert.equal((await request(`/scenes/${orphan.id}`, 'DELETE')).status, 204);
  assert.equal((await request(`/stories/${a.id}/publish`, 'POST')).status, 200);

  const newPlay = await request('/plays', 'POST', { storyId: a.id });
  assert.equal(newPlay.status, 201);
  assert.equal(newPlay.data.currentSceneId, start.id);
  const legal = await request(`/plays/${newPlay.data.id}/choices`, 'POST', { choiceId: goodChoice.data.id });
  assert.equal(legal.status, 200);
  assert.equal(legal.data.currentSceneId, ending.id);
  const illegal = await request(`/plays/${newPlay.data.id}/choices`, 'POST', { choiceId: goodChoice.data.id });
  assert.equal(illegal.status, 409); // Rule 2
  assert.equal((await request(`/plays/${newPlay.data.id}`)).data.currentSceneId, ending.id);

  const gone = await request(`/stories/${b.id}`, 'DELETE');
  assert.equal(gone.status, 204);
  assert.equal(gone.data, null);
  assert.equal((await request(`/stories/${b.id}`)).status, 404);
});
