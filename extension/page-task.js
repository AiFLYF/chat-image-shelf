(() => {
  if (globalThis.imageArchiveTask) return;
  const tag = 'conversation-image-archive';
  const origin = location.origin;
  let busy = false;

  // The isolated bridge transfers each image, then acknowledges its committed checkpoint.
  globalThis.imageArchiveTask = async () => {
    if (busy) return null;
    const route = location.origin + location.pathname;
    busy = true;
    const token = await new Promise(resolve => {
      let deadline;
      function waitStart(event) {
        const msg = event.data;
        if (event.source !== window || event.origin !== origin ||
            msg?.tag !== tag || msg.type !== 'start') return;
        cleanup();
        resolve(msg);
      }
      function cleanup() {
        clearTimeout(deadline);
        removeEventListener('message', waitStart);
      }
      addEventListener('message', waitStart);
      deadline = setTimeout(() => { cleanup(); resolve(null); }, 5000);
      window.postMessage({ tag, type: 'ready' }, origin);
    });
    if (!token) {
      busy = false;
      return null;
    }
    const controller = new AbortController();
    if (token.paused || token.route !== route || location.origin + location.pathname !== route) controller.abort();
    const send = (type, fields = {}) =>
      window.postMessage({ tag, session: token.session, type, ...fields }, origin);
    const finished = new Set(token.finished);
    const failed = new Set(token.failed);
    const pending = new Map();
    let sequence = 0;
    let heartbeat = performance.now();

    function receive(event) {
      const msg = event.data;
      if (event.source !== window || event.origin !== origin ||
          msg?.tag !== tag || msg.session !== token.session) return;
      if (msg.type === 'pause') controller.abort();
      if (msg.type === 'heartbeat') heartbeat = performance.now();
      if (msg.type === 'ack') pending.get(msg.id)?.(msg.error);
    }
    addEventListener('message', receive);
    const monitor = setInterval(() => {
      if (location.origin + location.pathname !== route || performance.now() - heartbeat > 45000) {
        controller.abort();
      }
    }, 500);

    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const stopped = () => controller.signal.aborted || location.origin + location.pathname !== route;
    const check = () => {
      if (stopped()) throw new Error('任务已暂停或会话页面已切换');
    };

    async function commit(type, fields) {
      check();
      const id = ++sequence;
      await new Promise((resolve, reject) => {
        const deadline = setTimeout(() => done('保存断点超时'), 90000);
        const abort = () => done('任务已暂停');
        function done(error) {
          pending.delete(id);
          clearTimeout(deadline);
          controller.signal.removeEventListener('abort', abort);
          if (error) reject(new Error(error));
          else resolve();
        }
        pending.set(id, done);
        controller.signal.addEventListener('abort', abort, { once: true });
        send(type, { ...fields, id });
      });
    }

    return {
      route, sleep, stopped, check, signal: controller.signal, manual: token.manual === true,
      async process(key, collect, gap) {
        check();
        if (finished.has(key) || (token.retryOnly && !failed.has(key))) return;
        let result;
        let message;
        for (let attempt = 1; attempt <= 3; attempt++) {
          check();
          send('progress', { attempt });
          try {
            result = await collect();
            check();
            if (!(result?.blob instanceof Blob) || result.blob.size < 1 ||
                result.blob.size > 64 * 1024 * 1024) {
              throw new Error('单张图片超过 64 MiB 或数据无效');
            }
            break;
          } catch (error) {
            result = undefined;
            check();
            message = String(error.message || error).slice(0, 400);
            if (attempt < 3) await sleep(attempt === 1 ? 1200 : 3000);
          }
        }
        if (result) {
          await commit('image', { key, blob: result.blob });
          finished.add(key);
        } else {
          await commit('failure', { key, message });
        }
        await sleep(gap);
      },
      finish(error = this.error, candidates) {
        clearInterval(monitor);
        removeEventListener('message', receive);
        busy = false;
        send('done', { stopped: stopped(), error, candidates });
      }
    };
  };
})();
