import { IpcMain, App, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import zlib from 'zlib';
import Jimp from 'jimp';
// @ts-ignore
import Store from 'electron-store';
import { encryptBuffer, decryptBuffer } from './encryption';

const store = new Store({ name: 'veilo-projects' });
const experimentStore = new Store({ name: 'veilo-experiments' });

// ─── PRNG (seeded) ─────────────────────────────────────────────────────────
class SeededRandom {
  private seed: number;
  constructor(seed: number) { this.seed = seed; }
  next(): number {
    this.seed = (this.seed * 1664525 + 1013904223) & 0xffffffff;
    return (this.seed >>> 0) / 0xffffffff;
  }
  nextInt(max: number): number {
    return Math.floor(this.next() * max);
  }
}

// ─── LSB ENCODE ────────────────────────────────────────────────────────────
function lsbEncode(
  image: Jimp,
  payload: Buffer,
  mode: 'sequential' | 'random' = 'sequential',
  seed?: number
): Jimp {
  const { width, height } = image.bitmap;
  const totalPixels = width * height;
  const totalBits = payload.length * 8;

  // First 32 bits = payload length
  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length, 0);
  const fullPayload = Buffer.concat([header, payload]);
  const totalPayloadBits = fullPayload.length * 8;

  if (totalPayloadBits > totalPixels * 3) {
    throw new Error(`Payload too large: need ${totalPayloadBits} bits, have ${totalPixels * 3}`);
  }

  // Build pixel order
  let pixelOrder: number[];
  if (mode === 'random' && seed !== undefined) {
    const rng = new SeededRandom(seed);
    pixelOrder = Array.from({ length: totalPixels }, (_, i) => i);
    // Fisher-Yates shuffle
    for (let i = pixelOrder.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      [pixelOrder[i], pixelOrder[j]] = [pixelOrder[j], pixelOrder[i]];
    }
  } else {
    pixelOrder = Array.from({ length: totalPixels }, (_, i) => i);
  }

  let bitIdx = 0;
  for (let pi = 0; pi < pixelOrder.length && bitIdx < totalPayloadBits; pi++) {
    const pixelIdx = pixelOrder[pi];
    const x = pixelIdx % width;
    const y = Math.floor(pixelIdx / width);
    const color = image.getPixelColor(x, y);
    let r = (color >>> 24) & 0xff;
    let g = (color >>> 16) & 0xff;
    let b = (color >>> 8) & 0xff;
    const a = color & 0xff;

    const channels = [r, g, b];
    const modified: number[] = [...channels];

    for (let c = 0; c < 3 && bitIdx < totalPayloadBits; c++) {
      const byteIdx = Math.floor(bitIdx / 8);
      const bitPos = 7 - (bitIdx % 8);
      const bit = (fullPayload[byteIdx] >> bitPos) & 1;
      modified[c] = (channels[c] & 0xfe) | bit;
      bitIdx++;
    }

    const newColor = Jimp.rgbaToInt(modified[0], modified[1], modified[2], a);
    image.setPixelColor(newColor, x, y);
  }

  return image;
}

// ─── LSB DECODE ────────────────────────────────────────────────────────────
function lsbDecode(
  image: Jimp,
  mode: 'sequential' | 'random' = 'sequential',
  seed?: number
): Buffer {
  const { width, height } = image.bitmap;
  const totalPixels = width * height;

  let pixelOrder: number[];
  if (mode === 'random' && seed !== undefined) {
    const rng = new SeededRandom(seed);
    pixelOrder = Array.from({ length: totalPixels }, (_, i) => i);
    for (let i = pixelOrder.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      [pixelOrder[i], pixelOrder[j]] = [pixelOrder[j], pixelOrder[i]];
    }
  } else {
    pixelOrder = Array.from({ length: totalPixels }, (_, i) => i);
  }

  // Read first 32 bits to get payload length
  const headerBytes = Buffer.alloc(4);
  let bitIdx = 0;

  for (let pi = 0; pi < pixelOrder.length && bitIdx < 32; pi++) {
    const pixelIdx = pixelOrder[pi];
    const x = pixelIdx % width;
    const y = Math.floor(pixelIdx / width);
    const color = image.getPixelColor(x, y);
    const r = (color >>> 24) & 0xff;
    const g = (color >>> 16) & 0xff;
    const b = (color >>> 8) & 0xff;

    for (const ch of [r, g, b]) {
      if (bitIdx >= 32) break;
      const byteIdx = Math.floor(bitIdx / 8);
      const bitPos = 7 - (bitIdx % 8);
      headerBytes[byteIdx] |= (ch & 1) << bitPos;
      bitIdx++;
    }
  }

  const payloadLen = headerBytes.readUInt32BE(0);
  if (payloadLen === 0 || payloadLen > totalPixels * 3 / 8) {
    throw new Error('No valid payload found or corrupted data');
  }

  const totalBitsToRead = (4 + payloadLen) * 8;
  const result = Buffer.alloc(4 + payloadLen);
  bitIdx = 0;

  let pixelI = 0;
  while (bitIdx < totalBitsToRead && pixelI < pixelOrder.length) {
    const pixelIdx = pixelOrder[pixelI];
    const x = pixelIdx % width;
    const y = Math.floor(pixelIdx / width);
    const color = image.getPixelColor(x, y);
    const r = (color >>> 24) & 0xff;
    const g = (color >>> 16) & 0xff;
    const b = (color >>> 8) & 0xff;

    for (const ch of [r, g, b]) {
      if (bitIdx >= totalBitsToRead) break;
      const byteIdx = Math.floor(bitIdx / 8);
      const bitPos = 7 - (bitIdx % 8);
      result[byteIdx] |= (ch & 1) << bitPos;
      bitIdx++;
    }
    pixelI++;
  }

  return result.subarray(4); // skip header
}

// ─── EDGE DETECTION ────────────────────────────────────────────────────────
function detectEdges(image: Jimp): Set<number> {
  const { width, height } = image.bitmap;
  const edges = new Set<number>();
  const threshold = 30;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = image.getPixelColor(x, y);
      const r = (c >>> 24) & 0xff;

      const neighbors = [
        image.getPixelColor(x - 1, y),
        image.getPixelColor(x + 1, y),
        image.getPixelColor(x, y - 1),
        image.getPixelColor(x, y + 1),
      ];

      let isEdge = false;
      for (const nc of neighbors) {
        const nr = (nc >>> 24) & 0xff;
        if (Math.abs(r - nr) > threshold) { isEdge = true; break; }
      }
      if (isEdge) edges.add(y * width + x);
    }
  }
  return edges;
}

function edgeLsbEncode(image: Jimp, payload: Buffer): Jimp {
  const { width, height } = image.bitmap;
  const edges = detectEdges(image);
  const edgePixels = Array.from(edges);
  const nonEdgePixels = Array.from(
    { length: width * height },
    (_, i) => i
  ).filter((i) => !edges.has(i));

  // Embed in edges first, then overflow to non-edge
  const pixelOrder = [...edgePixels, ...nonEdgePixels];
  return lsbEncodeWithOrder(image, payload, pixelOrder);
}

