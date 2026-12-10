const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../extension/page-task.js'), 'utf8');
const route = 'https://chatgpt.com/c/example';
const tag = 'conversation-image-archive';
const session = 'fixture';
const flush = () => new Promise(resolve => setImmediate(resolve));

async function setup(config = {}, timers = {}) {
  let window;
  const handlers = new Set();
  const messages = [];
  const location = new URL(route);
  const send = data => queueMicrotask(() => {
    for (const fn of handlers) fn({ data: { tag, session, ...data }, origin: location.origin, source: window });
  });
  const context = vm.createContext({
    location, Blob, AbortController, performance, clearTimeout, setInterval, clearInterval,
    setTimeout: (fn, ms) => setTimeout(fn, ms <= 6000 && ms !== 5000 ? 1 : ms),
    addEventListener: (_, fn) => handlers.add(fn),
    removeEventListener: (_, fn) => handlers.delete(fn),
    ...timers,
    postMessage: message => {
      messages.push(message);
      if (message.type === 'ready') send({ type: 'start', route, finished: [], failed: [], ...config });
      if (['image', 'failure'].includes(message.type)) send({ type: 'ack', id: message.id });
    }
  });
  window = vm.runInContext('globalThis', context);
  context.window = window;
  vm.runInContext(source, context);
  return { task: await context.imageArchiveTask(), send, messages, location };
}

test('skips committed checkpoints, retries, and continues past a failed item', async () => {
  const { task, messages } = await setup({ finished: ['saved'] });
  try {
    await task.process('saved', () => assert.fail('attempted an existing checkpoint'), 0);
    let attempts = 0;
    await task.process('fails', () => { attempts++; throw new Error('fixture failure'); }, 0);
    assert.equal(attempts, 3);
    const blob = new Blob(['next image']);
    await task.process('next', () => ({ blob }), 0);
    assert.equal(messages.find(msg => msg.type === 'failure').key, 'fails');
    assert.equal(messages.find(msg => msg.type === 'image').blob, blob);
  } finally {
    task.finish();
  }
});

test('retry-only scans target failed keys, and pause skips future work', async () => {
  const { task, send } = await setup({ retryOnly: true, failed: ['failed'] });
  try {
    await task.process('unknown', () => assert.fail('attempted a nonfailure'), 0);
    send({ type: 'pause' });
    await flush();
    await assert.rejects(task.process('failed', () => assert.fail('pause ignored'), 0), /暂停/);
  } finally {
    task.finish();
  }
});

test('uses the configured attempt limit for both ordinary scans and retry-only scans', async () => {
  for (const [config, expected] of [
    [{ totalAttempts: 1 }, 1],
    [{ totalAttempts: 5, retryOnly: true, failed: ['image'] }, 5],
    [{ totalAttempts: 11 }, 3]
  ]) {
    const { task, messages } = await setup(config);
    try {
      await task.process('image', () => { throw new Error('offline'); }, 0);
      assert.deepEqual(messages.filter(msg => msg.type === 'progress').map(msg => msg.attempt),
        Array.from({ length: expected }, (_, index) => index + 1));
      assert.equal(messages.filter(msg => msg.type === 'failure').length, 1);
    } finally {
      task.finish();
    }
  }
});

test('cancels an initial image wait when the user pauses', async () => {
  const { task, send, messages } = await setup();
  try {
    const pending = task.waitForCandidates(() => null);
    assert.ok(messages.some(msg => msg.type === 'waiting'));
    send({ type: 'pause' });
    await assert.rejects(pending, /暂停/);
  } finally {
    task.finish();
  }
});

test('timer throttling does not pause collection, but changing conversations aborts it', async () => {
  let now = 0;
  let monitor;
  const { task, messages, location } = await setup({}, {
    performance: { now: () => now },
    setInterval: callback => { monitor = callback; },
    clearInterval: () => {}
  });
  try {
    now = 60000;
    monitor();
    assert.equal(task.signal.aborted, false);
    await task.process('after-backgrounding', () => ({ blob: new Blob(['image']) }), 0);
    assert.ok(messages.some(msg => msg.type === 'image'));

    location.pathname = '/c/another';
    monitor();
    assert.equal(task.signal.aborted, true);
  } finally {
    task.finish();
  }
});

test('records an empty blob as a per-image failure instead of aborting the scan', async () => {
  const { task, messages } = await setup();
  try {
    let attempts = 0;
    await task.process('empty', () => { attempts++; return { blob: new Blob([]) }; }, 0);
    assert.equal(attempts, 3);
    assert.equal(messages.find(msg => msg.type === 'failure').key, 'empty');
    assert.ok(!messages.some(msg => msg.type === 'image'));
    // The task remains usable for subsequent images.
    await task.process('next', () => ({ blob: new Blob(['ok']) }), 0);
    assert.equal(messages.find(msg => msg.type === 'image').key, 'next');
  } finally {
    task.finish();
  }
});
