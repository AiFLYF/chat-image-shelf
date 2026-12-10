const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

async function verifyGallery(scenario) {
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
    await page.evaluate(mode => {
      const partial = mode === 'partial batch with a saved checkpoint';
      const seriesCount = mode === 'mismatched series count' ? 3 : 5;
      const openedAtLatest = mode === 'complete batch';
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
      const singles = [];
      let seriesClicks = 0;
      let incorrectClicks = 0;
      function emitImage(index, name, valid = true) {
        const bytes = Uint8Array.of(valid ? 137 : 0, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, index);
        const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        URL.revokeObjectURL(url);
      }
      markup.querySelector('[role="menuitem"]').onclick = () => { incorrectClicks++; };
      preview.addEventListener('click', () => {
        const viewer = document.createElement('div');
        viewer.setAttribute('role', 'dialog');
        viewer.innerHTML = '<button aria-label="关闭查看器">×</button>' +
          '<button id="save" aria-label="下载" aria-haspopup="menu" aria-expanded="false">↓</button>';
        document.body.append(viewer);
        viewer.firstElementChild.onclick = () => viewer.remove();
        const save = viewer.lastElementChild;
        save.addEventListener('keydown', event => {
          if (event.key !== 'ArrowDown') return;
          const menu = document.createElement('div');
          menu.id = 'download-menu';
          menu.setAttribute('role', 'menu');
          const menuLabels = selected <= 2 ? ['这张图像', `本系列全部 ${seriesCount} 张图像`]
            : selected === 3 ? ['下载图像', `下载此系列的 ${seriesCount} 张图像`] : ['原图', '下载图片'];
          const [originalLabel, otherLabel] = menuLabels;
          menu.innerHTML = `<div role="menuitem">${originalLabel}</div>
            <div role="menuitem">${otherLabel}</div>`;
          const original = menu.firstElementChild;
          const other = menu.lastElementChild;
          if (selected <= 3) other.dataset.testid = 'download-image-series';
          // Also exercise a menu where the series option is listed first.
          if (selected !== 1) menu.prepend(menu.lastElementChild);
          document.body.append(menu);
          save.setAttribute('aria-controls', menu.id);
          save.setAttribute('aria-expanded', 'true');
          for (const item of menu.children) item.onclick = () => { incorrectClicks++; };
          if (selected <= 3) {
            other.onclick = () => {
              seriesClicks++;
              if (seriesCount !== 5) incorrectClicks++;
              menu.remove();
              const order = [3, 5, 1, 4, 2];
              order.forEach((index, offset) => {
                setTimeout(() => emitImage(index, `ChatGPT 图像 17_47_02-${index}.png`, !(partial && index === 3)),
                  offset * 20);
              });
            };
          }
          original.onclick = () => {
            singles.push(selected);
            emitImage(selected, 'original.png');
            menu.remove();
          };
        });
      });

      const tag = 'conversation-image-archive';
      const send = (type, fields) => window.postMessage({ tag, session: 'fixture', type, ...fields }, location.origin);
      let scroller;
      let firstScrollMs;
      window.addEventListener('message', async ({ data }) => {
        if (data.tag !== tag) return;
        if (data.type === 'ready') {
          const startedAt = performance.now();
          setTimeout(() => {
            scroller = document.createElement('div');
            scroller.style.cssText = 'height:240px;overflow-y:auto';
            if (mode === 'mismatched series count') {
              scroller.style.display = 'flex';
              scroller.style.flexDirection = 'column-reverse';
            }
            scroller.innerHTML = '<div style="height:1400px;flex-shrink:0"></div>';
            document.querySelector('main').append(scroller);
            const originalLatest = scroller.scrollHeight - scroller.clientHeight;
            if (openedAtLatest) scroller.scrollTop = originalLatest;
            scroller.addEventListener('scroll', function mountHistory() {
              if (openedAtLatest && scroller.scrollTop >= originalLatest - 1) return;
              scroller.removeEventListener('scroll', mountHistory);
              firstScrollMs = performance.now() - startedAt;
              if (openedAtLatest) scroller.firstElementChild.style.height = '1800px';
              scroller.prepend(...markup.childNodes);
            });
          }, 450);
          send('start', {
            route: location.origin + location.pathname,
            finished: partial ? ['assistant-turn:0:0'] : [],
            failed: [], totalAttempts: 1
          });
        } else if (data.type === 'image') {
          captured.push({ key: data.key, image: new Uint8Array(await data.blob.arrayBuffer()).at(-1) });
          send('ack', { id: data.id });
        } else if (data.type === 'failure') {
          send('ack', { id: data.id });
        } else if (data.type === 'done') {
          globalThis.galleryResult = {
            captured, incorrectClicks, singles, seriesClicks, firstScrollMs,
            finalScroll: scroller?.scrollTop, latestScroll: scroller?.scrollHeight - scroller?.clientHeight,
            error: data.error, viewerOpen: !!document.querySelector('[role="dialog"]')
          };
        }
      });
    }, scenario);
    for (const file of ['format.js', 'page-task.js', 'chatgpt.js']) {
      await page.addScriptTag({ path: path.join(__dirname, '../extension', file) });
    }
    await page.waitForFunction(() => globalThis.galleryResult);
    const result = await page.evaluate(() => globalThis.galleryResult);
    const { captured, incorrectClicks, seriesClicks, singles, firstScrollMs, finalScroll, latestScroll,
      error, viewerOpen } = result;
    const partial = scenario === 'partial batch with a saved checkpoint';
    const mismatched = scenario === 'mismatched series count';
    assert.deepEqual(faults, []);
    assert.equal(error, undefined);
    assert.ok(firstScrollMs > 0 && firstScrollMs < 4000, `First scroll took ${firstScrollMs} ms`);
    assert.equal(finalScroll, scenario === 'complete batch' ? latestScroll : 0);
    assert.equal(incorrectClicks, 0);
    assert.equal(viewerOpen, false);
    assert.equal(seriesClicks, mismatched ? 0 : 1);
    assert.deepEqual(singles, mismatched ? [1, 2, 3, 4, 5] : partial ? [3] : []);
    assert.deepEqual(captured, Array.from({ length: 5 }, (_, index) => ({
      key: `assistant-turn:0:${index}`,
      image: index + 1
    })).slice(partial ? 1 : 0));
  } finally {
    await browser.close();
  }
}

for (const scenario of ['complete batch', 'partial batch with a saved checkpoint', 'mismatched series count']) {
  test(`collects a late ChatGPT gallery with ${scenario}`, () => verifyGallery(scenario));
}
