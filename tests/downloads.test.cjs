const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = readFileSync(join(__dirname, '../extension/downloads.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function setup(state, downloadError) {
  let onChanged;
  let onErased;
  const revoked = [];
  const context = vm.createContext({
    URL: {
      createObjectURL: () => 'blob:fixture',
      revokeObjectURL: url => revoked.push(url)
    },
    chrome: { downloads: {
      onChanged: { addListener: fn => { onChanged = fn; } },
      onErased: { addListener: fn => { onErased = fn; } },
      download: async options => {
        assert.equal(options.filename, 'original.png');
        if (downloadError) throw downloadError;
        return 12;
      },
      search: async () => [{ state }]
    } }
  });
  vm.runInContext(source, context);
  return {
    submit: () => context.submitDownload(new Blob(['test']), 'original.png'),
    change: details => onChanged(details),
    erase: id => onErased(id),
    revoked
  };
}

test('keeps the URL through progress and releases it once on completion', async () => {
  const fixture = setup('in_progress');
  await fixture.submit();
  await flush();
  fixture.change({ id: 12, state: { current: 'in_progress' } });
  assert.deepEqual(fixture.revoked, []);
  fixture.change({ id: 12, state: { current: 'complete' } });
  fixture.erase(12);
  assert.deepEqual(fixture.revoked, ['blob:fixture']);
});

test('releases the URL for a download that already finished', async () => {
  const fixture = setup('complete');
  await fixture.submit();
  await flush();
  assert.deepEqual(fixture.revoked, ['blob:fixture']);
});

test('releases the URL if the request is declined', async () => {
  const fixture = setup('in_progress', new Error('Cancelled'));
  await assert.rejects(fixture.submit(), /Cancelled/);
  assert.deepEqual(fixture.revoked, ['blob:fixture']);
});
