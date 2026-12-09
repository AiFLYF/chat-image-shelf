/* exported submitDownload */
const pendingDownloadUrls = new Map();

function releaseDownloadUrl(id) {
  const url = pendingDownloadUrls.get(id);
  if (!url) return;
  pendingDownloadUrls.delete(id);
  URL.revokeObjectURL(url);
}

chrome.downloads.onChanged.addListener(({ id, state }) => {
  if (state?.current === 'complete' || state?.current === 'interrupted') {
    releaseDownloadUrl(id);
  }
});

chrome.downloads.onErased.addListener(releaseDownloadUrl);

async function submitDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  let id;
  try {
    id = await chrome.downloads.download({ url, filename, conflictAction: 'uniquify' });
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }

  pendingDownloadUrls.set(id, url);
  // A small file can finish before downloads.download returns its ID.
  chrome.downloads.search({ id }).then(([item]) => {
    if (!item || item.state !== 'in_progress') releaseDownloadUrl(id);
  }).catch(() => {});
}
