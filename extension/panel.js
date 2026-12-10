const $ = id => document.getElementById(id);
const controls = ['start', 'manual', 'pause', 'retry', 'export', 'clear'];
controls.forEach(id => { $(id).disabled = true; });
const attemptsPicker = $('attempts');
const attemptsKey = 'chat-image-shelf-attempts';
try {
  const storedAttempts = localStorage.getItem(attemptsKey);
  if ([...attemptsPicker.options].some(option => option.value === storedAttempts)) {
    attemptsPicker.value = storedAttempts;
  }
} catch {}
attemptsPicker.addEventListener('change', () => {
  try {
    localStorage.setItem(attemptsKey, attemptsPicker.value);
  } catch {}
});
const status = message => ui($('status'), message);
const miB = bytes => bytes > 0 && bytes < 1048576
  ? `${Math.max(1, Math.round(bytes / 1024))} KiB`
  : `${(bytes / 1048576).toFixed(1)} MiB`;
let tabId;
let bindVersion = 0;
let route;
let platform;
let records = new Map();
let frame = 0;
let operation;
let pause;
let discard = false;
let clearRoute;
const isScanning = () => operation === 'scan' || operation === 'retry' || operation === 'manual';
const gallery = new ImageGallery({
  gallery: $('gallery'), empty: $('empty'), pagination: $('pagination'),
  previous: $('previous'), next: $('next'), pageLabel: $('page-label'), count: $('gallery-count'),
  notice: $('notice'), preview: $('preview'), previewImage: $('preview-image'),
  previewTitle: $('preview-title'), previewInfo: $('preview-info'), previewDownload: $('preview-download')
}, { read: originalBlob, download: downloadOriginal, size: miB, saveDimensions: saveImageDimensions });

function identify(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:') return;
  if (['chatgpt.com', 'chat.openai.com'].includes(url.hostname) &&
      /^\/(?:g\/[^/]+\/)?c\/[^/]+\/?$/.test(url.pathname)) return 'chatgpt';
  if (url.hostname === 'gemini.google.com' &&
      /^\/(?:u\/\d+\/)?app\/[^/]+\/?$/.test(url.pathname)) return 'gemini';
}

function uniqueImages() {
  const images = new Map();
  for (const row of records.values()) {
    const previous = images.get(row.hash);
    if (row.hash && (!previous || row.time < previous.time)) images.set(row.hash, row);
  }
  return [...images.values()].sort((a, b) => a.time - b.time);
}

async function refreshRecords() {
  records = new Map((await listRecords(route)).map(row => [row.key, row]));
}

function scheduleRender() {
  if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); });
}

function render() {
  const files = uniqueImages();
  const failed = [...records.values()].filter(row => row.error);
  $('images').textContent = files.length;
  $('duplicates').textContent = records.size - failed.length - files.length;
  document.querySelector('.task').dataset.running = String(isScanning());
  gallery.update(route, files);
  $('failures').textContent = failed.length;
  $('size').textContent = miB(files.reduce((sum, file) => sum + file.size, 0));
  $('details').hidden = !failed.length;
  $('errors').replaceChildren(...failed.slice(0, 100).map((entry, index) => {
    const item = document.createElement('li');
    ui(item, `${index + 1}. ${entry.error}`);
    return item;
  }));
  if (failed.length > 100) {
    const more = document.createElement('li');
    ui(more, `还有 ${failed.length - 100} 个失败项`);
    $('errors').append(more);
  }
  ui($('start'), records.size ? '继续收集' : '开始收集');
  $('manual').hidden = platform !== 'chatgpt';
  $('manual').disabled = !route || Boolean(operation);
  $('pause').hidden = !isScanning();
  $('retry').hidden = !failed.length;
  ui($('clear'), isScanning() ? '停止并清理' : '清理');
  $('start').disabled = !route || Boolean(operation);
  attemptsPicker.disabled = isScanning();
  $('pause').disabled = !pause;
  $('retry').disabled = !route || Boolean(operation) || !failed.length;
  $('export').disabled = !files.length || Boolean(operation);
  $('clear').disabled = discard || !route || (isScanning() ? false : !records.size || Boolean(operation));
}

