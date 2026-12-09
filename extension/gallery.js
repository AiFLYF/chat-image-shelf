/* exported ImageGallery */
class ImageGallery {
  constructor(elements, { read, download, size, saveDimensions }) {
    this.elements = elements;
    this.read = read;
    this.download = download;
    this.size = size;
    this.saveDimensions = saveDimensions;
    this.thumbnails = new Map();
    this.page = 0;
    this.pageSize = 18;
    this.files = [];
    this.tiles = new Map();
    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        this.observer.unobserve(entry.target);
        const tile = this.tiles.get(entry.target.dataset.hash);
        if (tile) this.loadThumbnail(tile);
      }
    }, { rootMargin: '100px' });
    this.thumbnailQueue = Promise.resolve();
    elements.previous.onclick = () => this.move(-1);
    elements.next.onclick = () => this.move(1);
    elements.preview.addEventListener('close', () => this.releasePreview());
  }

  move(offset) {
    this.page += offset;
    this.update(this.route, this.files);
    this.elements.gallery.scrollIntoView({ block: 'nearest' });
    const preferred = offset > 0 ? this.elements.next : this.elements.previous;
    const alternative = offset > 0 ? this.elements.previous : this.elements.next;
    (preferred.disabled ? alternative : preferred).focus({ preventScroll: true });
  }

  update(route, files) {
    if (this.route !== route) {
      this.route = route;
      this.page = 0;
      for (const tile of this.tiles.values()) this.remove(tile);
      this.tiles.clear();
      this.thumbnails.clear();
      if (this.elements.preview.open) this.elements.preview.close();
      ui(this.elements.notice, '');
    }
    this.files = files;
    if (!files.length) this.thumbnails.clear();
    const pages = Math.max(1, Math.ceil(files.length / this.pageSize));
    this.page = Math.max(0, Math.min(this.page, pages - 1));
    const start = this.page * this.pageSize;
    const visible = files.slice(start, start + this.pageSize);
    const hashes = new Set(visible.map(file => file.hash));
    for (const [hash, tile] of this.tiles) {
      if (!hashes.has(hash)) {
        this.remove(tile);
        this.tiles.delete(hash);
      }
    }
    for (const [index, file] of visible.entries()) {
      const number = start + index + 1;
      if (!this.tiles.has(file.hash)) this.add(file, number);
      const tile = this.tiles.get(file.hash);
      if (tile.file !== file) {
        tile.file = file;
        this.updateMetadata(tile);
      }
      if (this.elements.gallery.children[index] !== tile.card) {
        this.elements.gallery.insertBefore(tile.card, this.elements.gallery.children[index] || null);
      }
    }
    const { empty, pagination, previous, next, pageLabel, count } = this.elements;
    empty.hidden = Boolean(files.length);
    pagination.hidden = pages < 2;
    previous.disabled = this.page === 0;
    next.disabled = this.page + 1 >= pages;
    pageLabel.textContent = `${this.page + 1} / ${pages}`;
    ui(count, files.length ? `${files.length} 张原图` : '等待收集');
  }

  add(file, index) {
    const card = document.createElement('article');
    card.className = 'tile';
    card.dataset.hash = file.hash;
    const preview = document.createElement('button');
    preview.type = 'button';
    preview.className = 'tile-preview';
    ui(preview, `预览第 ${index} 张原图`, 'aria');
    ui(preview, '预览不可用', 'placeholder');
    const image = document.createElement('img');
    image.alt = '';
    image.decoding = 'async';
    preview.append(image);
    preview.onclick = () => this.showPreview(file, index);
    const footer = document.createElement('div');
    footer.className = 'tile-footer';
    const resolution = document.createElement('p');
    resolution.className = 'tile-resolution';
    const description = document.createElement('p');
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'secondary';
    ui(save, '下载原图');
    ui(save, `下载第 ${index} 张原图`, 'aria');
    save.onclick = () => this.save(file, save);
    footer.append(resolution, description, save);
    card.append(preview, footer);
    const tile = { card, preview, image, file, resolution, description, route: this.route };
    this.tiles.set(file.hash, tile);
    this.updateMetadata(tile);
    this.observer.observe(card);
  }

  dimensions(file) {
    return file.width && file.height ? `${file.width} × ${file.height}` : '';
  }

  updateMetadata(tile) {
    ui(tile.resolution, tile.file.ext === 'tiff'
      ? 'TIFF 暂不支持预览'
      : (this.dimensions(tile.file) || '尺寸待读取'));
    tile.description.textContent = `${tile.file.ext.toUpperCase()} · ${this.size(tile.file.size)}`;
  }

  showThumbnail(tile, blob) {
    tile.url = URL.createObjectURL(blob);
    tile.image.src = tile.url;
    tile.card.classList.remove('no-thumbnail');
  }

  noteDimensions(route, file, width, height) {
    if (this.route !== route || !width || !height || this.dimensions(file)) return;
    Object.assign(file, { width, height });
    const tile = this.tiles.get(file.hash);
    if (tile) {
      Object.assign(tile.file, { width, height });
      this.updateMetadata(tile);
    }
    this.saveDimensions(route, file).catch(() => {});
  }

  remove(tile) {
    this.observer.unobserve(tile.card);
    tile.card.remove();
    if (tile.url) URL.revokeObjectURL(tile.url);
  }

  loadThumbnail(tile) {
    if (tile.file.ext === 'tiff') {
      tile.card.classList.add('no-thumbnail');
      ui(tile.preview, 'TIFF 暂不支持预览', 'placeholder');
      return;
    }
    this.thumbnailQueue = this.thumbnailQueue.then(async () => {
      if (this.tiles.get(tile.file.hash) !== tile) return;
      const cached = this.thumbnails.get(tile.file.hash);
      if (cached) {
        this.thumbnails.delete(tile.file.hash);
        this.thumbnails.set(tile.file.hash, cached);
        this.noteDimensions(tile.route, tile.file, cached.width, cached.height);
        this.showThumbnail(tile, cached.blob);
        return;
      }
      const blob = await this.read(tile.route, tile.file);
      if (this.tiles.get(tile.file.hash) !== tile) return;
      const bitmap = await createImageBitmap(blob);
      try {
        if (this.tiles.get(tile.file.hash) !== tile) return;
        this.noteDimensions(tile.route, tile.file, bitmap.width, bitmap.height);
        const scale = Math.min(1, 280 / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)),
          Math.max(1, Math.round(bitmap.height * scale)));
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const thumbnail = await canvas.convertToBlob({ type: 'image/webp', quality: 0.72 });
        if (this.tiles.get(tile.file.hash) !== tile) return;
        this.thumbnails.set(tile.file.hash, { blob: thumbnail, width: bitmap.width, height: bitmap.height });
        if (this.thumbnails.size > this.pageSize * 2) {
          this.thumbnails.delete(this.thumbnails.keys().next().value);
        }
        this.showThumbnail(tile, thumbnail);
      } finally {
        bitmap.close();
      }
    }).catch(() => {
      if (this.tiles.get(tile.file.hash) !== tile) return;
      tile.card.classList.add('no-thumbnail');
      if (!this.dimensions(tile.file)) ui(tile.resolution, '尺寸不可读取');
    });
  }

  async showPreview(file, index) {
    const { preview, previewImage, previewTitle, previewInfo, previewDownload, notice } = this.elements;
    this.releasePreview();
    const route = this.route;
    if (file.ext === 'tiff') {
      previewImage.hidden = true;
      ui(previewTitle, `第 ${index} 张原图`);
      previewInfo.textContent = [file.ext.toUpperCase(), this.size(file.size)].join(' · ');
      previewDownload.disabled = false;
      previewDownload.onclick = () => this.save(file, previewDownload);
      ui(notice, '浏览器无法预览 TIFF，可直接下载原图。');
      if (!preview.open) preview.showModal();
      return;
    }
    const request = Symbol();
    this.previewRequest = request;
    try {
      ui(notice, '');
      previewImage.hidden = false;
      const blob = await this.read(route, file);
      if (request !== this.previewRequest || route !== this.route) return;
      this.previewUrl = URL.createObjectURL(blob);
      const describe = () => [
        this.dimensions(file), file.ext.toUpperCase(), this.size(file.size)
      ].filter(Boolean).join(' · ');
      previewImage.onload = () => {
        if (request !== this.previewRequest) return;
        this.noteDimensions(route, file, previewImage.naturalWidth, previewImage.naturalHeight);
        previewInfo.textContent = describe();
      };
      previewImage.src = this.previewUrl;
      ui(previewTitle, `第 ${index} 张原图`);
      previewInfo.textContent = describe();
      previewDownload.disabled = false;
      previewDownload.onclick = () => this.save(file, previewDownload);
      if (!preview.open) preview.showModal();
    } catch (error) {
      if (request === this.previewRequest) ui(notice, error.message);
    }
  }

  releasePreview() {
    this.previewRequest = undefined;
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = undefined;
    this.elements.previewImage.onload = null;
    this.elements.previewImage.removeAttribute('src');
  }

  async save(file, button) {
    const route = this.route;
    button.disabled = true;
    try {
      await this.download(route, file);
      if (this.route === route) ui(this.elements.notice, '已提交原图下载，可在浏览器下载列表查看。');
    } catch (error) {
      if (this.route === route) ui(this.elements.notice, error.message);
    } finally {
      button.disabled = false;
    }
  }
}