function lsbEncodeWithOrder(image: Jimp, payload: Buffer, pixelOrder: number[]): Jimp {
  const { width } = image.bitmap;
  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length, 0);
  const fullPayload = Buffer.concat([header, payload]);
  const totalPayloadBits = fullPayload.length * 8;

  let bitIdx = 0;
  for (let pi = 0; pi < pixelOrder.length && bitIdx < totalPayloadBits; pi++) {
    const pixelIdx = pixelOrder[pi];
    const x = pixelIdx % width;
    const y = Math.floor(pixelIdx / width);
    const color = image.getPixelColor(x, y);
    let r = (color >>> 24) & 0xff;
    let g = (color >>> 16) & 0xff;
    let b = (color >>> 8) & 0xff;
    const a = color & 0xff;

    const channels = [r, g, b];
    const modified: number[] = [...channels];

    for (let c = 0; c < 3 && bitIdx < totalPayloadBits; c++) {
      const byteIdx = Math.floor(bitIdx / 8);
      const bitPos = 7 - (bitIdx % 8);
      const bit = (fullPayload[byteIdx] >> bitPos) & 1;
      modified[c] = (channels[c] & 0xfe) | bit;
      bitIdx++;
    }

    image.setPixelColor(Jimp.rgbaToInt(modified[0], modified[1], modified[2], a), x, y);
  }
  return image;
}

// ─── DCT EMBEDDING (8×8 block, quantized mid-frequency coefficient) ───────
const DCT_BLOCK = 8;
const DCT_COEF: [number, number] = [4, 3];
const DCT_QUANT = 8;

function dct1D(vec: number[]): number[] {
  const N = vec.length;
  const out = new Array(N).fill(0);
  for (let u = 0; u < N; u++) {
    let sum = 0;
    for (let x = 0; x < N; x++) sum += vec[x] * Math.cos((Math.PI / N) * (x + 0.5) * u);
    out[u] = (u === 0 ? Math.sqrt(1 / N) : Math.sqrt(2 / N)) * sum;
  }
  return out;
}

function idct1D(vec: number[]): number[] {
  const N = vec.length;
  const out = new Array(N).fill(0);
  for (let x = 0; x < N; x++) {
    let sum = 0;
    for (let u = 0; u < N; u++) {
      const cu = u === 0 ? Math.sqrt(1 / N) : Math.sqrt(2 / N);
      sum += cu * vec[u] * Math.cos((Math.PI / N) * (x + 0.5) * u);
    }
    out[x] = sum;
  }
  return out;
}

function dct2D(block: number[][]): number[][] {
  const N = block.length;
  const rows = block.map((row) => dct1D(row));
  const out: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let j = 0; j < N; j++) {
    const col = dct1D(rows.map((row) => row[j]));
    for (let i = 0; i < N; i++) out[i][j] = col[i];
  }
  return out;
}

function idct2D(block: number[][]): number[][] {
  const N = block.length;
  const cols: number[][] = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let j = 0; j < N; j++) {
    const col = idct1D(block.map((row) => row[j]));
    for (let i = 0; i < N; i++) cols[i][j] = col[i];
  }
  return cols.map((row) => idct1D(row));
}

function readDctBlock(image: Jimp, bx: number, by: number): number[][] {
  const block: number[][] = [];
  for (let y = 0; y < DCT_BLOCK; y++) {
    const row: number[] = [];
    for (let x = 0; x < DCT_BLOCK; x++) {
      row.push(image.getPixelColor(bx * DCT_BLOCK + x, by * DCT_BLOCK + y) & 0xff); // blue channel
    }
    block.push(row);
  }
  return block;
}

function writeDctBlock(image: Jimp, bx: number, by: number, spatial: number[][]) {
  for (let y = 0; y < DCT_BLOCK; y++) {
    for (let x = 0; x < DCT_BLOCK; x++) {
      const color = image.getPixelColor(bx * DCT_BLOCK + x, by * DCT_BLOCK + y);
      const r = (color >>> 24) & 0xff, g = (color >>> 16) & 0xff, a = color & 0xff;
      const newB = Math.min(255, Math.max(0, Math.round(spatial[y][x])));
      image.setPixelColor(Jimp.rgbaToInt(r, g, newB, a), bx * DCT_BLOCK + x, by * DCT_BLOCK + y);
    }
  }
}

function dctEncode(image: Jimp, payload: Buffer): Jimp {
  const { width, height } = image.bitmap;
  const blocksX = Math.floor(width / DCT_BLOCK);
  const blocksY = Math.floor(height / DCT_BLOCK);
  const totalBlocks = blocksX * blocksY;

  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length, 0);
  const full = Buffer.concat([header, payload]);
  const totalBits = full.length * 8;
  if (totalBits > totalBlocks) {
    throw new Error(`Payload too large for DCT: need ${totalBits} bits, have ${totalBlocks} blocks (8×8, 1 bit/block)`);
  }

  const [cy, cx] = DCT_COEF;
  let bitIdx = 0;
  for (let by = 0; by < blocksY && bitIdx < totalBits; by++) {
    for (let bx = 0; bx < blocksX && bitIdx < totalBits; bx++) {
      const block = readDctBlock(image, bx, by);
      const coeffs = dct2D(block);

      const byteIdx = Math.floor(bitIdx / 8);
      const bitPos = 7 - (bitIdx % 8);
      const bit = (full[byteIdx] >> bitPos) & 1;

      let q = Math.round(coeffs[cy][cx] / DCT_QUANT);
      if (((q % 2) + 2) % 2 !== bit) q += 1;
      coeffs[cy][cx] = q * DCT_QUANT;

      writeDctBlock(image, bx, by, idct2D(coeffs));
      bitIdx++;
    }
  }
  return image;
}

function dctDecode(image: Jimp): Buffer {
  const { width, height } = image.bitmap;
  const blocksX = Math.floor(width / DCT_BLOCK);
  const blocksY = Math.floor(height / DCT_BLOCK);
  const totalBlocks = blocksX * blocksY;
  const [cy, cx] = DCT_COEF;

  const readBit = (blockIdx: number): number => {
    const by = Math.floor(blockIdx / blocksX);
    const bx = blockIdx % blocksX;
    const coeffs = dct2D(readDctBlock(image, bx, by));
    const q = Math.round(coeffs[cy][cx] / DCT_QUANT);
    return ((q % 2) + 2) % 2;
  };

  const headerBytes = Buffer.alloc(4);
  for (let i = 0; i < 32 && i < totalBlocks; i++) {
    const byteIdx = Math.floor(i / 8);
    const bitPos = 7 - (i % 8);
    headerBytes[byteIdx] |= readBit(i) << bitPos;
  }
  const payloadLen = headerBytes.readUInt32BE(0);
  if (payloadLen === 0 || payloadLen > (totalBlocks - 32) / 8) {
    throw new Error('No valid DCT payload found or corrupted data');
  }

  const totalBitsToRead = (4 + payloadLen) * 8;
  const result = Buffer.alloc(4 + payloadLen);
  for (let i = 0; i < totalBitsToRead && i < totalBlocks; i++) {
    const byteIdx = Math.floor(i / 8);
    const bitPos = 7 - (i % 8);
    result[byteIdx] |= readBit(i) << bitPos;
  }
  return result.subarray(4);
}

// ─── DWT EMBEDDING (integer Haar lifting on detail coefficients) ─────────
function haarForward1D(arr: number[]): { s: number[]; d: number[] } {
  const n = Math.floor(arr.length / 2);
  const s = new Array(n), d = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = arr[2 * i], b = arr[2 * i + 1];
    const diff = a - b;
    d[i] = diff;
    s[i] = b + Math.floor(diff / 2);
  }
  return { s, d };
}

