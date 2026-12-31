/**
 * Synchronous natural-pixel dimension reader for supported IMAGE formats
 * (PNG / JPEG / WebP). Detection rects from the IMAGE path are expressed in
 * original image pixels (top-left origin), the same coordinate space as
 * naturalWidth/naturalHeight, so dimensions parsed from the uploaded bytes
 * are the ground truth for bounds validation/clamping.
 */
export interface ImagePixelDimensions {
  width: number;
  height: number;
}

function be16(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}

function be32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}

function le16(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}

function le24(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
}

function valid(w: number, h: number): ImagePixelDimensions | null {
  return w > 0 && h > 0 ? { width: w, height: h } : null;
}

function readPngDimensions(b: Uint8Array): ImagePixelDimensions | null {
  if (b.length < 24) return null;
  if (
    b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47
    || b[4] !== 0x0d || b[5] !== 0x0a || b[6] !== 0x1a || b[7] !== 0x0a
  ) {
    return null;
  }
  return valid(be32(b, 16), be32(b, 20));
}

function readJpegDimensions(b: Uint8Array): ImagePixelDimensions | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 3 < b.length) {
    if (b[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    let marker = b[offset + 1];
    while (marker === 0xff && offset + 2 < b.length) {
      offset += 1;
      marker = b[offset + 1];
    }
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 1 >= b.length) return null;
    const segmentLength = be16(b, offset);
    if (segmentLength < 2 || offset + segmentLength > b.length) return null;
    const isSof = (
      marker === 0xc0 || marker === 0xc1 || marker === 0xc2 || marker === 0xc3
      || marker === 0xc5 || marker === 0xc6 || marker === 0xc7
      || marker === 0xc9 || marker === 0xca || marker === 0xcb
      || marker === 0xcd || marker === 0xce || marker === 0xcf
    );
    if (isSof) {
      if (segmentLength < 7) return null;
      const height = be16(b, offset + 3);
      const width = be16(b, offset + 5);
      return valid(width, height);
    }
    offset += segmentLength;
  }
  return null;
}

function readWebpDimensions(b: Uint8Array): ImagePixelDimensions | null {
  if (b.length < 30) return null;
  if (
    b[0] !== 0x52 || b[1] !== 0x49 || b[2] !== 0x46 || b[3] !== 0x46
    || b[8] !== 0x57 || b[9] !== 0x45 || b[10] !== 0x42 || b[11] !== 0x50
  ) {
    return null;
  }
  const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
  if (chunk === 'VP8X') {
    return valid(le24(b, 24) + 1, le24(b, 27) + 1);
  }
  if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >>> 14) & 0x3fff) + 1;
    return valid(width, height);
  }
  if (chunk === 'VP8 ') {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return valid(le16(b, 26) & 0x3fff, le16(b, 28) & 0x3fff);
  }
  return null;
}

export function readImageDimensionsFromBytes(bytes: Uint8Array): ImagePixelDimensions | null {
  return readPngDimensions(bytes) ?? readJpegDimensions(bytes) ?? readWebpDimensions(bytes);
}
