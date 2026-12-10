/* exported ui */
const localePreferenceKey = 'chat-image-shelf-language';
const supportedLocales = ['zh-CN', 'en'];

function resolveLocale(preference, browserLocale) {
  if (supportedLocales.includes(preference)) return preference;
  return /^en(?:[-_]|$)/i.test(browserLocale || '') ? 'en' : 'zh-CN';
}

const english = {
  '每张图最多尝试': 'Max attempts per image',
  '1 次（快速）': '1 (quick)',
  '3 次（推荐）': '3 (recommended)',
  '5 次（弱网）': '5 (slow connection)',
  '正在等待会话图片加载…': 'Waiting for conversation images to load…',
  '当前会话': 'Current conversation',
  '收集任务': 'Collection task',
  '正在载入…': 'Loading…',
  '原图': 'Original image',
  '原图数量': 'Images',
  '已去重': 'Deduped',
  '失败': 'Failed',
  '容量': 'Size',
  '开始收集': 'Start collecting',
  '继续收集': 'Resume collection',
  '点图收集': 'Pick image',
  '暂停并保留': 'Pause and keep',
  '重试失败项': 'Retry failed',
  '清理': 'Clear',
  '停止并清理': 'Stop and clear',
  '语言': 'Language',
  '跟随浏览器': 'Browser default',
  '失败详情': 'Failure details',
  '会话图库': 'Conversation gallery',
  '已保存的原图': 'Saved original images',
  '导出 ZIP': 'Export ZIP',
  '图库还是空的': 'No images yet',
  '收集完成的图片会出现在这里，可逐张下载。': 'Collected images appear here for individual download.',
  '图库分页': 'Gallery pagination',
  '上一页': 'Previous',
  '下一页': 'Next',
  '清理当前会话？': 'Clear this conversation?',
  '返回': 'Go back',
  '确认清理': 'Clear data',
  '原图预览': 'Original image preview',
  '关闭': 'Close',
  '下载原图': 'Download original',
  '预览不可用': 'Preview unavailable',
  '等待收集': 'Ready to collect',
  '尺寸待读取': 'Reading dimensions',
  '尺寸不可读取': 'Dimensions unavailable',
  'TIFF 暂不支持预览': 'TIFF preview is not supported',
  '浏览器无法预览 TIFF，可直接下载原图。': 'This browser cannot preview TIFF. Download the original instead.',
  '已提交原图下载，可在浏览器下载列表查看。': 'Download requested. Check your browser downloads.',
  '此会话正在另一任务页处理': 'Another panel is already processing this conversation.',
  '会话已切换，请回到原会话或重新打开扩展': 'Conversation changed. Return to the original conversation or reopen the extension.',
  '会话已切换': 'Conversation changed.',
  '会话已切换，清理已取消': 'Conversation changed. Clear was cancelled.',
  '正在停止收集并清理…': 'Stopping collection and clearing data…',
  '正在暂停…': 'Pausing…',
  '请点击会话里的生成图片。': 'Click a generated image in the conversation.',
  '正在定位失败图片…': 'Locating failed images…',
  '正在扫描会话历史…': 'Scanning conversation history…',
  '会话页启动超时，请刷新原会话后继续': 'Timed out starting the task. Refresh the conversation and try again.',
  '会话页已关闭或刷新。已保存的图片可继续使用。': 'Conversation closed or refreshed. Saved images are still available.',
  '收到无效的图片数据': 'Received invalid image data.',
  '收到无效的图片分块': 'Received an invalid image chunk.',
  '图片分块长度不符': 'Image chunk length does not match.',
  '无效的任务编号': 'Invalid task ID.',
  '图片传输不完整': 'Image transfer was incomplete.',
  '获取失败': 'Could not collect the image.',
  '正在定位剩余失败项…': 'Locating remaining failed images…',
  '正在扫描剩余会话历史…': 'Scanning the rest of the conversation…',
  '已暂停。继续时会跳过已保存的图片。': 'Paused. Saved images will be skipped when you resume.',
  '重试扫描结束，部分失败项未能重新定位。': 'Retry scan finished. Some failed images could not be located.',
  '扫描结束，未识别到图片卡片。可用「点图收集」，然后点击会话中的大图。': 'No image cards recognized. Choose Pick image, then click a full-size image in the conversation.',
  '扫描结束，未发现可下载的生成图片。': 'No downloadable generated images found.',
  '扫描结束，仍有失败项。可以重试或导出已保存图片。': 'Some images failed. Retry them or export the images already saved.',
  '扫描完成，可以导出 ZIP。': 'Scan complete. You can export the ZIP.',
  'ZIP 打包进程异常': 'ZIP worker failed.',
  '已清理图片、失败项和断点。': 'Images, failures, and checkpoints were cleared.',
  '将停止收集，并删除这条会话已缓存的图片、失败记录和断点。已下载到电脑的文件会保留。': 'Stops collection and deletes this conversation’s cached images, failures, and checkpoints. Downloaded files stay on your device.',
  '将删除这条会话缓存的图片、失败记录和断点。已下载到电脑的文件会保留。': 'Deletes this conversation’s cached images, failures, and checkpoints. Downloaded files stay on your device.',
  '原图缓存已清理或不可用': 'The original image is no longer available in the cache.',
  'ChatGPT 会话': 'ChatGPT conversation',
  'Gemini 会话': 'Gemini conversation',
  '请在当前标签页打开 ChatGPT 或 Gemini 的具体会话。': 'Open a ChatGPT or Gemini conversation in the current tab.',
  '正在读取本地进度…': 'Loading saved progress…',
  '已恢复本会话断点。': 'Saved progress restored.',
  '可以开始扫描会话中的生成图片。': 'Ready to scan this conversation for generated images.',
  '任务已暂停或会话页面已切换': 'The task was paused or the conversation changed.',
  '保存断点超时': 'Saving the checkpoint timed out.',
  '任务已暂停': 'The task was paused.',
  '单张图片超过 64 MiB 或数据无效': 'The image exceeds 64 MiB or is invalid.',
  '图片大小无效': 'Invalid image size.',
  '传输图片数据超时': 'Image transfer timed out.',
  '不支持的图片地址': 'Unsupported image URL.',
  '官方保存按钮不可用': 'The site’s save button is unavailable.',
  '下载菜单中未找到原图保存选项': 'No original-image save option was recognized in the download menu.',
  '官方保存按钮已点击，但没有捕获到原图响应': 'The save button was clicked, but no original image response was captured.',
  '图片节点已失效': 'The image is no longer on the page.',
  '已打开图片，但当前查看器没有可识别的官方保存按钮': 'The image opened, but no site save button was recognized.',
  '未找到聊天滚动容器': 'Could not find the conversation’s scroll area.',
  '缩略图节点失效': 'The thumbnail is no longer on the page.',
  '图片未加载或无法确认选中图片': 'The image did not load or could not be identified.',
  '图片尚未加载': 'The image has not loaded yet.',
  '等待选图超时。请重新点击「点图收集」，再点会话里的生成图。': 'Image selection timed out. Choose Pick image and click a generated image.',
  '达到最大扫描次数，可能存在未加载图片': 'The scan limit was reached. Some images may still be unloaded.',
  '原图按钮已失效': 'The original-image button is no longer on the page.',
  '原图下载按钮不可用': 'The original-image download button is unavailable.',
  '达到扫描上限，历史消息可能尚未扫描完': 'The scan limit was reached. Some history may not have been scanned.',
  '未检测到 Gemini 原图按钮': 'No Gemini original-image buttons were detected.',
  '本地存储操作中断': 'The local storage operation was interrupted.',
  '图片数据为空或无效': 'The image data is empty or invalid.',
  'ZIP 文件数量超过限制': 'The ZIP contains too many files.',
  'ZIP 超过 4 GiB，请分批导出': 'The ZIP exceeds 4 GiB. Export smaller batches.',
  'ZIP 超过容量限制': 'The ZIP exceeds its size limit.'
};

