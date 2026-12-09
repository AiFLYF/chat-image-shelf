(() => {
  if (globalThis.imageArchiveBridge) return;
  globalThis.imageArchiveBridge = true;
  chrome.runtime.onConnect.addListener(port => {
    if (!port.name.startsWith('image-archive:')) return;
    const session = port.name.slice('image-archive:'.length);
    const tag = 'conversation-image-archive';
    const origin = location.origin;
    const surface = (type, msg = {}) => window.postMessage({ ...msg, tag, session, type }, origin);
    let start;
    let connected = true;
    let sending = false;
    let ready = false;
    let paused = false;
    let credit;

    port.onMessage.addListener(msg => {
      if (msg.type === 'probe') {
        port.postMessage({ type: 'probe', blob: new Blob(['1']) });
      }
      if (msg.type === 'configure') {
        start = msg;
        port.postMessage({ type: 'configured' });
      }
      if (msg.type === 'ack') surface('ack', msg);
      if (msg.type === 'pause') {
        paused = true;
        surface('pause');
      }
      if (msg.type === 'credit') credit?.(true);
    });

    async function receive(event) {
      const msg = event.data;
      if (event.source !== window || event.origin !== origin || msg?.tag !== tag) return;
      if (msg.type === 'ready' && start && !ready) {
        ready = true;
        surface('start', { ...start, paused });
        port.postMessage({ type: 'started' });
        return;
      }
      if (!ready || msg.session !== session) return;
      if (['failure', 'progress', 'done'].includes(msg.type)) {
        port.postMessage({ type: msg.type, id: msg.id, key: msg.key, message: msg.message,
          attempt: msg.attempt, stopped: msg.stopped, error: msg.error, candidates: msg.candidates });
        return;
      }
      if (msg.type !== 'image' || sending) return;

      sending = true;
      try {
        const { blob, id, key } = msg;
        if (!(blob instanceof Blob) || !blob.size || blob.size > 64 * 1024 * 1024) {
          throw new Error('图片大小无效');
        }
        if (start.binary) {
          port.postMessage({ type: 'image-blob', id, key, blob });
          return;
        }
        port.postMessage({ type: 'image-start', id, key, size: blob.size });
        for (let offset = 0; offset < blob.size && connected; offset += 262144) {
          const bytes = new Uint8Array(await blob.slice(offset, offset + 262144).arrayBuffer());
          if (!connected) return;
          let data;
          if (typeof bytes.toBase64 === 'function') {
            data = bytes.toBase64();
          } else {
            let binary = '';
            for (let i = 0; i < bytes.length; i += 8192) {
              binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
            }
            data = btoa(binary);
          }
          const acknowledged = new Promise(resolve => {
            const timeout = setTimeout(() => credit(false), 12000);
            credit = value => { clearTimeout(timeout); credit = undefined; resolve(value); };
          });
          port.postMessage({ type: 'image-chunk', id, data });
          if (!await acknowledged) throw new Error('传输图片数据超时');
        }
        if (connected) port.postMessage({ type: 'image-end', id });
      } catch (error) {
        surface('ack', { id: msg.id, error: error.message });
      } finally {
        sending = false;
      }
    }

    addEventListener('message', receive);
    const heartbeat = setInterval(() => surface('heartbeat'), 3000);
    port.onDisconnect.addListener(() => {
      connected = false;
      credit?.(false);
      surface('pause');
      clearInterval(heartbeat);
      removeEventListener('message', receive);
    });
  });
})();
