// Renders the real side panel in a desktop Chromium/Chrome/Edge and captures a
// product screenshot with a seeded demo archive. Dev-only; not part of CI tests.
// Usage: node scripts/screenshot.cjs            (Chinese UI -> docs/images/panel.png)
//        SHOT_LOCALE=en node scripts/screenshot.cjs  (English UI -> docs/images/panel-en.png)
// Set CHAT_IMAGE_TEST_CHROMIUM to force a specific browser executable.
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

const root = path.join(__dirname, '../extension');
const locale = process.env.SHOT_LOCALE === 'en' ? 'en-US' : 'zh-CN';
const out = path.join(__dirname, '../docs/images', locale === 'en-US' ? 'panel-en.png' : 'panel.png');

function findBrowser() {
  if (process.env.CHAT_IMAGE_TEST_CHROMIUM) return process.env.CHAT_IMAGE_TEST_CHROMIUM;
  return [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
  ].find(p => fs.existsSync(p));
}

(async () => {
  const executablePath = findBrowser();
  if (!executablePath) throw new Error('No Chrome/Edge found; set CHAT_IMAGE_TEST_CHROMIUM');
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 420, height: 940 }, deviceScaleFactor: 2 });
  const faults = [];
  page.on('pageerror', e => faults.push(e.message));

  await page.addInitScript(uiLocale => {
    const listeners = {};
    const event = key => ({ addListener: cb => { (listeners[key] ||= []).push(cb); } });
    globalThis.__fire = (key, ...args) => (listeners[key] || []).forEach(cb => cb(...args));
    globalThis.__tabId = 7;
    const url = 'https://chatgpt.com/c/demo-conversation';
    globalThis.chrome = {
      i18n: { getUILanguage: () => uiLocale },
      tabs: {
        query: async () => [{ id: globalThis.__tabId, url }],
        get: async () => ({ id: globalThis.__tabId, url }),
        onActivated: event('activated'),
        onUpdated: event('updated')
      },
      downloads: { onErased: event('erased'), onChanged: event('changed') },
      runtime: { lastError: null }
    };
  }, locale);

  await page.route('https://chat-image-shelf.test/**', async route => {
    const file = new URL(route.request().url()).pathname.slice(1);
    await route.fulfill({ path: path.join(root, file) });
  });
  await page.goto('https://chat-image-shelf.test/panel.html');
  await page.waitForFunction(() => !document.querySelector('#start').disabled, null, { timeout: 8000 });

  // Seed a demo archive (8 originals + 1 duplicate) into the panel's IndexedDB.
  await page.evaluate(async () => {
    const route = 'https://chatgpt.com/c/demo-conversation';
    const db = await new Promise((res, rej) => {
      const r = indexedDB.open('conversation-image-archive', 1);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const makeImage = async (hue, w, h) => {
      const c = new OffscreenCanvas(w, h);
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, `hsl(${hue} 70% 62%)`);
      grad.addColorStop(1, `hsl(${(hue + 60) % 360} 65% 40%)`);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath(); g.arc(w * .5, h * .45, Math.min(w, h) * .18, 0, 7); g.fill();
      return await c.convertToBlob({ type: 'image/png' });
    };
    const records = [];
    const images = [];
    const now = Date.now();
    for (let i = 0; i < 8; i++) {
      const blob = await makeImage((i * 47) % 360, 1024, 768);
      const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
      images.push({ route, hash, blob });
      records.push({ route, key: `demo:${i}`, hash, ext: 'png', size: blob.size, time: now + i * 1000, width: 1024, height: 768 });
    }
    records.push({ ...records[2], key: 'demo:dup', time: now + 9000 });
    await new Promise((res, rej) => {
      const tx = db.transaction(['records', 'images'], 'readwrite');
      tx.oncomplete = res; tx.onabort = () => rej(tx.error);
      for (const r of records) tx.objectStore('records').put(r);
      for (const im of images) tx.objectStore('images').put(im);
    });
    db.close();
  });

  // Force a re-bind with a new tab id so the panel reloads the seeded archive.
  await page.evaluate(() => { globalThis.__tabId = 8; globalThis.__fire('activated'); });
  await page.waitForFunction(() => document.querySelectorAll('#gallery .tile img[src]').length >= 4, null, { timeout: 15000 });
  await page.waitForTimeout(600);

  fs.mkdirSync(path.dirname(out), { recursive: true });
  await page.screenshot({ path: out, fullPage: true });
  if (faults.length) throw new Error('page errors: ' + faults.join('; '));
  console.log('saved', out);
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