async function locked(name, work) {
  if (operation || !route) return;
  operation = name;
  render();
  try {
    await navigator.locks.request(`archive:${route}`, { ifAvailable: true }, async lock => {
      if (!lock) throw new Error('此会话正在另一任务页处理');
      await refreshRecords();
      try {
        if (!discard) await work();
      } finally {
        if (discard) await clearCurrentArchive();
      }
    });
  } catch (error) {
    status(error.message);
  } finally {
    pause = undefined;
    discard = false;
    operation = undefined;
    render();
    // Re-bind to the active tab once the task releases the conversation.
    void bindActiveTab();
  }
}

function decode(data) {
  if (typeof Uint8Array.fromBase64 === 'function') return Uint8Array.fromBase64(data);
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function currentTarget() {
  const tab = await chrome.tabs.get(tabId);
  const url = new URL(tab.url || 'about:blank');
  if (url.origin + url.pathname !== route) throw new Error('会话已切换，请回到原会话或重新打开扩展');
}

async function scan(retryOnly, manual = false) {
  await currentTarget();
  if (discard) return;
  const target = { tabId };
  // Claim the exact document to avoid running on a new conversation after navigation.
  const [injected] = await chrome.scripting.executeScript({
    target, func: () => location.origin + location.pathname
  });
  if (discard) return;
  if (injected.result !== route) throw new Error('会话已切换');
  const documentId = injected.documentId;
  const boundTarget = { tabId, documentIds: [documentId] };
  await chrome.scripting.executeScript({ target: boundTarget, files: ['bridge.js'] });
  if (discard) return;
  const port = chrome.tabs.connect(tabId, { documentId, name: `image-archive:${crypto.randomUUID()}` });
  let partial;
  let connected = true;
  let saving = Promise.resolve();
  let timer;
  let pauseRequested = false;
  const seen = new Set();
  const snapshot = [...records.values()];
  const config = {
    type: 'configure', route, retryOnly, manual,
    totalAttempts: Number(attemptsPicker.value),
    finished: snapshot.filter(row => row.hash).map(row => row.key),
    failed: snapshot.filter(row => row.error).map(row => row.key)
  };

  const outcome = await new Promise(resolve => {
    function finish(result) {
      clearTimeout(timer);
      resolve(result);
    }
    pause = () => {
      pauseRequested = true;
      pause = undefined;
      port.postMessage({ type: 'pause' });
      status(discard ? '正在停止收集并清理…' : '正在暂停…');
      render();
    };
    render();
    status(manual ? '请点击会话里的生成图片。' : retryOnly ? '正在定位失败图片…' : '正在扫描会话历史…');
    timer = setTimeout(() => finish({ error: '会话页启动超时，请刷新原会话后继续' }), 18000);
    port.onDisconnect.addListener(() => {
      connected = false;
      void chrome.runtime.lastError;
      finish({ error: '会话页已关闭或刷新。已保存的图片可继续使用。' });
    });

    function reply(id, error) {
      if (connected) port.postMessage({ type: 'ack', id, error });
    }

    port.onMessage.addListener(msg => {
      try {
        if (msg.type === 'probe') {
          port.postMessage({ ...config, binary: msg.blob instanceof Blob && msg.blob.size === 1 });
          return;
        }
        if (msg.type === 'configured') {
          // The adapter's execution promise also resolves when its cleanup completes.
          chrome.scripting.executeScript({ target: boundTarget, world: 'MAIN',
            files: ['format.js', 'page-task.js', `${platform}.js`]
          }).catch(error => finish({ error: error.message }));
          return;
        }
        if (msg.type === 'started') {
          clearTimeout(timer);
          return;
        }
        if (msg.type === 'done') {
          finish(msg);
          return;
        }
        if (msg.type === 'progress') {
          if (!pauseRequested) status(`正在获取原图 · 第 ${Number(msg.attempt) || 1}/${config.totalAttempts} 次尝试`);
          return;
        }
        if (msg.type === 'waiting') {
          if (!pauseRequested) status('正在等待会话图片加载…');
          return;
        }
        if (msg.type === 'image-start') {
          if (partial || !Number.isSafeInteger(msg.size) || msg.size < 1 ||
              msg.size > 64 * 1024 * 1024 || typeof msg.key !== 'string' || msg.key.length > 8192) {
            throw new Error('收到无效的图片数据');
          }
          partial = { id: msg.id, key: msg.key, size: msg.size, offset: 0, chunks: [] };
          return;
        }
        if (msg.type === 'image-chunk') {
          if (!partial || msg.id !== partial.id || typeof msg.data !== 'string' || msg.data.length > 350000) {
            throw new Error('收到无效的图片分块');
          }
          const bytes = decode(msg.data);
          partial.offset += bytes.length;
          if (!bytes.length || partial.offset > partial.size) throw new Error('图片分块长度不符');
          partial.chunks.push(bytes);
          port.postMessage({ type: 'credit' });
          return;
        }
        if (!['image-end', 'image-blob', 'failure'].includes(msg.type)) return;
        function verifyKey(key) {
          if (typeof key !== 'string' || !key.length || key.length > 8192) throw new Error('无效的任务编号');
        }
        let write;
        if (msg.type === 'image-end') {
          if (!partial || msg.id !== partial.id || partial.offset !== partial.size) {
            throw new Error('图片传输不完整');
          }
          const { key, chunks } = partial;
          partial = undefined;
          write = () => saveImage(route, key, new Blob(chunks));
        } else if (msg.type === 'image-blob') {
          verifyKey(msg.key);
          if (!(msg.blob instanceof Blob) || !msg.blob.size || msg.blob.size > 64 * 1024 * 1024) {
            throw new Error('收到无效的图片数据');
          }
          write = () => saveImage(route, msg.key, msg.blob);
        } else {
          verifyKey(msg.key);
          write = () => saveFailure({
            route, key: msg.key, error: String(msg.message || '获取失败').slice(0, 400), time: Date.now()
          });
        }
        saving = saving.then(write).then(record => {
          records.set(record.key, record);
          seen.add(record.key);
          scheduleRender();
          reply(msg.id);
          if (!pauseRequested) status(retryOnly ? '正在定位剩余失败项…' : '正在扫描剩余会话历史…');
        }).catch(error => {
          reply(msg.id, error.message);
          finish({ error: `保存断点失败：${error.message}` });
        });
      } catch (error) {
        reply(msg.id, error.message);
        finish({ error: error.message });
      }
    });

    port.postMessage({ type: 'probe' });
  });

  pause = undefined;
  if (connected) port.disconnect();
  await saving;
  if (discard) return;
  if (outcome.error && !outcome.stopped) status(outcome.error);
  else if (outcome.stopped || pauseRequested) status('已暂停。继续时会跳过已保存的图片。');
  else if (retryOnly && config.failed.some(key => !seen.has(key))) status('重试扫描结束，部分失败项未能重新定位。');
  else if (!records.size && outcome.candidates === 0) status('扫描结束，未识别到图片卡片。可用「点图收集」，然后点击会话中的大图。');
  else if (!records.size) status('扫描结束，未发现可下载的生成图片。');
  else if ([...records.values()].some(row => row.error)) status('扫描结束，仍有失败项。可以重试或导出已保存图片。');
  else status('扫描完成，可以导出 ZIP。');
}

function buildZip(entries) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('zip-worker.js');
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.zip);
    };
    worker.onerror = event => {
      worker.terminate();
      reject(new Error(event.message || 'ZIP 打包进程异常'));
    };
    worker.postMessage(entries);
  });
}

