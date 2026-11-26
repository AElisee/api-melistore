import { analyserImage } from './analyser-image.js';

/** PNG minimal : signature + bloc IHDR avec les dimensions. */
const png = (largeur: number, hauteur: number) => {
  const d = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(d, 0);
  d.writeUInt32BE(13, 8);
  d.write('IHDR', 12, 'ascii');
  d.writeUInt32BE(largeur, 16);
  d.writeUInt32BE(hauteur, 20);
  return d;
};

/** JPEG minimal : SOI, un segment APP0, puis SOF0 avec les dimensions. */
const jpeg = (largeur: number, hauteur: number) => {
  const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
  const sof0 = [
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    hauteur >> 8,
    hauteur & 0xff,
    largeur >> 8,
    largeur & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ];
  return Buffer.from([0xff, 0xd8, ...app0, ...sof0]);
};

/** WebP « VP8X » minimal (format étendu, celui des images avec transparence). */
const webpVp8x = (largeur: number, hauteur: number) => {
  const d = Buffer.alloc(30);
  d.write('RIFF', 0, 'ascii');
  d.writeUInt32LE(22, 4);
  d.write('WEBP', 8, 'ascii');
  d.write('VP8X', 12, 'ascii');
  d.writeUIntLE(largeur - 1, 24, 3);
  d.writeUIntLE(hauteur - 1, 27, 3);
  return d;
};

describe('analyserImage', () => {
  it('lit le type et les dimensions d’un PNG', () => {
    expect(analyserImage(png(800, 600))).toEqual({
      typeMime: 'image/png',
      largeur: 800,
      hauteur: 600,
    });
  });

  it('lit le type et les dimensions d’un JPEG après ses segments d’en-tête', () => {
    expect(analyserImage(jpeg(2400, 1600))).toEqual({
      typeMime: 'image/jpeg',
      largeur: 2400,
      hauteur: 1600,
    });
  });

  it('lit le type et les dimensions d’un WebP étendu', () => {
    expect(analyserImage(webpVp8x(1200, 900))).toEqual({
      typeMime: 'image/webp',
      largeur: 1200,
      hauteur: 900,
    });
  });

  it('refuse un fichier qui n’est pas une image, quel que soit son nom', () => {
    expect(
      analyserImage(Buffer.from('<svg onload="alert(1)"></svg>')),
    ).toBeNull();
    expect(analyserImage(Buffer.from('GIF89a......'))).toBeNull();
  });

  it('refuse une image tronquée ou de dimensions nulles', () => {
    expect(analyserImage(png(800, 600).subarray(0, 16))).toBeNull();
    expect(analyserImage(png(0, 600))).toBeNull();
  });
});
