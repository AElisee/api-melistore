export type ImageAnalysee = {
  typeMime: 'image/jpeg' | 'image/png' | 'image/webp';
  largeur: number;
  hauteur: number;
};

const commencePar = (donnees: Buffer, octets: number[], decalage = 0) =>
  octets.every((octet, i) => donnees[decalage + i] === octet);

const analyserPng = (d: Buffer): ImageAnalysee | null =>
  d.length >= 24 && d.toString('ascii', 12, 16) === 'IHDR'
    ? {
        typeMime: 'image/png',
        largeur: d.readUInt32BE(16),
        hauteur: d.readUInt32BE(20),
      }
    : null;

/** Parcourt les segments JPEG jusqu'à un marqueur SOF (début d'image), qui porte les dimensions. */
const analyserJpeg = (d: Buffer): ImageAnalysee | null => {
  let i = 2;
  while (i + 9 < d.length) {
    if (d[i] !== 0xff) return null;
    const marqueur = d[i + 1];
    const estSof =
      marqueur >= 0xc0 &&
      marqueur <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marqueur);
    if (estSof) {
      return {
        typeMime: 'image/jpeg',
        hauteur: d.readUInt16BE(i + 5),
        largeur: d.readUInt16BE(i + 7),
      };
    }
    i += 2 + d.readUInt16BE(i + 2);
  }
  return null;
};

const analyserWebp = (d: Buffer): ImageAnalysee | null => {
  if (d.length < 30) return null;
  const morceau = d.toString('ascii', 12, 16);
  if (morceau === 'VP8X') {
    return {
      typeMime: 'image/webp',
      largeur: 1 + d.readUIntLE(24, 3),
      hauteur: 1 + d.readUIntLE(27, 3),
    };
  }
  if (morceau === 'VP8L') {
    const bits = d.readUInt32LE(21);
    return {
      typeMime: 'image/webp',
      largeur: 1 + (bits & 0x3fff),
      hauteur: 1 + ((bits >> 14) & 0x3fff),
    };
  }
  if (morceau === 'VP8 ') {
    return {
      typeMime: 'image/webp',
      largeur: d.readUInt16LE(26) & 0x3fff,
      hauteur: d.readUInt16LE(28) & 0x3fff,
    };
  }
  return null;
};

/**
 * Reconnaît une image JPEG, PNG ou WebP d'après son contenu (pas d'après le nom ou le type
 * annoncés par le navigateur) et lit ses dimensions. Renvoie `null` pour tout autre fichier.
 */
export const analyserImage = (donnees: Buffer): ImageAnalysee | null => {
  let resultat: ImageAnalysee | null = null;
  if (commencePar(donnees, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    resultat = analyserPng(donnees);
  } else if (commencePar(donnees, [0xff, 0xd8, 0xff])) {
    resultat = analyserJpeg(donnees);
  } else if (
    donnees.toString('ascii', 0, 4) === 'RIFF' &&
    donnees.toString('ascii', 8, 12) === 'WEBP'
  ) {
    resultat = analyserWebp(donnees);
  }
  return resultat && resultat.largeur > 0 && resultat.hauteur > 0
    ? resultat
    : null;
};
