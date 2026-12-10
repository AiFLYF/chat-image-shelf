const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

test('scrolls a late Gemini timeline and collects a turn that mounts after moving offscreen', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHAT_IMAGE_TEST_CHROMIUM });
  try {
    const page = await browser.newPage();
    const faults = [];
    page.on('pageerror', error => faults.push(error.message));
    await page.route('https://gemini.google.com/app/fixture', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><main></main>'
    }));
    await page.goto('https://gemini.google.com/app/fixture');
    await page.evaluate(() => {
      let firstScrollMs;
      let saved = 0;
      let timeline;
      const tag = 'conversation-image-archive';
      const send = (type, fields) => window.postMessage({ tag, session: 'fixture', type, ...fields }, location.origin);
      window.addEventListener('message', ({ data }) => {
        if (data.tag !== tag) return;
        if (data.type === 'ready') {
          const startedAt = performance.now();
          setTimeout(() => {
            timeline = document.createElement('infinite-scroller');
            timeline.style.cssText = 'display:block;height:240px;overflow-y:auto';
            timeline.innerHTML = '<div style="height:1300px"></div>';
            document.querySelector('main').append(timeline);
            timeline.addEventListener('scroll', () => {
              firstScrollMs = performance.now() - startedAt;
              setTimeout(() => {
                timeline.insertAdjacentHTML('beforeend', '<model-response data-message-id="demo"><generated-image>' +
                  '<button aria-label="Download full size image">Download</button></generated-image></model-response>');
                timeline.querySelector('button').onclick = () => {
                  const bytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, 1);
                  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = 'original.png';
                  link.click();
                  URL.revokeObjectURL(url);
                };
              }, 900);
            }, { once: true });
          }, 450);
          send('start', { route: location.origin + location.pathname, finished: [], failed: [], totalAttempts: 1 });
        } else if (data.type === 'image') {
          saved++;
          send('ack', { id: data.id });
        } else if (data.type === 'failure') {
          send('ack', { id: data.id });
        } else if (data.type === 'done') {
          globalThis.result = { firstScrollMs, saved, error: data.error, scrollTop: timeline?.scrollTop };
        }
      });
    });
    for (const file of ['format.js', 'page-task.js', 'gemini.js']) {
      await page.addScriptTag({ path: path.join(__dirname, '../extension', file) });
    }
    await page.waitForFunction(() => globalThis.result);
    const { firstScrollMs, ...result } = await page.evaluate(() => globalThis.result);
    assert.deepEqual(faults, []);
    assert.ok(firstScrollMs > 0 && firstScrollMs < 4000, `First scroll took ${firstScrollMs} ms`);
    assert.deepEqual(result, { saved: 1, error: undefined, scrollTop: 0 });
  } finally {
    await browser.close();
  }
});
