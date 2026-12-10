const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const root = join(__dirname, '../extension');
const source = readFileSync(join(root, 'i18n.js'), 'utf8');
const key = 'chat-image-shelf-language';

function setup(browserLocale, storage = new Map()) {
  const elements = [];
  const events = {};
  function element(initial = {}) {
    const attributes = new Map(Object.entries(initial));
    const node = {
      setAttribute(name, value) { attributes.set(name, String(value)); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      addEventListener(type, callback) { node[type] = callback; }
    };
    elements.push(node);
    return node;
  }
  const picker = element();
  const title = element({ 'data-l10n-text': '会话图库' });
  const htmlRoot = { lang: 'zh-CN' };
  const context = vm.createContext({
    document: { documentElement: htmlRoot, getElementById: () => picker, querySelectorAll: () => elements },
    chrome: { i18n: { getUILanguage: () => browserLocale } },
    localStorage: {
      getItem: name => storage.get(name) ?? null,
      setItem: (name, value) => storage.set(name, value)
    },
    window: { addEventListener: (name, callback) => { events[name] = callback; } }
  });
  vm.runInContext(source, context);
  return { element, picker, title, root: htmlRoot, context, events };
}

test('selects English browser variants and falls back to Simplified Chinese', () => {
  assert.equal(setup('en-GB').title.textContent, 'Conversation gallery');
  assert.equal(setup('zh-TW').title.textContent, '会话图库');
  assert.equal(setup('es-ES').root.lang, 'zh-CN');
  assert.equal(setup('en-US', new Map([[key, 'invalid']])).picker.value, 'auto');
});

test('switches current status and accessibility labels, remembers the choice, and restores auto', () => {
  const storage = new Map();
  const panel = setup('en-US', storage);
  const status = panel.element();
  const preview = panel.element();
  panel.context.ui(status, '正在获取原图 · 第 2/3 次尝试');
  panel.context.ui(preview, '预览第 4 张原图', 'aria');
  assert.equal(status.textContent, 'Collecting original · attempt 2 of 3');
  assert.equal(preview.getAttribute('aria-label'), 'Preview original image 4');
  panel.picker.value = 'zh-CN';
  panel.picker.change();
  assert.equal(status.textContent, '正在获取原图 · 第 2/3 次尝试');
  assert.equal(preview.getAttribute('aria-label'), '预览第 4 张原图');
  const reopened = setup('en-US', storage);
  assert.equal(reopened.root.lang, 'zh-CN');
  assert.equal(reopened.picker.value, 'zh-CN');
  panel.picker.value = 'auto';
  panel.picker.change();
  reopened.events.storage({ key });
  assert.equal(reopened.root.lang, 'en');
  assert.equal(reopened.picker.value, 'auto');
});

test('translates existing error records and preserves unknown browser error text', () => {
  const { context } = setup('en-US');
  assert.equal(context.translateText('正在获取原图 · 第 4/5 次尝试', 'en'), 'Collecting original · attempt 4 of 5');
  assert.equal(context.translateText('3. 官方保存按钮不可用', 'en'), '3. The site’s save button is unavailable.');
  assert.equal(context.translateText('保存断点失败：图片传输不完整', 'en'),
    'Could not save the checkpoint: Image transfer was incomplete.');
  assert.equal(context.translateText('HTTP 403', 'en'), 'HTTP 403');
});

test('every marked static panel message has an English translation', () => {
  const { context } = setup('en-US');
  const panel = readFileSync(join(root, 'panel.html'), 'utf8');
  const messages = [...panel.matchAll(/data-l10n-\w+="([^"]+)"/g)];
  assert.ok(messages.length > 20);
  for (const [, text] of messages) assert.notEqual(context.translateText(text, 'en'), text, text);
});

test('keeps the requested bilingual brand in both browser locales and in the sidebar', () => {
  for (const locale of ['zh_CN', 'en']) {
    const catalog = JSON.parse(readFileSync(join(root, '_locales', locale, 'messages.json'), 'utf8'));
    assert.equal(catalog.extensionName.message, '图拾 · ChatImageShelf');
  }
  const panel = readFileSync(join(root, 'panel.html'), 'utf8');
  assert.match(panel, /<title>图拾 · ChatImageShelf<\/title>/);
  assert.match(panel, /<h1><span lang="zh-CN">图拾<\/span> · <span lang="en">ChatImageShelf<\/span><\/h1>/);
});
