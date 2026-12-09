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

async function setup(config = {}) {
  let window;
  const handlers = new Set();
  const messages = [];
  const location = new URL(route);
  const send = data => queueMicrotask(() => {
    for (const fn of handlers) fn({ data: { tag, session, ...data }, origin: location.origin, source: window });
  });
  const context = vm.createContext({
    location, Blob, AbortController, performance, clearTimeout, setInterval, clearInterval,
    setTimeout: (fn, ms) => setTimeout(fn, ms < 4000 ? 1 : ms),
    addEventListener: (_, fn) => handlers.add(fn),
    removeEventListener: (_, fn) => handlers.delete(fn),
    postMessage: message => {
      messages.push(message);
      if (message.type === 'ready') send({ type: 'start', route, finished: [], failed: [], ...config });
      if (['image', 'failure'].includes(message.type)) send({ type: 'ack', id: message.id });
    }
  });
  window = vm.runInContext('globalThis', context);
  context.window = window;
  vm.runInContext(source, context);
  return { task: await context.imageArchiveTask(), send, messages };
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