const englishPatterns = [
  [/^还有 (\d+) 个失败项$/, '$1 more failed items'],
  [/^(\d+) 张原图$/, '$1 original images'],
  [/^预览第 (\d+) 张原图$/, 'Preview original image $1'],
  [/^下载第 (\d+) 张原图$/, 'Download original image $1'],
  [/^第 (\d+) 张原图$/, 'Original image $1'],
  [/^正在获取原图 · 第 (\d+)\/(\d+) 次尝试$/, 'Collecting original · attempt $1 of $2'],
  [/^正在打包第 (\d+)\/(\d+) 个 ZIP…$/, 'Building ZIP $1 of $2…'],
  [/^已提交 (\d+) 个 ZIP 下载，共 (\d+) 张原图。请在浏览器下载列表查看进度。$/, 'Requested $1 ZIP downloads containing $2 originals. Check your browser downloads.'],
  [/^有 (\d+) 张图片缓存缺失，已跳过。$/, '$1 images were missing from the cache and were skipped.'],
  [/^保存断点失败[：:]\s*/, 'Could not save the checkpoint: '],
  [/^无法识别图片格式[：:]\s*/, 'Unrecognized image format: '],
  [/^未能捕获原图数据[：:]\s*/, 'Could not capture the original: '],
  [/^(\d+\. )/, '$1']
];

function translateText(source, locale) {
  if (locale !== 'en') return source;
  if (Object.hasOwn(english, source)) return english[source];
  for (const [pattern, replacement] of englishPatterns) {
    const match = pattern.exec(source);
    if (!match) continue;
    return match[0].replace(pattern, replacement) + (match[0] === source ? '' :
      translateText(source.slice(match[0].length), locale));
  }
  return source;
}

function currentLocale() {
  let preference;
  try {
    preference = localStorage.getItem(localePreferenceKey);
  } catch {}
  return resolveLocale(preference, chrome.i18n.getUILanguage());
}

function localizeElement(element) {
  const locale = document.documentElement.lang;
  for (const [key, attr] of [['text', null], ['aria', 'aria-label'], ['alt', 'alt'], ['placeholder', 'data-preview-placeholder']]) {
    const original = element.getAttribute(`data-l10n-${key}`);
    if (original === null) continue;
    const translated = translateText(original, locale);
    if (attr) element.setAttribute(attr, translated);
    else element.textContent = translated;
  }
}

function ui(element, text, key = 'text') {
  element.setAttribute(`data-l10n-${key}`, text);
  localizeElement(element);
}

function applyLocale(locale) {
  document.documentElement.lang = locale;
  document.querySelectorAll('[data-l10n-text],[data-l10n-aria],[data-l10n-alt],[data-l10n-placeholder]')
    .forEach(localizeElement);
}

const localePicker = document.getElementById('language');
function syncLocale() {
  try {
    const value = localStorage.getItem(localePreferenceKey);
    localePicker.value = supportedLocales.includes(value) ? value : 'auto';
  } catch {}
  applyLocale(currentLocale());
}
syncLocale();
localePicker.addEventListener('change', () => {
  try {
    localStorage.setItem(localePreferenceKey, localePicker.value);
  } catch {}
  applyLocale(resolveLocale(localePicker.value, chrome.i18n.getUILanguage()));
});
window.addEventListener('storage', event => {
  if (event.key === localePreferenceKey) syncLocale();
});
