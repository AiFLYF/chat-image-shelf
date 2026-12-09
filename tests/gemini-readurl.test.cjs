const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// Extract the self-contained readURL function so its network wiring can be
// exercised without a full Gemini DOM. This guards against the variable
// shadowing / TDZ regression that previously made every direct-URL fetch fail.
const source = readFileSync(join(__dirname, '../extension/gemini.js'), 'utf8');
const start = source.indexOf('function readURL(');
assert.ok(start >= 0, 'readURL function not found');
const bodyStart = source.indexOf('{', start);
let depth = 0;
let end = bodyStart;
for (; end < source.length; end++) {
  if (source[end] === '{') depth++;
  else if (source[end] === '}') { depth--; if (depth === 0) { end++; break; } }
}
const fnSource = source.slice(start, end);

function setup() {
  const calls = [];
  const taskSignal = { aborted: false, marker: 'outer-task-signal' };
  const context = vm.createContext({
    window: {},
    taskSignal,
    Blob,
    native: {
      fetch: {
        call: async (win, url, options) => {
          calls.push({ url, options });
          return { ok: true, blob: async () => new Blob(['original']) };
        }
      }
    },
    candidate: (job, blob, url, kind) => { job.captured = { blob, url, kind }; },
    AbortSignal: {
      any: signals => ({ signals }),
      timeout: ms => ({ timeout: ms })
    }
  });
  vm.runInContext(`${fnSource}\nglobalThis.readURL = readURL;`, context);
  return { context, calls, taskSignal };
}

test('readURL fetches with the outer task signal and captures the original', async () => {
  const { context, calls, taskSignal } = setup();
  const job = { read: new Set(), tasks: [], errors: [], captured: null };
  const url = 'https://lh3.googleusercontent.com/gg-dl/example';
  context.readURL(job, url, 'anchor');
  await Promise.all(job.tasks);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, url);
  assert.equal(calls[0].options.credentials, 'include');
  assert.equal(calls[0].options.signal.signals[0], taskSignal);
  assert.deepEqual(job.errors, []);
  assert.equal(job.captured.kind, 'anchor');
  assert.equal(job.captured.url, url);
  assert.ok(job.captured.blob instanceof Blob);
});

test('readURL deduplicates repeated URLs', async () => {
  const { context, calls } = setup();
  const job = { read: new Set(), tasks: [], errors: [], captured: null };
  const url = 'https://lh3.googleusercontent.com/gg-dl/example';
  context.readURL(job, url, 'observed-original');
  context.readURL(job, url, 'observed-original');
  await Promise.all(job.tasks);
  assert.equal(calls.length, 1);
  assert.deepEqual(job.errors, []);
});
