  const crcTable = Uint32Array.from(
    { length: 256 },
    (_, i) => {
      for (let j = 0; j < 8; j++) {
        i = (i >>> 1) ^
          ((i & 1) ? 0xedb88320 : 0);
      }

      return i >>> 0;
    }
  );

  async function crc32(blob) {
    let c = 0xffffffff;

    const reader = blob.stream().getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        for (let i = 0; i < value.length; i++) {
          c = (c >>> 8) ^
            crcTable[(c ^ value[i]) & 255];
        }
      }

    } finally {
      reader.releaseLock();
    }

    return (c ^ 0xffffffff) >>> 0;
  }

  // ==================== ZIP 无损打包 ====================

globalThis.makeZip = async function makeZip(files) {
    const encoder = new TextEncoder();

    const local = [];
    const central = [];

    let offset = 0;
    let centralSize = 0;

    const d = new Date();

    const dosTime =
      (d.getHours() << 11) |
      (d.getMinutes() << 5) |
      (d.getSeconds() >> 1);

    const dosDate =
      ((d.getFullYear() - 1980) << 9) |
      ((d.getMonth() + 1) << 5) |
      d.getDate();

    if (files.length >= 65535) {
      throw new Error('ZIP 文件数量超过限制');
    }

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      const name = encoder.encode(file.filename);
      const size = file.blob.size;
      const crc = await crc32(file.blob);

      if (
        offset + 30 + name.length + size >=
        0xffffffff
      ) {
        throw new Error('ZIP 超过 4 GiB，请分批导出');
      }

      // Local File Header

      const l = new Uint8Array(30 + name.length);
      const a = new DataView(l.buffer);

      a.setUint32(0, 0x04034b50, true);
      a.setUint16(4, 20, true);
      a.setUint16(6, 0x800, true);
      a.setUint16(8, 0, true);
      a.setUint16(10, dosTime, true);
      a.setUint16(12, dosDate, true);
      a.setUint32(14, crc, true);
      a.setUint32(18, size, true);
      a.setUint32(22, size, true);
      a.setUint16(26, name.length, true);

      l.set(name, 30);

      // Central Directory Header

      const c = new Uint8Array(46 + name.length);
      const b = new DataView(c.buffer);

      b.setUint32(0, 0x02014b50, true);
      b.setUint16(4, 20, true);
      b.setUint16(6, 20, true);
      b.setUint16(8, 0x800, true);
      b.setUint16(10, 0, true);
      b.setUint16(12, dosTime, true);
      b.setUint16(14, dosDate, true);
      b.setUint32(16, crc, true);
      b.setUint32(20, size, true);
      b.setUint32(24, size, true);
      b.setUint16(28, name.length, true);
      b.setUint32(42, offset, true);

      c.set(name, 46);

      local.push(l, file.blob);
      central.push(c);

      offset += l.length + size;
      centralSize += c.length;
    }

    if (
      offset + centralSize + 22 >=
      0xffffffff
    ) {
      throw new Error('ZIP 超过容量限制');
    }

    // End of Central Directory

    const end = new Uint8Array(22);
    const v = new DataView(end.buffer);

    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, files.length, true);
    v.setUint16(10, files.length, true);
    v.setUint32(12, centralSize, true);
    v.setUint32(16, offset, true);

    return new Blob(
      [...local, ...central, end],
      { type: 'application/zip' }
    );
  };