function haarInverse1D(s: number[], d: number[]): number[] {
  const n = s.length;
  const arr = new Array(n * 2);
  for (let i = 0; i < n; i++) {
    const b = s[i] - Math.floor(d[i] / 2);
    const a = d[i] + b;
    arr[2 * i] = a;
    arr[2 * i + 1] = b;
  }
  return arr;
}

function dwtEncode(image: Jimp, payload: Buffer): Jimp {
  const { width, height } = image.bitmap;
  const n = width * height;
  const usable = n - (n % 2);

  const header = Buffer.alloc(4);
  header.writeUInt32BE(payload.length, 0);
  const full = Buffer.concat([header, payload]);
  const totalBits = full.length * 8;
  const maxBits = Math.floor(usable / 2);
  if (totalBits > maxBits) {
    throw new Error(`Payload too large for DWT: need ${totalBits} bits, have ${maxBits} wavelet coefficients`);
  }

  const channel: number[] = new Array(usable);
  for (let i = 0; i < usable; i++) {
    const x = i % width, y = Math.floor(i / width);
    channel[i] = image.getPixelColor(x, y) & 0xff; // blue channel
  }
  const { s, d } = haarForward1D(channel);

  let bitIdx = 0;
  for (let i = 0; i < d.length && bitIdx < totalBits; i++) {
    const byteIdx = Math.floor(bitIdx / 8);
    const bitPos = 7 - (bitIdx % 8);
    const bit = (full[byteIdx] >> bitPos) & 1;
    const parity = ((d[i] % 2) + 2) % 2;
    if (parity !== bit) d[i] += 1;
    bitIdx++;
  }

  const newChannel = haarInverse1D(s, d);
  for (let i = 0; i < usable; i++) {
    const x = i % width, y = Math.floor(i / width);
    const color = image.getPixelColor(x, y);
    const r = (color >>> 24) & 0xff, g = (color >>> 16) & 0xff, a = color & 0xff;
    const newB = Math.min(255, Math.max(0, newChannel[i]));
    image.setPixelColor(Jimp.rgbaToInt(r, g, newB, a), x, y);
  }
  return image;
}

function dwtDecode(image: Jimp): Buffer {
  const { width, height } = image.bitmap;
  const n = width * height;
  const usable = n - (n % 2);

  const channel: number[] = new Array(usable);
  for (let i = 0; i < usable; i++) {
    const x = i % width, y = Math.floor(i / width);
    channel[i] = image.getPixelColor(x, y) & 0xff;
  }
  const { d } = haarForward1D(channel);

  const headerBytes = Buffer.alloc(4);
  for (let i = 0; i < 32 && i < d.length; i++) {
    const bit = ((d[i] % 2) + 2) % 2;
    const byteIdx = Math.floor(i / 8);
    const bitPos = 7 - (i % 8);
    headerBytes[byteIdx] |= bit << bitPos;
  }
  const payloadLen = headerBytes.readUInt32BE(0);
  if (payloadLen === 0 || payloadLen > (d.length - 32) / 8) {
    throw new Error('No valid DWT payload found or corrupted data');
  }

  const totalBitsToRead = (4 + payloadLen) * 8;
  const result = Buffer.alloc(4 + payloadLen);
  for (let i = 0; i < totalBitsToRead && i < d.length; i++) {
    const bit = ((d[i] % 2) + 2) % 2;
    const byteIdx = Math.floor(i / 8);
    const bitPos = 7 - (i % 8);
    result[byteIdx] |= bit << bitPos;
  }
  return result.subarray(4);
}

// ─── PSNR / SSIM ───────────────────────────────────────────────────────────
function computePSNR(original: Jimp, encoded: Jimp): number {
  const { width, height } = original.bitmap;
  let mse = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c1 = original.getPixelColor(x, y);
      const c2 = encoded.getPixelColor(x, y);
      const r1 = (c1 >>> 24) & 0xff, g1 = (c1 >>> 16) & 0xff, b1 = (c1 >>> 8) & 0xff;
      const r2 = (c2 >>> 24) & 0xff, g2 = (c2 >>> 16) & 0xff, b2 = (c2 >>> 8) & 0xff;
      mse += (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
      count += 3;
    }
  }

  mse /= count;
  if (mse === 0) return Infinity;
  return 10 * Math.log10((255 * 255) / mse);
}

function computeSSIM(original: Jimp, encoded: Jimp): number {
  // Simplified SSIM using global statistics
  const { width, height } = original.bitmap;
  const n = width * height;

  let sumX = 0, sumY = 0, sumX2 = 0, sumY2 = 0, sumXY = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const c1 = original.getPixelColor(x, y);
      const c2 = encoded.getPixelColor(x, y);
      // Use luminance
      const r1 = (c1 >>> 24) & 0xff, g1 = (c1 >>> 16) & 0xff, b1 = (c1 >>> 8) & 0xff;
      const r2 = (c2 >>> 24) & 0xff, g2 = (c2 >>> 16) & 0xff, b2 = (c2 >>> 8) & 0xff;
      const lum1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
      const lum2 = 0.299 * r2 + 0.587 * g2 + 0.114 * b2;
      sumX += lum1; sumY += lum2;
      sumX2 += lum1 * lum1; sumY2 += lum2 * lum2;
      sumXY += lum1 * lum2;
    }
  }

  const muX = sumX / n, muY = sumY / n;
  const sigX2 = sumX2 / n - muX * muX;
  const sigY2 = sumY2 / n - muY * muY;
  const sigXY = sumXY / n - muX * muY;

  const C1 = (0.01 * 255) ** 2;
  const C2 = (0.03 * 255) ** 2;

  return ((2 * muX * muY + C1) * (2 * sigXY + C2)) /
    ((muX ** 2 + muY ** 2 + C1) * (sigX2 + sigY2 + C2));
}

// ─── PAYLOAD BUILDER ───────────────────────────────────────────────────────
function buildPayload(project: Record<string, unknown>, dataDir: string): { compressed: Buffer; originalSize: number } {
  // Serialize all files + metadata into a single bundle
  const files = project['files'] as Array<{ id: string; name: string; path: string; size: number; hash: string; type: string }>;
  const bundle: { meta: unknown; files: Array<{ name: string; data: string; hash: string }> } = {
    meta: {
      projectId: project['id'],
      projectName: project['name'],
      createdAt: project['createdAt'],
      exportedAt: new Date().toISOString(),
      fileCount: files.length,
    },
    files: [],
  };

  for (const file of files) {
    if (fs.existsSync(file.path)) {
      const data = fs.readFileSync(file.path);
      bundle.files.push({
        name: file.name,
        data: data.toString('base64'),
        hash: file.hash || '',
      });
    }
  }

  const json = JSON.stringify(bundle);
  const originalSize = Buffer.byteLength(json, 'utf8');
  const compressed = zlib.gzipSync(Buffer.from(json, 'utf8'));
  return { compressed, originalSize };
}

function extractPayload(payload: Buffer): {
  meta: unknown;
  files: Array<{ name: string; data: string; hash: string }>;
} {
  const decompressed = zlib.gunzipSync(payload);
  return JSON.parse(decompressed.toString('utf8'));
}

