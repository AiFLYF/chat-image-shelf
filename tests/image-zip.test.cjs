const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const { crc32 } = require('node:zlib');

const context = vm.createContext({ Blob, TextEncoder });
for (const file of ['format.js', 'zip.js']) {
  vm.runInContext(readFileSync(join(__dirname, '../extension', file), 'utf8'), context);
}

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',
  'base64'
);

test('detects PNG from bytes and rejects HTML responses', async () => {
  assert.equal(await context.imageFormat(new Blob([PNG])), 'png');
  await assert.rejects(context.imageFormat(new Blob(['<html>not a picture</html>'])), /识别图片格式/);
});

test('writes unchanged original bytes and indexes the entry in the central directory', async () => {
  const name = 'chatgpt_0001.png';
  const zip = Buffer.from(await (await context.makeZip([{ filename: name, blob: new Blob([PNG]) }])).arrayBuffer());
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt16LE(8), 0); // ZIP stored method
  const filenameLength = zip.readUInt16LE(26);
  const dataStart = 30 + filenameLength + zip.readUInt16LE(28);
  assert.equal(zip.toString('utf8', 30, 30 + filenameLength), name);
  assert.deepEqual(zip.subarray(dataStart, dataStart + PNG.length), PNG);
  const endOffset = zip.length - 22;
  const indexOffset = zip.readUInt32LE(endOffset + 16);
  assert.equal(zip.readUInt32LE(indexOffset), 0x02014b50);
  assert.equal(zip.readUInt16LE(endOffset + 10), 1);
  assert.equal(zip.readUInt32LE(endOffset), 0x06054b50);
});

test('builds a valid multi-entry ZIP with correct CRCs and directory offsets', async () => {
  const files = Array.from({ length: 12 }, (_, i) => ({
    filename: `img_${String(i + 1).padStart(4, '0')}.png`,
    blob: new Blob([Uint8Array.of(i, i + 1, i + 2, 255)])
  }));
  const zip = Buffer.from(await (await context.makeZip(files)).arrayBuffer());
  let offset = 0;
  const entries = [];
  for (let i = 0; i < files.length; i++) {
    assert.equal(zip.readUInt32LE(offset), 0x04034b50);
    assert.equal(zip.readUInt16LE(offset + 8), 0); // stored, bytes preserved
    const crc = zip.readUInt32LE(offset + 14);
    const size = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const name = zip.toString('utf8', offset + 30, offset + 30 + nameLength);
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = zip.subarray(dataStart, dataStart + size);
    assert.equal(name, files[i].filename);
    assert.deepEqual(data, Buffer.from(await files[i].blob.arrayBuffer()));
    assert.equal(crc, crc32(data));
    entries.push({ offset, crc });
    offset = dataStart + size;
  }
  const centralStart = offset;
  for (let i = 0; i < files.length; i++) {
    assert.equal(zip.readUInt32LE(offset), 0x02014b50);
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    assert.equal(zip.readUInt32LE(offset + 16), entries[i].crc);
    assert.equal(zip.readUInt32LE(offset + 42), entries[i].offset);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  assert.equal(zip.readUInt32LE(offset), 0x06054b50);
  assert.equal(zip.readUInt16LE(offset + 10), files.length);
  assert.equal(zip.readUInt32LE(offset + 12), offset - centralStart);
  assert.equal(zip.readUInt32LE(offset + 16), centralStart);
  assert.equal(zip.length, offset + 22);
});