async function exportZip() {
  const files = uniqueImages().sort((a, b) => a.time - b.time);
  if (!files.length) return;
  const day = new Date();
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
  const base = `${platform}_${date}`;
  const groups = [[]];
  let size = 0;
  for (const record of files) {
    if (size + record.size > 512 * 1024 * 1024 || groups.at(-1).length >= 10000) {
      groups.push([]);
      size = 0;
    }
    groups.at(-1).push(record);
    size += record.size;
  }
  let number = 0;
  let skipped = 0;
  let submitted = 0;
  let exported = 0;
  for (const [index, group] of groups.entries()) {
    const entries = [];
    for (const record of group) {
      let blob;
      try {
        blob = await originalBlob(route, record);
      } catch {
        skipped++;
        continue;
      }
      entries.push({
        blob,
        filename: `${platform}_${String(++number).padStart(4, '0')}.${record.ext}`
      });
      exported++;
    }
    if (!entries.length) continue;
    status(`正在打包第 ${index + 1}/${groups.length} 个 ZIP…`);
    const zip = await buildZip(entries);
    const suffix = groups.length > 1 ? `_part${index + 1}` : '';
    await submitDownload(zip, `${base}${suffix}.zip`);
    submitted++;
  }
  if (!submitted) {
    status('原图缓存已清理或不可用');
    return;
  }
  status(`已提交 ${submitted} 个 ZIP 下载，共 ${exported} 张原图。请在浏览器下载列表查看进度。`);
  if (skipped) ui($('notice'), `有 ${skipped} 张图片缓存缺失，已跳过。`);
}

