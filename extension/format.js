globalThis.imageFormat = async function imageFormat(blob) {
    if (!(blob instanceof Blob) || blob.size < 16) {
      throw new Error('图片数据为空或无效');
    }

    const a = new Uint8Array(
      await blob.slice(0, 64).arrayBuffer()
    );

    const str = (p, n) =>
      String.fromCharCode(...a.slice(p, p + n));

    if (
      a[0] === 137 &&
      str(1, 3) === 'PNG' &&
      a[4] === 13 &&
      a[5] === 10 &&
      a[6] === 26 &&
      a[7] === 10
    ) return 'png';

    if (
      a[0] === 255 &&
      a[1] === 216 &&
      a[2] === 255
    ) return 'jpg';

    if (
      str(0, 4) === 'RIFF' &&
      str(8, 4) === 'WEBP'
    ) return 'webp';

    if (/^GIF8[79]a$/.test(str(0, 6))) {
      return 'gif';
    }

    if (
      str(4, 4) === 'ftyp' &&
      /avif|avis/.test(str(8, 48))
    ) return 'avif';

    if (str(0, 2) === 'BM') return 'bmp';

    if (
      str(0, 4) === 'II*\x00' ||
      str(0, 4) === 'MM\x00*'
    ) return 'tiff';

    throw new Error(
      '无法识别图片格式：' + (blob.type || 'unknown')
    );
  };
