const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const root = path.join(__dirname, '../extension');

(async () => {
  const executablePath = process.env.CHAT_IMAGE_TEST_CHROMIUM;
  const browser = await chromium.launch({
    executablePath,
    args: executablePath ? ['--no-sandbox', '--disable-dev-shm-usage'] : [],
    headless: true
  });
  try {
    let cases = 0;
    for (const initial of ['zh-CN', 'en-US']) {
      const page = await browser.newPage();
      const faults = [];
      page.on('pageerror', error => faults.push(error.message));
      await page.addInitScript(locale => {
        const event = () => ({ addListener() {} });
        globalThis.chrome = {};
        chrome.i18n = { getUILanguage: () => locale };
        chrome.tabs = {
          query: async () => [{ id: 3, url: 'https://chatgpt.com/c/fixture' }],
          onActivated: event(), onUpdated: event()
        };
        chrome.downloads = { onErased: event(), onChanged: event() };
      }, initial);
      await page.route('https://chat-image-shelf.test/**', async route => {
        const file = new URL(route.request().url()).pathname.slice(1);
        await route.fulfill({ path: path.join(root, file) });
      });
      await page.goto('https://chat-image-shelf.test/panel.html');
      await page.waitForFunction(() => !document.querySelector('#start').disabled, null, {timeout: 5000});
      assert.equal(await page.locator('html').getAttribute('lang'), initial === 'en-US' ? 'en' : 'zh-CN');
      assert.equal(await page.locator('#attempts').inputValue(), '3');
      for (const lang of ['en', 'zh-CN']) {
        await page.selectOption('#language', lang);
        for (const colorScheme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme });
          for (const width of [240, 280, 320, 454, 760]) {
            await page.setViewportSize({ width, height: 760 });
            const layout = await page.evaluate(() => {
              const box = selector => document.querySelector(selector).getBoundingClientRect();
              const text = document.querySelector('h1');
              return {
                width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
                controls: ['#language', '#attempts', '#clear', '#start', '#manual', '#export'].map(selector => {
                  const rect = box(selector);
                  return { selector, left: rect.left, right: rect.right };
                }),
                headerBottom: box('.brand').bottom,
                controlsTop: box('.header-actions').top,
                title: text.textContent.trim(), titleWidth: text.clientWidth, titleScroll: text.scrollWidth
              };
            });
            const label = `${lang} ${colorScheme} ${width}px`;
            assert.equal(layout.title, '图拾 · ChatImageShelf', label);
            assert.ok(layout.scroll <= layout.width, label);
            assert.ok(layout.titleScroll <= layout.titleWidth, label);
            assert.ok(layout.headerBottom <= layout.controlsTop, label);
            for (const control of layout.controls) {
              assert.ok(control.left >= 0 && control.right <= layout.width, `${label} ${control.selector}`);
            }
            cases++;
          }
        }
      }
      await page.selectOption('#language', 'en');
      await page.selectOption('#attempts', '5');
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('lang'), 'en');
      assert.equal(await page.locator('#language').inputValue(), 'en');
      assert.equal(await page.locator('#attempts').inputValue(), '5');
      assert.equal(await page.locator('#attempts option:checked').textContent(), '5 (slow connection)');
      assert.deepEqual(faults, []);
      await page.close();
    }
    console.log(`PASS: ${cases} real Chromium layout cases; bilingual preference persisted; no runtime exceptions.`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