// ─── MULTI-PART (SPLIT ACROSS IMAGES) HEADER ───────────────────────────────
// [magic(4)][groupId(8)][partIndex(1)][totalParts(1)][totalLength(4)] = 18 bytes
const MULTIPART_MAGIC = Buffer.from('VLOM');
const MULTIPART_HEADER_SIZE = 18;

function buildPartHeader(groupId: Buffer, partIndex: number, totalParts: number, totalLength: number): Buffer {
  const header = Buffer.alloc(MULTIPART_HEADER_SIZE);
  MULTIPART_MAGIC.copy(header, 0);
  groupId.copy(header, 4);
  header.writeUInt8(partIndex, 12);
  header.writeUInt8(totalParts, 13);
  header.writeUInt32BE(totalLength, 14);
  return header;
}

function parsePartHeader(buf: Buffer): { groupId: Buffer; partIndex: number; totalParts: number; totalLength: number; data: Buffer } | null {
  if (buf.length < MULTIPART_HEADER_SIZE) return null;
  if (!buf.subarray(0, 4).equals(MULTIPART_MAGIC)) return null;
  return {
    groupId: buf.subarray(4, 12),
    partIndex: buf.readUInt8(12),
    totalParts: buf.readUInt8(13),
    totalLength: buf.readUInt32BE(14),
    data: buf.subarray(MULTIPART_HEADER_SIZE),
  };
}

// ─── ALGORITHM DISPATCH (shared by experiments/benchmarks) ────────────────
function runAlgorithmEncode(image: Jimp, payload: Buffer, algorithm: string, seed = 42): void {
  switch (algorithm) {
    case 'lsb-random': lsbEncode(image, payload, 'random', seed); break;
    case 'lsb-edge': edgeLsbEncode(image, payload); break;
    case 'dct': dctEncode(image, payload); break;
    case 'dwt': dwtEncode(image, payload); break;
    default: lsbEncode(image, payload, 'sequential');
  }
}

function runAlgorithmDecode(image: Jimp, algorithm: string, seed = 42): Buffer {
  switch (algorithm) {
    case 'lsb-random': return lsbDecode(image, 'random', seed);
    case 'lsb-edge': return lsbDecode(image, 'sequential');
    case 'dct': return dctDecode(image);
    case 'dwt': return dwtDecode(image);
    default: return lsbDecode(image, 'sequential');
  }
}

