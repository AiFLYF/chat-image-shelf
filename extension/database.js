/* exported listRecords, saveFailure, saveImage, readImage, saveImageDimensions, clearArchive */
const opened = new Promise((resolve, reject) => {
  const request = indexedDB.open('conversation-image-archive', 1);
  request.onupgradeneeded = () => {
    const records = request.result.createObjectStore('records', { keyPath: ['route', 'key'] });
    records.createIndex('route', 'route');
    request.result.createObjectStore('images', { keyPath: ['route', 'hash'] });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function transact(stores, mode, callback) {
  const db = await opened;
  return new Promise((resolve, reject) => {
    const txn = db.transaction(stores, mode, { durability: mode === 'readwrite' ? 'strict' : 'default' });
    let result;
    txn.oncomplete = () => resolve(result?.result);
    txn.onabort = () => reject(txn.error || new Error('本地存储操作中断'));
    try {
      result = callback(txn);
    } catch (error) {
      txn.abort();
      reject(error);
    }
  });
}

const listRecords = route =>
  transact(['records'], 'readonly', tx => tx.objectStore('records').index('route').getAll(route));

const saveFailure = async entry => {
  await transact(['records'], 'readwrite', tx => tx.objectStore('records').put(entry));
  return entry;
};

async function saveImage(route, key, blob) {
  const ext = await imageFormat(blob);
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  const record = { route, key, hash, ext, size: blob.size, time: Date.now() };
  await transact(['records', 'images'], 'readwrite', tx => {
    const images = tx.objectStore('images');
    const existing = images.getKey([route, hash]);
    existing.onsuccess = () => {
      if (!existing.result) images.put({ route, hash, blob });
      tx.objectStore('records').put(record);
    };
  });
  return record;
}

const readImage = (route, hash) =>
  transact(['images'], 'readonly', tx => tx.objectStore('images').get([route, hash]));

function saveImageDimensions(route, { key, hash, width, height }) {
  return transact(['records'], 'readwrite', tx => {
    const records = tx.objectStore('records');
    const lookup = records.get([route, key]);
    lookup.onsuccess = () => {
      const entry = lookup.result;
      if (entry?.hash === hash && !(entry.width && entry.height)) {
        records.put({ ...entry, width, height });
      }
    };
  });
}

function clearArchive(route, records) {
  return transact(['records', 'images'], 'readwrite', tx => {
    for (const { key } of records) {
      tx.objectStore('records').delete([route, key]);
    }
    // The caller holds the conversation lock and refreshed records, so every
    // image under this route belongs to this archive. Sweeping the whole range
    // also removes orphaned blobs left behind when a task key was reused.
    tx.objectStore('images').delete(IDBKeyRange.bound([route], [route, []]));
  });
}
