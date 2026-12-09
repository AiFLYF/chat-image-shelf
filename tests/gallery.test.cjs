const assert = require('node:assert/strict');
const vm = require('node:vm');
const { test } = require('node:test');
const { join } = require('node:path');
const fs = require('node:fs');
let observer;
let reads = 0;
let closes = 0;
let focus;
const saved = [];
const raw = new Blob([Uint8Array.of(1, 2, 3)], { type: 'image/png' });
const thumb = new Blob([Uint8Array.of(4)], { type: 'image/webp' });
function node() {
  return {
    children: [], dataset: {}, classList: { add(){}, remove(){} },
    addEventListener(type, cb){ this[type] = cb; },
    setAttribute(key, value){ this[key] = value; },
    removeAttribute(key){ delete this[key]; },
    append(...items){ for (const item of items) this.insertBefore(item, null); },
    insertBefore(item, before){
      item.remove();
      this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, item);
      item.parent = this;
    },
    remove(){
      if (!this.parent) return;
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
      this.parent = undefined;
    },
    focus(){ focus = this; },
    scrollIntoView(){},
    showModal(){ this.open = true; }
  };
}
const ctx = vm.createContext({
  document: {createElement: node},
  ui(element, text, key = 'text') {
    if (key === 'text') element.textContent = text;
    else element.setAttribute(key, text);
  },
  URL, Blob,
  IntersectionObserver: class {
    constructor(callback){observer=callback;}
    observe(){}
    unobserve(){}
  },
  OffscreenCanvas: class {
    constructor(w,h){ assert.equal(w,280); assert.equal(h,187); }
    getContext(){ return {drawImage(){}}; }
    async convertToBlob(){ return thumb; }
  },
  createImageBitmap: async blob => {
    assert.equal(blob, raw);
    return {width:1536,height:1024,close(){closes++;}};
  }
});
vm.runInContext(fs.readFileSync(join(__dirname, '../extension/gallery.js'),'utf8')+'\nglobalThis.Gallery = ImageGallery;',ctx);
const elements = Object.fromEntries(['gallery','empty','pagination','previous','next','pageLabel','count','notice','preview','previewImage','previewTitle','previewInfo','previewDownload'].map(x=>[x,node()]));
const instance = new ctx.Gallery(elements,{
  read: async()=>{reads++;return raw;},
  download:async()=>{},
  size:()=> '3 KiB',
  saveDimensions:async(route,file)=>saved.push([route,file.key,file.width,file.height])
});
test('loads original dimensions, restores thumbnails and retains pagination focus', async () => {
  instance.pageSize = 1;
  const files=[{hash:'a', key:'one', size:3, ext:'png'}, {hash:'b',key:'two',size:3,ext:'png'}];
  instance.update('route',files);
  const first=instance.tiles.get('a');
  assert.equal(first.resolution.textContent,'尺寸待读取');
  observer([{isIntersecting:true,target:first.card}]);
  await instance.thumbnailQueue;
  assert.equal(first.resolution.textContent,'1536 × 1024');
  assert.equal(first.description.textContent,'PNG · 3 KiB');
  assert.deepEqual(saved,[['route','one',1536,1024]]);
  instance.move(1);
  assert.equal(focus,elements.previous);
  instance.move(-1);
  observer([{isIntersecting:true,target:instance.tiles.get('a').card}]);
  await instance.thumbnailQueue;
  assert.equal(reads,1);
  assert.equal(closes,1);
  await instance.showPreview(files[1],2);
  elements.previewImage.naturalWidth=2048;
  elements.previewImage.naturalHeight=3072;
  elements.previewImage.onload();
  assert.equal(elements.previewInfo.textContent,'2048 × 3072 · PNG · 3 KiB');
  assert.deepEqual(saved[1],['route','two',2048,3072]);
  instance.releasePreview();
  instance.update('other',[]);
  assert.equal(instance.thumbnails.size,0);
});

test('marks TIFF originals download-only without decoding or saving dimensions', async () => {
  const readsBefore = reads;
  const savedBefore = saved.length;
  const tiff = { hash:'t', key:'tiff', size:3, ext:'tiff' };
  instance.update('route',[tiff]);
  const tile = instance.tiles.get('t');
  assert.equal(tile.resolution.textContent,'TIFF 暂不支持预览');
  observer([{isIntersecting:true,target:tile.card}]);
  await instance.thumbnailQueue;
  assert.equal(reads,readsBefore);
  assert.equal(tile.preview.placeholder,'TIFF 暂不支持预览');
  await instance.showPreview(tiff,1);
  assert.equal(elements.previewImage.hidden,true);
  assert.equal(elements.notice.textContent,'浏览器无法预览 TIFF，可直接下载原图。');
  assert.equal(elements.preview.open,true);
  assert.equal(saved.length,savedBefore);
  instance.releasePreview();
});
