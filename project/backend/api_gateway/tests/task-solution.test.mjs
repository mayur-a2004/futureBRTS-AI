// A task's worked answer is kept only where the source backs it: a step whose quote is not in the
// source text is dropped, no source → NO_SOURCE (no answer), and only the task's owner can ask.
// The source and the AI are passed in here, so nothing leaves this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer, connectTest, dropTest, signToken, call } from './harness.mjs';

const require = createRequire(import.meta.url);
let server, User;

const SOURCE = {
  title: 'Binary search algorithm', url: 'https://en.wikipedia.org/wiki/Binary_search_algorithm', source: 'Wikipedia',
  text: 'Binary search compares the target value to the middle element of the array. If they are not equal, the half in which the target cannot lie is eliminated and the search continues on the remaining half.',
};
const reply = (steps) => async () => ({ text: JSON.stringify({ steps }), model: 'test-model', provider: 'test', continued: 0, finish: 'stop' });

test.before(async () => {
  await connectTest();
  User = require('../dist/modules/auth/user.model.js').default;
  server = await startServer();
});
test.after(async () => { if (server) await server.stop(); await dropTest(); });

test('steps are kept only when their quote is in the source', async () => {
  const { solveTask } = require('../dist/modules/tasks/taskSolution.js');
  const out = await solveTask({
    title: 'Binary search', sources: async () => [SOURCE],
    ask: reply([
      { text: 'Look at the middle element first.', quote: 'Binary search compares the target value to the middle element of the array.', source: 1 },
      { text: 'It always takes 3 steps.', quote: 'Binary search always finishes in exactly three steps on any array.', source: 1 },
      { text: 'Throw away half each time.', quote: 'the half in which the target cannot lie is eliminated', source: 1 },
      { text: 'A step pointing to a source that does not exist.', quote: 'Binary search compares the target value to the middle element', source: 2 },
    ]),
  });
  assert.equal(out.status, 'CHECKED');
  assert.deepEqual(out.steps.map(s => s.text), ['Look at the middle element first.', 'Throw away half each time.']);
  assert.equal(out.dropped, 2);
  assert.deepEqual(out.sources, [{ title: SOURCE.title, url: SOURCE.url, source: 'Wikipedia' }]);
});

test('no source, or no backed step → NO_SOURCE and no answer', async () => {
  const { solveTask } = require('../dist/modules/tasks/taskSolution.js');
  let asked = false;
  const none = await solveTask({ title: 'Something unknown', sources: async () => [], ask: async () => { asked = true; return reply([])(); } });
  assert.equal(none.status, 'NO_SOURCE');
  assert.equal(asked, false, 'the AI is not asked when there is no source');
  assert.deepEqual(none.steps, []);
  const made = await solveTask({ title: 'Binary search', sources: async () => [SOURCE], ask: reply([{ text: 'x', quote: 'A sentence the source does not have at all.', source: 1 }]) });
  assert.equal(made.status, 'NO_SOURCE');
  assert.equal(made.dropped, 1);
  assert.deepEqual(made.steps, []);
});

test("only the task's owner can ask for its answer or its 3D models", async () => {
  const Task = require('../dist/modules/roadmap/task.model.js').default;
  const owner = await User.create({ firstName: 'O', lastName: 'W', email: `o-${Date.now()}@example.com`, passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true });
  const other = await User.create({ firstName: 'X', lastName: 'Y', email: `x-${Date.now()}@example.com`, passwordHash: 'x', role: 'user', status: 'active', provider: 'local', onboardingCompleted: true });
  const t = await Task.create({ userId: owner._id, title: 'Binary search', description: 'Learn it' });
  const ot = signToken(other);
  assert.equal((await call(`/api/tasks/${t._id}/solution`, ot, { method: 'POST' })).status, 404);
  assert.equal((await call(`/api/tasks/${t._id}/models3d`, ot)).status, 404);
  assert.equal((await call('/api/tasks/not-an-id/solution', signToken(owner), { method: 'POST' })).status, 400);
  assert.equal((await call(`/api/tasks/${t._id}/solution`, null, { method: 'POST' })).status, 401);
  const fresh = await Task.findById(t._id).lean();
  assert.equal(fresh.solution, null, 'a new task has no answer until one is made');
});