$('manual').onclick = () => locked('manual', () => scan(false, true));
$('start').onclick = () => locked('scan', () => scan(false));
$('retry').onclick = () => locked('retry', () => scan(true));
$('pause').onclick = () => pause?.();
$('export').onclick = () => locked('export', exportZip);
async function clearCurrentArchive() {
  await clearArchive(route, records.values());
  records.clear();
  gallery.releasePreview();
  if ($('preview').open) $('preview').close();
  ui($('notice'), '');
  status('已清理图片、失败项和断点。');
}

$('clear').onclick = () => {
  ui($('clear-description'), isScanning()
    ? '将停止收集，并删除这条会话已缓存的图片、失败记录和断点。已下载到电脑的文件会保留。'
    : '将删除这条会话缓存的图片、失败记录和断点。已下载到电脑的文件会保留。');
  clearRoute = route;
  $('confirm-clear').returnValue = '';
  $('confirm-clear').showModal();
};
$('confirm-clear').addEventListener('close', () => {
  if ($('confirm-clear').returnValue !== 'discard') return;
  if (clearRoute !== route) {
    status('会话已切换，清理已取消');
    return;
  }
  if (isScanning()) {
    discard = true;
    if (pause) pause();
    else status('正在停止收集并清理…');
    render();
  } else {
    locked('clear', clearCurrentArchive);
  }
});

async function originalBlob(archiveRoute, file) {
  const stored = await readImage(archiveRoute, file.hash);
  if (!stored?.blob) throw new Error('原图缓存已清理或不可用');
  const mime = { jpg: 'image/jpeg', tif: 'image/tiff' }[file.ext] || `image/${file.ext}`;
  return stored.blob.slice(0, stored.blob.size, mime);
}

function downloadOriginal(archiveRoute, file) {
  const source = identify(archiveRoute);
  return originalBlob(archiveRoute, file).then(blob =>
    submitDownload(blob, `${source}_${file.hash.slice(0, 12)}.${file.ext}`)
  );
}

async function bindActiveTab() {
  // Keep a running task bound to the conversation from which it started.
  if (operation) return;
  const version = ++bindVersion;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (version !== bindVersion || operation) return;
    const source = new URL(tab?.url || 'about:blank');
    const next = source.origin + source.pathname;
    if (route === next && tabId === tab?.id) return;

    route = undefined;
    records.clear();
    if ($('confirm-clear').open) {
      $('confirm-clear').returnValue = '';
      $('confirm-clear').close();
    }
    tabId = tab?.id;
    platform = identify(source);
    ui($('source'), platform === 'chatgpt' ? 'ChatGPT 会话' : platform === 'gemini' ? 'Gemini 会话' : '');
    render();
    if (!platform || tabId === undefined) {
      status('请在当前标签页打开 ChatGPT 或 Gemini 的具体会话。');
      return;
    }

    status('正在读取本地进度…');
    const saved = await listRecords(next);
    if (version !== bindVersion || operation) return;
    route = next;
    records = new Map(saved.map(row => [row.key, row]));
    status(records.size ? '已恢复本会话断点。' : '可以开始扫描会话中的生成图片。');
    render();
  } catch (error) {
    if (version !== bindVersion) return;
    route = undefined;
    render();
    status(error.message);
  }
}

chrome.tabs.onActivated.addListener(bindActiveTab);
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (tab.active && (change.url || change.status === 'complete')) bindActiveTab();
});
bindActiveTab();
