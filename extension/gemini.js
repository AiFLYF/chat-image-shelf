
(async () => {
  'use strict';

  const task = await globalThis.imageArchiveTask();
  if (!task) return;
  const { check, sleep, route } = task;
  const taskSignal = task.signal;
  const CFG = { timeout: 55000, settle: 3000, gap: 650, historyWait: 3500, emptyWait: 8000 };
  const valid = () => !task.stopped() && route === location.origin + location.pathname;
  const format = globalThis.imageFormat;

  // ==================== 查找原图按钮 ====================

  const selector = [
    'download-generated-image-button',
    '[data-test-id="download-generated-image-button"]',
    '[data-test-id="image-download-button"]',
    '[data-testid="download-generated-image-button"]',
    '[data-testid="image-download-button"]',
    'button[aria-label*="download full size" i]',
    'button[aria-label*="下载原图"]',
    'button[aria-label*="下载完整"]',
    'button[aria-label*="下載完整"]'
  ].join(',');

  function hidden(el) {
    for (let n = el; n; n = n.parentElement) {
      if (
        n.hidden ||
        n.getAttribute('aria-hidden') === 'true' ||
        n.hasAttribute('inert')
      ) return true;

      const s = getComputedStyle(n);

      if (
        s.display === 'none' ||
        s.contentVisibility === 'hidden'
      ) return true;
    }

    return false;
  }

  function buttons() {
    return [...new Set(
      [...document.querySelectorAll(selector)]
        .map(n =>
          n.matches('button,[role="button"]')
            ? n
            : n.querySelector('button,[role="button"]')
        )
        .filter(n =>
          n &&
          n.closest('model-response') &&
          !n.closest('user-query') &&
          !hidden(n.closest('model-response'))
        )
    )];
  }

  function findScroller() {
    const scrollable = el => el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 5 &&
      /auto|scroll/.test(getComputedStyle(el).overflowY);
    const response = document.querySelector('model-response');
    for (let el = response?.parentElement; el; el = el.parentElement) {
      if (scrollable(el)) return el;
    }
    return [...document.querySelectorAll('main, infinite-scroller, [role="main"]')].find(scrollable) ||
      document.scrollingElement;
  }

  // ==================== 原图地址识别 ====================

  function originalURL(value) {
    try {
      const u = new URL(value, location.href);

      return (
        u.protocol === 'https:' &&
        u.hostname.endsWith('.googleusercontent.com') &&
        (
          /^\/(?:rd-)?gg-dl\//.test(u.pathname) ||
          (
            /^\/(?:rd-)?gg\//.test(u.pathname) &&
            /=s0-d(?:-I)?$/.test(u.pathname)
          )
        )
      );
    } catch {
      return false;
    }
  }

  // ==================== 保存原生浏览器方法 ====================

  const native = {
    fetch: window.fetch,
    create: URL.createObjectURL,
    click: HTMLAnchorElement.prototype.click,
    dispatch: HTMLAnchorElement.prototype.dispatchEvent
  };

  let active = null;
  let observer;
  // ==================== 保存原图数据 ====================

  function candidate(job, blob, url, kind) {
    if (
      active !== job ||
      !blob ||
      !blob.size
    ) return;

    job.last = performance.now();

    const request = (async () => {
      try {
        const ext = await format(blob);

        if (active !== job) return;

        if (kind === 'anchor') {
          job.anchor = { blob, ext, url, kind };
        } else if (!job.network) {
          job.network = { blob, ext, url, kind };
        }

      } catch (e) {
        job.errors.push(String(e));
      }
    })();

    job.tasks.push(request);
  }

  // ==================== 读取原图 URL ====================

  function readURL(job, url, kind) {
    if (job.read.has(url)) return;

    job.read.add(url);

    const request = (async () => {
      try {
        const r = await native.fetch.call(
          window,
          url,
          {
            credentials: 'include',
            signal: AbortSignal.any([taskSignal, AbortSignal.timeout(40000)])
          }
        );

        if (!r.ok) {
          throw new Error(`HTTP ${r.status}`);
        }

        const blob = await r.blob();

        candidate(job, blob, url, kind);

      } catch (e) {
        job.errors.push(String(e));
      }
    })();

    job.tasks.push(request);
  }

  // ==================== 拦截原生图片下载 ====================

  function intercept(a) {
    const job = active;

    if (!job || !valid() || !a?.href) {
      return false;
    }

    const url = a.href;

    if (
      !originalURL(url) &&
      !(
        a.hasAttribute('download') &&
        /^blob:|^data:image\//i.test(url)
      )
    ) {
      return false;
    }

    const blob = job.blobs.get(url);

    if (
      blob &&
      blob.type &&
      !/^image\//i.test(blob.type) &&
      blob.type !== 'application/octet-stream'
    ) {
      return false;
    }

    job.last = performance.now();

    if (blob) {
      candidate(job, blob, url, 'anchor');
    } else {
      readURL(job, url, 'anchor');
    }

    return true;
  }

  function wrappedCreate(obj) {
    const url = native.create.call(this, obj);

    if (active && obj instanceof Blob) {
      active.blobs.set(url, obj);
    }

    return url;
  }

  function wrappedClick(...args) {
    if (intercept(this)) return;

    return native.click.apply(this, args);
  }

  function wrappedDispatch(event) {
    if (
      event?.type === 'click' &&
      intercept(this)
    ) {
      event.preventDefault();
      return false;
    }

    return native.dispatch.call(this, event);
  }

  function captureClick(e) {
    if (e.isTrusted) return;
    const a = e.target?.closest?.('a');

    if (intercept(a)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  // ==================== 拦截 Fetch 网络请求 ====================

  async function wrappedFetch(...args) {
    const job = active;
    const req = args[0];

    const url =
      typeof req === 'string'
        ? req
        : req?.url || req?.href;

    const response = await native.fetch.apply(
      this,
      args
    );

    if (
      job &&
      job === active &&
      response.ok &&
      (
        originalURL(url) ||
        originalURL(response.url)
      )
    ) {
      job.last = performance.now();

      try {
        const clone = response.clone();

        const p = clone.blob()
          .then(blob =>
            candidate(
              job,
              blob,
              response.url || url,
              'fetch'
            )
          )
          .catch(e =>
            job.errors.push(String(e))
          );

        job.tasks.push(p);

      } catch (e) {
        job.errors.push(String(e));
      }
    }

    return response;
  }

  // ==================== 监听原图网络资源 ====================

  function observe(e) {
    if (
      active &&
      e.startTime >= active.started &&
      originalURL(e.name)
    ) {
      active.observed.add(e.name);
    }
  }

  // ==================== 逐张收集官方原图 ====================

  async function collect(btn) {
    check();

    if (!btn.isConnected) {
      throw new Error('原图按钮已失效');
    }

    btn.scrollIntoView({
      block: 'center',
      behavior: 'instant'
    });

    for (
      const el of new Set([
        btn,
        btn.closest('generated-image,single-image')
      ].filter(Boolean))
    ) {
      el.dispatchEvent(
        new MouseEvent('mouseover', {
          bubbles: true
        })
      );

      el.dispatchEvent(
        new MouseEvent('mouseenter')
      );
    }

    const ready = () =>
      btn.isConnected &&
      !btn.disabled &&
      btn.getAttribute('aria-disabled') !== 'true' &&
      btn.getAttribute('aria-busy') !== 'true';

    const deadline = Date.now() + 25000;

    while (!ready() && Date.now() < deadline) {
      check();
      await sleep(250);
    }

    if (!ready()) {
      throw new Error('原图下载按钮不可用');
    }

    await sleep(200);
    check();

    const job = active = {
      started: performance.now(),
      last: performance.now(),
      blobs: new Map(),
      observed: new Set(),
      read: new Set(),
      tasks: [],
      errors: [],
      anchor: null,
      network: null
    };

    try {
      // 触发 Gemini 官方原图下载
      btn.click();

      const end = Date.now() + CFG.timeout;

      while (Date.now() < end) {
        check();

        if (!observer && !job.anchor && !job.network && !job.read.size &&
            performance.now() - job.started >= CFG.settle) {
          performance.getEntriesByType('resource').forEach(observe);
        }

        const quiet =
          performance.now() - job.last;

        if (
          job.anchor &&
          quiet >= 350 &&
          ready()
        ) {
          return job.anchor;
        }

        if (
          job.network &&
          quiet >= CFG.settle &&
          ready()
        ) {
          return job.network;
        }

        if (
          !job.anchor &&
          !job.network &&
          performance.now() - job.started >= CFG.settle
        ) {
          for (const url of job.observed) {
            readURL(job, url, 'observed-original');
          }
        }

        await sleep(200);
      }

      throw new Error(
        '未能捕获原图数据：' +
        job.errors.slice(-3).join(' | ')
      );

    } finally {
      active = null;
    }
  }

  // ==================== 主任务 ====================

  const oldDispatchOwn =
    Object.getOwnPropertyDescriptor(
      HTMLAnchorElement.prototype,
      'dispatchEvent'
    );

  const oldScroll = new Map();

  try {
    URL.createObjectURL = wrappedCreate;

    HTMLAnchorElement.prototype.click =
      wrappedClick;

    HTMLAnchorElement.prototype.dispatchEvent =
      wrappedDispatch;

    window.fetch = wrappedFetch;

    document.addEventListener(
      'click',
      captureClick,
      true
    );

    try {
      observer = new PerformanceObserver(
        l => l.getEntries().forEach(observe)
      );

      observer.observe({
        type: 'resource',
        buffered: false
      });

    } catch {}

    const seen = new Set();
    let scroller;
    let startAtLatest = true;
    let stableSince;
    let lastHeight;
    for (let step = 0; step < 2000; step++) {
      check();
      if (!scroller?.isConnected || scroller === document.scrollingElement || scroller.scrollHeight <= scroller.clientHeight) {
        const next = findScroller();
        if (next !== scroller) {
          scroller = next;
          if (scroller && !oldScroll.has(scroller)) oldScroll.set(scroller, scroller.scrollTop);
          startAtLatest = true;
          stableSince = undefined;
          lastHeight = undefined;
        }
      }
      const reverse = scroller && getComputedStyle(scroller).flexDirection === 'column-reverse';
      if (startAtLatest && scroller && scroller.scrollHeight > scroller.clientHeight) {
        startAtLatest = false;
        const height = scroller.scrollHeight;
        scroller.scrollTo({ top: reverse ? 0 : height, behavior: 'instant' });
        await sleep(320);
        check();
        // First scroll can load a newer turn below the previous bottom.
        if (scroller.scrollHeight > height + 5) {
          startAtLatest = true;
          continue;
        }
      }
      const anchorTop = scroller?.scrollTop;
      const previousCount = seen.size;
      const groups = [...document.querySelectorAll('model-response')];
      const occurrences = new Map();
      const wrappers = new Set();
      for (const button of buttons()) {
        if (!button.isConnected) continue;
        const response = button.closest('model-response');
        const wrapper = button.closest('generated-image,single-image');
        const image = wrapper?.querySelector('img');
        if (wrapper && wrappers.has(wrapper)) continue;
        if (wrapper && wrapper.querySelectorAll('img').length === 1) wrappers.add(wrapper);
        const identity = response.getAttribute('data-message-id') || response.id;
        const src = (image?.currentSrc || image?.src || '').replace(/=[^/?]+(?=\?|$)/, '');
        const basis = JSON.stringify([identity || (src ? '' : groups.indexOf(response)), src]);
        const index = occurrences.get(basis) || 0;
        occurrences.set(basis, index + 1);
        const key = JSON.stringify([basis, index]);
        if (seen.has(key)) continue;
        for (let el = button.parentElement; el; el = el.parentElement) {
          if (el.scrollHeight > el.clientHeight + 5 && !oldScroll.has(el)) oldScroll.set(el, el.scrollTop);
        }
        await task.process(key, () => collect(button), CFG.gap);
        seen.add(key);
      }
      if (!scroller) break;
      if (seen.size !== previousCount && scroller.scrollTop !== anchorTop) {
        scroller.scrollTo({ top: anchorTop, behavior: 'instant' });
      }
      if (scroller.scrollHeight !== lastHeight || seen.size !== previousCount) stableSince = undefined;
      lastHeight = scroller.scrollHeight;
      const top = reverse ? -Math.max(0, scroller.scrollHeight - scroller.clientHeight) : 0;
      if (Math.abs(scroller.scrollTop - top) < 5) {
        stableSince ??= performance.now();
        if (performance.now() - stableSince >= (seen.size ? CFG.historyWait : CFG.emptyWait)) break;
      } else {
        stableSince = undefined;
      }
      const nextTop = Math.max(top, scroller.scrollTop - Math.max(100, scroller.clientHeight * 0.65));
      if (nextTop !== scroller.scrollTop) scroller.scrollTo({ top: nextTop, behavior: 'instant' });
      await sleep(550);
      if (step === 1999) throw new Error('达到扫描上限，历史消息可能尚未扫描完');
    }
    if (!seen.size) throw new Error('未检测到 Gemini 原图按钮');
  } catch (error) {
    task.error = error.message;
  } finally {
    // 恢复浏览器原生方法

    active = null;

    observer?.disconnect();

    document.removeEventListener(
      'click',
      captureClick,
      true
    );

    if (URL.createObjectURL === wrappedCreate) {
      URL.createObjectURL = native.create;
    }

    if (window.fetch === wrappedFetch) {
      window.fetch = native.fetch;
    }

    if (
      HTMLAnchorElement.prototype.click === wrappedClick
    ) {
      HTMLAnchorElement.prototype.click =
        native.click;
    }

    if (
      HTMLAnchorElement.prototype.dispatchEvent ===
      wrappedDispatch
    ) {
      if (oldDispatchOwn) {
        Object.defineProperty(
          HTMLAnchorElement.prototype,
          'dispatchEvent',
          oldDispatchOwn
        );
      } else {
        delete HTMLAnchorElement.prototype.dispatchEvent;
      }
    }

    if (
      route === location.origin + location.pathname
    ) {
      for (const [el, top] of oldScroll) {
        if (el.isConnected && el.scrollTop !== top) {
          el.scrollTo({ top, behavior: 'instant' });
        }
      }
    }

    task.finish();
  }

})();