// ─── REGISTER HANDLERS ─────────────────────────────────────────────────────
export function registerSteganographyHandlers(ipcMain: IpcMain, app: App) {
  const dataDir = app.getPath('userData');

  // Any format Jimp can decode — all get converted to lossless PNG on import,
  // since steganography requires a lossless carrier.
  const SUPPORTED_IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'bmp', 'tiff', 'tif', 'gif'];

  ipcMain.handle('steg-pick-carriers', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: SUPPORTED_IMAGE_EXTENSIONS }],
      title: 'Select Carrier Images',
    });
    return { cancelled: result.canceled, paths: result.filePaths };
  });

  ipcMain.handle('steg-add-carrier', async (_evt, projectId: string, imagePaths: string[]) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const idx = projects.findIndex((p) => p['id'] === projectId);
    if (idx === -1) return { success: false, error: 'Project not found' };

    const carriersDir = path.join(dataDir, 'projects', projectId, 'carriers');
    if (!fs.existsSync(carriersDir)) fs.mkdirSync(carriersDir, { recursive: true });

    const addedCarriers: unknown[] = [];
    const skipped: string[] = [];
    for (const imgPath of imagePaths) {
      if (!fs.existsSync(imgPath)) continue;
      const ext = path.extname(imgPath).toLowerCase().replace('.', '');
      if (!SUPPORTED_IMAGE_EXTENSIONS.includes(ext)) { skipped.push(path.basename(imgPath)); continue; }

      const carrierId = crypto.randomUUID();
      const destPath = path.join(carriersDir, `${carrierId}.png`);

      // Decode the source image (whatever format) and re-encode losslessly as PNG.
      let img: Jimp;
      try {
        img = await Jimp.read(imgPath);
      } catch {
        skipped.push(path.basename(imgPath));
        continue;
      }
      await img.writeAsync(destPath);

      const { width, height } = img.bitmap;
      const capacity = Math.floor((width * height * 3) / 8) - 4; // minus 4-byte header
      const baseName = path.basename(imgPath, path.extname(imgPath));

      const carrier = {
        id: carrierId,
        name: `${baseName}.png`,
        path: destPath,
        size: fs.statSync(destPath).size,
        width,
        height,
        capacity,
        usedCapacity: 0,
        originalFormat: ext !== 'png' ? ext : undefined,
      };
      addedCarriers.push(carrier);
    }

    const existing = (projects[idx]['carriers'] as unknown[]) || [];
    projects[idx]['carriers'] = [...existing, ...addedCarriers];
    projects[idx]['modifiedAt'] = new Date().toISOString();
    store.set('projects', projects);

    if (addedCarriers.length === 0 && skipped.length > 0) {
      return { success: false, error: `Unsupported image format: ${skipped.join(', ')}` };
    }

    return { success: true, carriers: addedCarriers, skipped };
  });

  ipcMain.handle('steg-remove-carrier', (_evt, projectId: string, carrierId: string) => {
    const projects = store.get('projects', []) as Array<Record<string, unknown>>;
    const idx = projects.findIndex((p) => p['id'] === projectId);
    if (idx === -1) return { success: false, error: 'Project not found' };

    const carriers = (projects[idx]['carriers'] as Array<{ id: string; path: string; outputPath?: string }>) || [];
    const carrier = carriers.find((c) => c.id === carrierId);
    if (!carrier) return { success: false, error: 'Carrier not found' };

    if (carrier.path && fs.existsSync(carrier.path)) fs.unlinkSync(carrier.path);
    if (carrier.outputPath && fs.existsSync(carrier.outputPath)) fs.unlinkSync(carrier.outputPath);

    const remaining = carriers.filter((c) => c.id !== carrierId);
    projects[idx]['carriers'] = remaining;
    // If no carrier is still encoded, drop project status back to active
    const anyEncoded = remaining.some((c) => (c as { usedCapacity?: number }).usedCapacity);
    if (!anyEncoded && projects[idx]['status'] === 'encoded') {
      projects[idx]['status'] = 'active';
    }
    projects[idx]['modifiedAt'] = new Date().toISOString();
    store.set('projects', projects);

    return { success: true };
  });

  // Verify an encoded carrier's payload integrity without writing files to disk.
  ipcMain.handle('steg-verify-carrier', async (_evt, options: {
    projectId: string;
    carrierId: string;
    password?: string;
  }) => {
    try {
      const projects = store.get('projects', []) as Array<Record<string, unknown>>;
      const project = projects.find((p) => p['id'] === options.projectId);
      if (!project) return { success: false, error: 'Project not found' };

      const carriers = (project['carriers'] as Array<{ id: string; outputPath?: string; algorithm?: string }>) || [];
      const carrier = carriers.find((c) => c.id === options.carrierId);
      if (!carrier) return { success: false, error: 'Carrier not found' };
      if (!carrier.outputPath || !fs.existsSync(carrier.outputPath)) {
        return { success: false, error: 'This carrier has not been encoded yet' };
      }

      const algorithm = (project['algorithm'] as string) || 'lsb';
      const image = await Jimp.read(carrier.outputPath);

      let payload: Buffer;
      try {
        switch (algorithm) {
          case 'lsb-random':
            payload = lsbDecode(image, 'random', 42);
            break;
          default:
            payload = lsbDecode(image, 'sequential');
        }
      } catch (err) {
        return {
          success: true,
          payloadIntact: false,
          error: 'Could not extract payload — image data may be corrupted',
        };
      }

      if (options.password) {
        try {
          payload = decryptBuffer(payload, options.password);
        } catch {
          return {
            success: true,
            payloadIntact: false,
            error: 'Decryption failed — wrong password or corrupted/tampered data',
          };
        }
      }

      let bundle: { meta: unknown; files: Array<{ name: string; data: string; hash: string }> };
      try {
        bundle = extractPayload(payload);
      } catch {
        return {
          success: true,
          payloadIntact: false,
          error: 'Payload structure is corrupted (failed to decompress/parse)',
        };
      }

      const projectFiles = (project['files'] as Array<{ name: string; hash: string }>) || [];
      const results = bundle.files.map((f) => {
        const data = Buffer.from(f.data, 'base64');
        const actualHash = crypto.createHash('sha256').update(data).digest('hex');
        const original = projectFiles.find((pf) => pf.name === f.name);
        return {
          name: f.name,
          size: data.length,
          expectedHash: f.hash || original?.hash || '',
          actualHash,
          hashMatch: !f.hash || actualHash === f.hash,
          corrupted: !!f.hash && actualHash !== f.hash,
        };
      });

      const corruptedFiles = results.filter((r) => r.corrupted);

      return {
        success: true,
        payloadIntact: true,
        verifiedAt: new Date().toISOString(),
        fileCount: results.length,
        matchedCount: results.length - corruptedFiles.length,
        corruptedCount: corruptedFiles.length,
        files: results,
        meta: bundle.meta,
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-capacity', async (_evt, imagePath: string, payloadSize: number) => {
    try {
      const img = await Jimp.read(imagePath);
      const { width, height } = img.bitmap;
      const availableBytes = Math.floor((width * height * 3) / 8) - 4;
      const usagePercent = payloadSize > 0 ? (payloadSize / availableBytes) * 100 : 0;

      return {
        success: true,
        analysis: {
          totalPixels: width * height,
          availableBytes,
          requiredBytes: payloadSize,
          usagePercent,
          canFit: payloadSize <= availableBytes,
          bitsPerChannel: 1,
        },
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-encode', async (_evt, options: {
    projectId: string;
    carrierId: string;
    password?: string;
    algorithm: string;
    compress: boolean;
    seed?: number;
  }) => {
    try {
      const projects = store.get('projects', []) as Array<Record<string, unknown>>;
      const project = projects.find((p) => p['id'] === options.projectId);
      if (!project) return { success: false, error: 'Project not found' };

      const carriers = (project['carriers'] as Array<{ id: string; path: string; capacity: number }>) || [];
      const carrier = carriers.find((c) => c.id === options.carrierId);
      if (!carrier) return { success: false, error: 'Carrier not found' };

      const start = Date.now();

      // Build payload
      const built = buildPayload(project, dataDir);
      let payload = built.compressed;

      // Encrypt if password provided
      if (options.password) {
        payload = encryptBuffer(payload, options.password);
      }

      // Check capacity
      if (payload.length > carrier.capacity) {
        return {
          success: false,
          error: `Payload (${payload.length} bytes) exceeds carrier capacity (${carrier.capacity} bytes)`,
        };
      }

      // Load original image
      const original = await Jimp.read(carrier.path);
      const encoded = original.clone();

      // Apply steganography
      switch (options.algorithm) {
        case 'lsb':
          lsbEncode(encoded, payload, 'sequential');
          break;
        case 'lsb-random':
          lsbEncode(encoded, payload, 'random', options.seed ?? 42);
          break;
        case 'lsb-edge':
          edgeLsbEncode(encoded, payload);
          break;
        case 'dct':
          dctEncode(encoded, payload);
          break;
        case 'dwt':
          dwtEncode(encoded, payload);
          break;
        default:
          lsbEncode(encoded, payload, 'sequential');
      }

      // Save encoded image
      const outputDir = path.join(dataDir, 'projects', options.projectId, 'output');
      if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
      const outputPath = path.join(outputDir, `encoded_${carrier.id}.png`);
      await encoded.writeAsync(outputPath);

      const encodeTime = Date.now() - start;

      // Compute quality metrics
      const psnr = computePSNR(original, encoded);
      const ssim = computeSSIM(original, encoded);

      const encodedSize = fs.statSync(outputPath).size;

      // Update carrier metadata
      const projIdx = projects.findIndex((p) => p['id'] === options.projectId);
      const updatedCarriers = carriers.map((c) =>
        c.id === options.carrierId
          ? { ...c, usedCapacity: payload.length, psnr, ssim, outputPath, encodedSize, encodedAt: new Date().toISOString() }
          : c
      );
      projects[projIdx]['carriers'] = updatedCarriers;
      projects[projIdx]['status'] = 'encoded';
      projects[projIdx]['modifiedAt'] = new Date().toISOString();
      store.set('projects', projects);

      return {
        success: true,
        outputPath,
        encodeTime,
        payloadSize: payload.length,
        encodedSize,
        psnr,
        ssim,
        usagePercent: (payload.length / carrier.capacity) * 100,
        originalSize: built.originalSize,
        compressedSize: built.compressed.length,
        compressionRatio: built.originalSize > 0 ? built.compressed.length / built.originalSize : 1,
        bytesSaved: built.originalSize - built.compressed.length,
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  // ─── MULTI-IMAGE SPLIT: capacity/compression planning (no writes) ─────────
  ipcMain.handle('steg-plan-split', (_evt, options: {
    projectId: string;
    password?: string;
    carrierIds?: string[];
  }) => {
    try {
      const projects = store.get('projects', []) as Array<Record<string, unknown>>;
      const project = projects.find((p) => p['id'] === options.projectId);
      if (!project) return { success: false, error: 'Project not found' };

      const built = buildPayload(project, dataDir);
      let payload = built.compressed;
      if (options.password) payload = encryptBuffer(payload, options.password);

      const allCarriers = (project['carriers'] as Array<{ id: string; name: string; capacity: number }>) || [];
      const pool = options.carrierIds && options.carrierIds.length
        ? allCarriers.filter((c) => options.carrierIds!.includes(c.id))
        : allCarriers;

      // Automatic image selection: largest-capacity-first greedy fill
      const sorted = [...pool].sort((a, b) => b.capacity - a.capacity);
      const selected: typeof sorted = [];
      let cumulative = 0;
      for (const c of sorted) {
        selected.push(c);
        cumulative += Math.max(0, c.capacity - MULTIPART_HEADER_SIZE);
        if (cumulative >= payload.length) break;
      }

      const totalAvailable = pool.reduce((s, c) => s + Math.max(0, c.capacity - MULTIPART_HEADER_SIZE), 0);

      return {
        success: true,
        originalSize: built.originalSize,
        compressedSize: built.compressed.length,
        finalPayloadSize: payload.length,
        compressionRatio: built.originalSize > 0 ? built.compressed.length / built.originalSize : 1,
        bytesSaved: built.originalSize - built.compressed.length,
        requiredImages: selected.length,
        fits: cumulative >= payload.length,
        totalAvailableAcrossPool: totalAvailable,
        selectedCarriers: selected.map((c) => ({ id: c.id, name: c.name, capacity: c.capacity })),
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  // ─── MULTI-IMAGE SPLIT: encode (auto-selects images unless carrierIds given) ─
  ipcMain.handle('steg-encode-split', async (_evt, options: {
    projectId: string;
    carrierIds?: string[];
    algorithm: string;
    password?: string;
  }) => {
    try {
      const projects = store.get('projects', []) as Array<Record<string, unknown>>;
      const projIdx = projects.findIndex((p) => p['id'] === options.projectId);
      if (projIdx === -1) return { success: false, error: 'Project not found' };
      const project = projects[projIdx];

      const built = buildPayload(project, dataDir);
      let payload = built.compressed;
      if (options.password) payload = encryptBuffer(payload, options.password);

      const allCarriers = (project['carriers'] as Array<{ id: string; name: string; path: string; capacity: number }>) || [];
      const pool = options.carrierIds && options.carrierIds.length
        ? allCarriers.filter((c) => options.carrierIds!.includes(c.id))
        : allCarriers;
      if (pool.length === 0) return { success: false, error: 'No carrier images available' };

      // Automatic image selection if an explicit set wasn't provided
      let selected = pool;
      if (!options.carrierIds || !options.carrierIds.length) {
        const sorted = [...pool].sort((a, b) => b.capacity - a.capacity);
        selected = [];
        let cumulative = 0;
        for (const c of sorted) {
          selected.push(c);
          cumulative += Math.max(0, c.capacity - MULTIPART_HEADER_SIZE);
          if (cumulative >= payload.length) break;
        }
      }

      const totalAvailable = selected.reduce((s, c) => s + Math.max(0, c.capacity - MULTIPART_HEADER_SIZE), 0);
      if (totalAvailable < payload.length) {
        return {
          success: false,
          error: `Selected carriers can hold ${totalAvailable} bytes but the backup is ${payload.length} bytes. Add more or larger carrier images.`,
        };
      }

      const groupId = crypto.randomBytes(8);
      const totalParts = selected.length;

      // Split payload into per-carrier chunks
      const chunks: Buffer[] = [];
      let offset = 0;
      for (let i = 0; i < selected.length; i++) {
        const c = selected[i];
        const maxChunk = Math.max(0, c.capacity - MULTIPART_HEADER_SIZE);
        const remaining = payload.length - offset;
        const isLast = i === selected.length - 1;
        const size = isLast ? remaining : Math.min(maxChunk, remaining);
        chunks.push(payload.subarray(offset, offset + size));
        offset += size;
      }

      const outputDir = path.join(dataDir, 'projects', options.projectId, 'output');
      if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

      const partResults: Array<{
        carrierId: string; name: string; outputPath: string; psnr: number; ssim: number; encodedSize: number; partIndex: number; usedCapacity: number;
      }> = [];

      for (let i = 0; i < selected.length; i++) {
        const c = selected[i];
        const header = buildPartHeader(groupId, i, totalParts, payload.length);
        const chunkBuffer = Buffer.concat([header, chunks[i]]);

        const original = await Jimp.read(c.path);
        const encoded = original.clone();
        switch (options.algorithm) {
          case 'lsb-random': lsbEncode(encoded, chunkBuffer, 'random', 42); break;
          case 'lsb-edge': edgeLsbEncode(encoded, chunkBuffer); break;
          default: lsbEncode(encoded, chunkBuffer, 'sequential');
        }

        const outputPath = path.join(outputDir, `encoded_${c.id}.png`);
        await encoded.writeAsync(outputPath);

        const psnr = computePSNR(original, encoded);
        const ssim = computeSSIM(original, encoded);
        const encodedSize = fs.statSync(outputPath).size;

        partResults.push({
          carrierId: c.id, name: c.name, outputPath, psnr, ssim, encodedSize, partIndex: i, usedCapacity: chunkBuffer.length,
        });
      }

      const updatedCarriers = allCarriers.map((c) => {
        const part = partResults.find((p) => p.carrierId === c.id);
        if (!part) return c;
        return {
          ...c,
          usedCapacity: part.usedCapacity,
          psnr: part.psnr,
          ssim: part.ssim,
          outputPath: part.outputPath,
          encodedSize: part.encodedSize,
          encodedAt: new Date().toISOString(),
          groupId: groupId.toString('hex'),
          partIndex: part.partIndex,
          totalParts,
        };
      });
      projects[projIdx]['carriers'] = updatedCarriers;
      projects[projIdx]['status'] = 'encoded';
      projects[projIdx]['modifiedAt'] = new Date().toISOString();
      store.set('projects', projects);

      return {
        success: true,
        groupId: groupId.toString('hex'),
        totalParts,
        originalSize: built.originalSize,
        compressedSize: built.compressed.length,
        finalPayloadSize: payload.length,
        compressionRatio: built.originalSize > 0 ? built.compressed.length / built.originalSize : 1,
        bytesSaved: built.originalSize - built.compressed.length,
        parts: partResults.map((p) => ({
          carrierId: p.carrierId, name: p.name, outputPath: p.outputPath, psnr: p.psnr, ssim: p.ssim, encodedSize: p.encodedSize, partIndex: p.partIndex,
        })),
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  // ─── MULTI-IMAGE SPLIT: decode/reconstruct from several images ───────────
  ipcMain.handle('steg-decode-split', async (_evt, options: {
    imagePaths: string[];
    password?: string;
    algorithm: string;
    seed?: number;
  }) => {
    try {
      const start = Date.now();
      const partsByGroup = new Map<string, Map<number, { totalParts: number; totalLength: number; data: Buffer }>>();

      for (const imgPath of options.imagePaths) {
        const image = await Jimp.read(imgPath);
        let raw: Buffer;
        switch (options.algorithm) {
          case 'lsb-random': raw = lsbDecode(image, 'random', options.seed ?? 42); break;
          default: raw = lsbDecode(image, 'sequential');
        }
        const parsed = parsePartHeader(raw);
        if (!parsed) {
          return { success: false, error: `${path.basename(imgPath)} does not contain a multi-image backup chunk` };
        }
        const groupKey = parsed.groupId.toString('hex');
        if (!partsByGroup.has(groupKey)) partsByGroup.set(groupKey, new Map());
        partsByGroup.get(groupKey)!.set(parsed.partIndex, {
          totalParts: parsed.totalParts, totalLength: parsed.totalLength, data: parsed.data,
        });
      }

      if (partsByGroup.size === 0) return { success: false, error: 'No multi-image backup data found' };
      if (partsByGroup.size > 1) {
        return { success: false, error: 'The selected images belong to different backups (multiple group IDs detected). Select only images from the same backup.' };
      }

      const [groupKey, partsMap] = [...partsByGroup.entries()][0];
      const totalParts = [...partsMap.values()][0].totalParts;
      const totalLength = [...partsMap.values()][0].totalLength;

      if (partsMap.size < totalParts) {
        return {
          success: false,
          error: `Incomplete backup — found ${partsMap.size} of ${totalParts} required image(s). Select the remaining image(s).`,
          collected: partsMap.size,
          totalParts,
        };
      }

      const ordered: Buffer[] = [];
      for (let i = 0; i < totalParts; i++) {
        const part = partsMap.get(i);
        if (!part) return { success: false, error: `Missing part ${i + 1} of ${totalParts}` };
        ordered.push(part.data);
      }

      let payload: Buffer = Buffer.concat(ordered).subarray(0, totalLength);
      if (options.password) {
        payload = decryptBuffer(payload, options.password);
      }

      const bundle = extractPayload(payload);
      const decodeTime = Date.now() - start;

      const outputDir = path.join(dataDir, 'output', `restore_${Date.now()}`);
      fs.mkdirSync(outputDir, { recursive: true });

      const restoredFiles: Array<{ name: string; path: string; size: number; hashMatch: boolean }> = [];
      for (const file of bundle.files) {
        const fileData = Buffer.from(file.data, 'base64');
        const filePath = path.join(outputDir, file.name);
        fs.writeFileSync(filePath, fileData);
        const actualHash = crypto.createHash('sha256').update(fileData).digest('hex');
        restoredFiles.push({
          name: file.name, path: filePath, size: fileData.length, hashMatch: actualHash === file.hash || !file.hash,
        });
      }

      return {
        success: true, decodeTime, outputDir, meta: bundle.meta, files: restoredFiles, totalParts, groupId: groupKey,
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-decode', async (_evt, options: {
    imagePath: string;
    password?: string;
    algorithm: string;
    seed?: number;
  }) => {
    try {
      const start = Date.now();
      const image = await Jimp.read(options.imagePath);

      let payload: Buffer;
      switch (options.algorithm) {
        case 'lsb':
          payload = lsbDecode(image, 'sequential');
          break;
        case 'lsb-random':
          payload = lsbDecode(image, 'random', options.seed ?? 42);
          break;
        case 'lsb-edge':
          payload = lsbDecode(image, 'sequential'); // simplified
          break;
        case 'dct':
          payload = dctDecode(image);
          break;
        case 'dwt':
          payload = dwtDecode(image);
          break;
        default:
          payload = lsbDecode(image, 'sequential');
      }

      // Decrypt if password provided
      if (options.password) {
        payload = decryptBuffer(payload, options.password);
      }

      const bundle = extractPayload(payload);
      const decodeTime = Date.now() - start;

      // Restore files to output directory
      const outputDir = path.join(dataDir, 'output', `restore_${Date.now()}`);
      fs.mkdirSync(outputDir, { recursive: true });

      const restoredFiles: Array<{ name: string; path: string; size: number; hashMatch: boolean }> = [];
      for (const file of bundle.files) {
        const fileData = Buffer.from(file.data, 'base64');
        const filePath = path.join(outputDir, file.name);
        fs.writeFileSync(filePath, fileData);

        // Verify hash
        const actualHash = crypto.createHash('sha256').update(fileData).digest('hex');
        restoredFiles.push({
          name: file.name,
          path: filePath,
          size: fileData.length,
          hashMatch: actualHash === file.hash || !file.hash,
        });
      }

      return {
        success: true,
        decodeTime,
        outputDir,
        meta: bundle.meta,
        files: restoredFiles,
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-detect', async (_evt, imagePath: string) => {
    try {
      const image = await Jimp.read(imagePath);
      const payload = lsbDecode(image, 'sequential');

      // Check for a multi-image split chunk before treating it as a single-image payload
      const multiPart = parsePartHeader(payload);
      if (multiPart) {
        return {
          success: true,
          hasPayload: true,
          algorithm: 'lsb',
          isMultiPart: true,
          groupId: multiPart.groupId.toString('hex'),
          partIndex: multiPart.partIndex,
          totalParts: multiPart.totalParts,
          payloadSize: multiPart.data.length,
        };
      }

      // Try to decompress and parse
      try {
        const bundle = extractPayload(payload);
        const meta = bundle.meta as Record<string, unknown>;
        return {
          success: true,
          hasPayload: true,
          algorithm: 'lsb',
          payloadSize: payload.length,
          isEncrypted: false,
          projectName: meta['projectName'] as string,
          fileCount: bundle.files.length,
          createdAt: meta['createdAt'] as string,
        };
      } catch {
        // Might be encrypted
        return {
          success: true,
          hasPayload: true,
          algorithm: 'lsb',
          payloadSize: payload.length,
          isEncrypted: true,
        };
      }
    } catch {
      return { success: true, hasPayload: false };
    }
  });

  ipcMain.handle('steg-analyze', async (_evt, imagePath: string) => {
    try {
      const image = await Jimp.read(imagePath);
      const { width, height } = image.bitmap;

      // Compute entropy per channel
      const histR = new Array(256).fill(0);
      const histG = new Array(256).fill(0);
      const histB = new Array(256).fill(0);

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const c = image.getPixelColor(x, y);
          histR[(c >>> 24) & 0xff]++;
          histG[(c >>> 16) & 0xff]++;
          histB[(c >>> 8) & 0xff]++;
        }
      }

      const entropy = (hist: number[]) => {
        const total = hist.reduce((a, b) => a + b, 0);
        return -hist.reduce((acc, v) => {
          if (v === 0) return acc;
          const p = v / total;
          return acc + p * Math.log2(p);
        }, 0);
      };

      return {
        success: true,
        analysis: {
          width,
          height,
          totalPixels: width * height,
          capacity: Math.floor((width * height * 3) / 8) - 4,
          entropyR: entropy(histR),
          entropyG: entropy(histG),
          entropyB: entropy(histB),
          histR,
          histG,
          histB,
        },
      };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-psnr', async (_evt, originalPath: string, encodedPath: string) => {
    try {
      const original = await Jimp.read(originalPath);
      const encoded = await Jimp.read(encodedPath);
      const psnr = computePSNR(original, encoded);
      return { success: true, psnr };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-ssim', async (_evt, originalPath: string, encodedPath: string) => {
    try {
      const original = await Jimp.read(originalPath);
      const encoded = await Jimp.read(encodedPath);
      const ssim = computeSSIM(original, encoded);
      return { success: true, ssim };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-heatmap', async (_evt, imagePath: string) => {
    try {
      const image = await Jimp.read(imagePath);
      const { width, height } = image.bitmap;

      // Generate heatmap by looking at LSB patterns
      const heatmap: number[][] = [];
      const modifiedPixels: Array<{ x: number; y: number; intensity: number }> = [];

      for (let y = 0; y < Math.min(height, 100); y++) {
        heatmap[y] = [];
        for (let x = 0; x < Math.min(width, 100); x++) {
          const c = image.getPixelColor(x, y);
          const r = (c >>> 24) & 1;
          const g = (c >>> 16) & 1;
          const b = (c >>> 8) & 1;
          const intensity = (r + g + b) / 3;
          heatmap[y][x] = intensity;
          if (intensity > 0) {
            modifiedPixels.push({ x, y, intensity });
          }
        }
      }

      return { success: true, heatmap, modifiedPixels, width: Math.min(width, 100), height: Math.min(height, 100) };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('steg-save-encoded', async (_evt, projectId: string, carrierId: string, outputPath?: string) => {
    try {
      const projects = store.get('projects', []) as Array<Record<string, unknown>>;
      const project = projects.find((p) => p['id'] === projectId);
      if (!project) return { success: false, error: 'Project not found' };

      const carriers = (project['carriers'] as Array<{ id: string; outputPath?: string }>) || [];
      const carrier = carriers.find((c) => c.id === carrierId);
      if (!carrier?.outputPath) return { success: false, error: 'No encoded image found' };

      if (outputPath) {
        fs.copyFileSync(carrier.outputPath, outputPath);
        return { success: true, path: outputPath };
      }

      const result = await dialog.showSaveDialog({
        defaultPath: `veilo_encoded_${Date.now()}.png`,
        filters: [{ name: 'PNG Image', extensions: ['png'] }],
        title: 'Export Encoded Image',
      });

      if (result.canceled || !result.filePath) return { success: false, error: 'Cancelled' };
      fs.copyFileSync(carrier.outputPath, result.filePath);
      return { success: true, path: result.filePath };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  // ─── EXPERIMENTS ───────────────────────────────────────────────────────
  ipcMain.handle('exp-run', async (_evt, config: {
    name: string;
    algorithms: string[];
    payloadSizes: number[];
    imagePath?: string;
    imagePaths?: string[];
  }) => {
    try {
      const results: unknown[] = [];
      const imagePaths = config.imagePaths && config.imagePaths.length ? config.imagePaths : [config.imagePath!];

      for (const imgPath of imagePaths) {
        const image = await Jimp.read(imgPath);
        const imageFormat = path.extname(imgPath).replace('.', '').toLowerCase() || 'png';
        const imageName = path.basename(imgPath);
        const totalPixels = image.bitmap.width * image.bitmap.height;

        for (const algorithm of config.algorithms) {
          for (const payloadSize of config.payloadSizes) {
            const payload = crypto.randomBytes(payloadSize);
            const encoded = image.clone();

            const startEncode = Date.now();
            try {
              runAlgorithmEncode(encoded, payload, algorithm, 42);
              const encodeTime = Date.now() - startEncode;

              const startDecode = Date.now();
              const decoded = runAlgorithmDecode(encoded, algorithm, 42);
              const decodeTime = Date.now() - startDecode;

              const psnr = computePSNR(image, encoded);
              const ssim = computeSSIM(image, encoded);

              results.push({
                id: crypto.randomUUID(),
                algorithm,
                payloadSize,
                imageFormat,
                imageName,
                encodeTime,
                decodeTime,
                psnr,
                ssim,
                compressionRatio: payload.length / (totalPixels * 3),
                storageEfficiency: payload.length / totalPixels, // bytes embedded per pixel
                success: decoded.length === payloadSize,
                timestamp: new Date().toISOString(),
              });
            } catch (err: unknown) {
              results.push({
                id: crypto.randomUUID(),
                algorithm,
                payloadSize,
                imageFormat,
                imageName,
                success: false,
                error: (err as Error).message,
                timestamp: new Date().toISOString(),
              });
            }
          }
        }
      }

      const existing = experimentStore.get('results', []) as unknown[];
      experimentStore.set('results', [...existing, ...results]);
      return { success: true, results };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('exp-benchmark', async (_evt, algorithm: string, iterations: number) => {
    // Generate a simple test image for benchmarking
    const testImage = new Jimp(512, 512, 0xffffffff);
    // Fill with random colors
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 512; x++) {
        const r = Math.floor(Math.random() * 256);
        const g = Math.floor(Math.random() * 256);
        const b = Math.floor(Math.random() * 256);
        testImage.setPixelColor(Jimp.rgbaToInt(r, g, b, 255), x, y);
      }
    }

    // DCT/DWT have much lower per-image capacity, so use a smaller test payload for them
    const payloadSize = (algorithm === 'dct' || algorithm === 'dwt') ? 256 : 1024;
    const totalPixels = 512 * 512;
    const encodeTimes: number[] = [];
    const decodeTimes: number[] = [];
    let compressionRatio = 0;

    for (let i = 0; i < Math.min(iterations, 10); i++) {
      const payload = crypto.randomBytes(payloadSize);
      const clone = testImage.clone();

      const t1 = Date.now();
      runAlgorithmEncode(clone, payload, algorithm);
      encodeTimes.push(Date.now() - t1);

      const t2 = Date.now();
      runAlgorithmDecode(clone, algorithm);
      decodeTimes.push(Date.now() - t2);

      compressionRatio = payload.length / (totalPixels * 3);
    }

    const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;

    return {
      success: true,
      benchmark: {
        algorithm,
        avgEncodeTime: avg(encodeTimes),
        avgDecodeTime: avg(decodeTimes),
        throughput: (payloadSize / avg(encodeTimes)) * 1000,
        compressionRatio,
        storageEfficiency: payloadSize / totalPixels, // bytes per pixel
        iterations: Math.min(iterations, 10),
      },
    };
  });

  ipcMain.handle('exp-get-results', () => {
    const results = experimentStore.get('results', []);
    return { success: true, results };
  });

  ipcMain.handle('exp-clear-results', () => {
    experimentStore.set('results', []);
    return { success: true };
  });

  ipcMain.handle('exp-export-report', (_evt, format: 'json' | 'html') => {
    const results = experimentStore.get('results', []) as unknown[];
    if (format === 'json') {
      return {
        success: true,
        data: JSON.stringify({ exportedAt: new Date().toISOString(), results }, null, 2),
        mimeType: 'application/json',
      };
    }
    // HTML report
    const html = `<!DOCTYPE html>
<html>
<head><title>Veilo Experiment Report</title>
<style>body{font-family:sans-serif;padding:20px;background:#13151f;color:#e1e2e6}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #393c4c;padding:8px;text-align:left}
th{background:#1e2030}</style></head>
<body>
<h1>Veilo Experiment Report</h1>
<p>Generated: ${new Date().toISOString()}</p>
<table>
<tr><th>Algorithm</th><th>Payload</th><th>Encode(ms)</th><th>Decode(ms)</th><th>PSNR</th><th>SSIM</th><th>Success</th></tr>
${(results as Array<Record<string, unknown>>).map((r) =>
      `<tr><td>${r['algorithm']}</td><td>${r['payloadSize']}</td><td>${(r['encodeTime'] as number)?.toFixed(1)}</td><td>${(r['decodeTime'] as number)?.toFixed(1)}</td><td>${(r['psnr'] as number)?.toFixed(2)}</td><td>${(r['ssim'] as number)?.toFixed(4)}</td><td>${r['success'] ? '✓' : '✗'}</td></tr>`
    ).join('')}
</table></body></html>`;
    return { success: true, data: html, mimeType: 'text/html' };
  });

  ipcMain.handle('exp-compare', async (_evt, algorithms: string[], imagePath: string, payloadSize: number) => {
    try {
      const image = await Jimp.read(imagePath);
      const payload = crypto.randomBytes(payloadSize);
      const results: Record<string, unknown>[] = [];

      const totalPixels = image.bitmap.width * image.bitmap.height;
      for (const algorithm of algorithms) {
        const encoded = image.clone();
        try {
          const t1 = Date.now();
          runAlgorithmEncode(encoded, payload, algorithm, 42);
          const encodeTime = Date.now() - t1;
          const psnr = computePSNR(image, encoded);
          const ssim = computeSSIM(image, encoded);
          results.push({
            algorithm, encodeTime, psnr, ssim,
            storageEfficiency: payload.length / totalPixels,
          });
        } catch (err: unknown) {
          results.push({ algorithm, error: (err as Error).message });
        }
      }

      return { success: true, results };
    } catch (err: unknown) {
      return { success: false, error: (err as Error).message };
    }
  });
}
