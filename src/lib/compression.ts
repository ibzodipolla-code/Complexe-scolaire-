export type StorageEncoding = 'gzip' | 'identity';

const MAX_DECOMPRESSED_BYTES = 25 * 1024 * 1024;
const BASE64_CHUNK_SIZE = 0x8000;

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  maxBytes?: number,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (maxBytes !== undefined && total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new Error('Fichier trop volumineux.');
      }
      chunks.push(value);
    }
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + BASE64_CHUNK_SIZE, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(cleaned, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeDataUrl(bytes: Uint8Array, mimeType: string): string {
  return `data:${mimeType};base64,${bytesToBase64(bytes)}`;
}

export function decodeDataUrlBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) {
    throw new Error('Données invalides.');
  }
  return base64ToBytes(dataUrl.slice(comma + 1));
}

export async function compressBytesGzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') {
    return bytes;
  }
  const stream = new Blob([toArrayBuffer(bytes)])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  return readStreamWithLimit(stream);
}

export async function decompressBytesGzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Lecture du fichier non prise en charge par ce navigateur.');
  }
  const stream = new Blob([toArrayBuffer(bytes)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return readStreamWithLimit(stream, MAX_DECOMPRESSED_BYTES);
}

export async function compressBlobForStorage(blob: Blob): Promise<{
  rawBytes: Uint8Array;
  storedBytes: Uint8Array;
  encoding: StorageEncoding;
  originalSize: number;
  storedSize: number;
}> {
  const rawBuffer = await blob.arrayBuffer();
  const rawBytes = new Uint8Array(rawBuffer);
  const originalSize = rawBytes.byteLength;

  if (originalSize === 0 || typeof CompressionStream === 'undefined') {
    return {
      rawBytes,
      storedBytes: rawBytes,
      encoding: 'identity',
      originalSize,
      storedSize: originalSize,
    };
  }

  try {
    const gzipped = await compressBytesGzip(rawBytes);
    if (gzipped.byteLength > 0 && gzipped.byteLength < originalSize) {
      return {
        rawBytes,
        storedBytes: gzipped,
        encoding: 'gzip',
        originalSize,
        storedSize: gzipped.byteLength,
      };
    }
  } catch {
    /* keep raw bytes silently if stream fails */
  }

  return {
    rawBytes,
    storedBytes: rawBytes,
    encoding: 'identity',
    originalSize,
    storedSize: originalSize,
  };
}
