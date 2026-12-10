const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

test('waits for a late gallery, then collects each image using the original option in the viewer menu', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHAT_IMAGE_TEST_CHROMIUM });
  try {
    const page = await browser.newPage();
    const faults = [];
    page.on('pageerror', error => faults.push(error.message));
    await page.route('https://chatgpt.com/c/fixture', route => route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><main data-message-id="assistant-turn"></main>'
    }));
    await page.goto('https://chatgpt.com/c/fixture');
    await page.evaluate(() => {
      const image = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';
      const markup = document.createElement('div');
      markup.innerHTML = `
        <div style="display:flex;gap:8px">
          <div data-testid="generated-image-gallery">
            <button aria-hidden="true" data-testid="generated-image-preview">
              <img src="${image}" alt="已生成图像 1" width="40" height="40">
            </button>
            <button id="preview" aria-hidden="false" data-testid="generated-image-preview">
              <img src="${image}" alt="已生成图像 3" width="40" height="40">
            </button>
          </div>
          <div role="group" aria-label="生成的图像">
            ${Array.from({ length: 5 }, (_, index) => `
              <button aria-label="显示生成的图像 ${index + 1}" aria-pressed="${index === 2}">
                <img src="${image}" alt="" width="20" height="20">
              </button>`).join('')}
          </div>
        </div>
        <div role="menu"><button role="menuitem">原图</button></div>`;
      const preview = markup.querySelector('#preview');
      const thumbs = [...markup.querySelectorAll('[role="group"] button')];
      let selected = 3;
      for (const [index, thumb] of thumbs.entries()) {
        thumb.addEventListener('click', () => {
          selected = index + 1;
          for (const item of thumbs) item.setAttribute('aria-pressed', String(item === thumb));
          preview.querySelector('img').alt = `已生成图像 ${selected}`;
        });
      }

      const captured = [];
      let incorrectClicks = 0;
      markup.querySelector('[role="menuitem"]').onclick = () => { incorrectClicks++; };
      preview.addEventListener('click', () => {
        const viewer = document.createElement('div');
        viewer.setAttribute('role', 'dialog');
        viewer.innerHTML = '<button aria-label="关闭">×</button>' +
          '<button id="save" aria-label="下载" aria-haspopup="menu" aria-expanded="false">↓</button>';
        document.body.append(viewer);
        viewer.firstElementChild.onclick = () => viewer.remove();
        const save = viewer.lastElementChild;
        save.addEventListener('keydown', event => {
          if (event.key !== 'ArrowDown') return;
          const menu = document.createElement('div');
          menu.id = 'download-menu';
          menu.setAttribute('role', 'menu');
          menu.innerHTML = '<div role="menuitem">下载图片</div><div role="menuitem">原图</div>';
          document.body.append(menu);
          save.setAttribute('aria-controls', menu.id);
          save.setAttribute('aria-expanded', 'true');
          menu.firstElementChild.onclick = () => { incorrectClicks++; };
          menu.lastElementChild.onclick = () => {
            const bytes = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, selected);
            const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'original.png';
            link.click();
            URL.revokeObjectURL(url);
            menu.remove();
          };
        });
      });

      const tag = 'conversation-image-archive';
      const send = (type, fields) => window.postMessage({ tag, session: 'fixture', type, ...fields }, location.origin);
      let waited = false;
      window.addEventListener('message', async ({ data }) => {
        if (data.tag !== tag) return;
        if (data.type === 'ready') {
          send('start', { route: location.origin + location.pathname, finished: [], failed: [], totalAttempts: 1 });
        } else if (data.type === 'waiting') {
          waited = true;
          setTimeout(() => document.querySelector('main').append(...markup.childNodes), 650);
        } else if (data.type === 'image') {
          captured.push({ key: data.key, image: new Uint8Array(await data.blob.arrayBuffer()).at(-1) });
          send('ack', { id: data.id });
        } else if (data.type === 'failure') {
          send('ack', { id: data.id });
        } else if (data.type === 'done') {
          globalThis.galleryResult = {
            captured, incorrectClicks, waited, error: data.error, viewerOpen: !!document.querySelector('[role="dialog"]')
          };
        }
      });
    });
    for (const file of ['format.js', 'page-task.js', 'chatgpt.js']) {
      await page.addScriptTag({ path: path.join(__dirname, '../extension', file) });
    }
    await page.waitForFunction(() => globalThis.galleryResult);
    const { captured, incorrectClicks, waited, error, viewerOpen } = await page.evaluate(() => globalThis.galleryResult);
    assert.deepEqual(faults, []);
    assert.equal(error, undefined);
    assert.equal(waited, true);
    assert.equal(incorrectClicks, 0);
    assert.equal(viewerOpen, false);
    assert.deepEqual(captured, Array.from({ length: 5 }, (_, index) => ({
      key: `assistant-turn:0:${index}`,
      image: index + 1
    })));
  } finally {
    await browser.close();
  }
});
