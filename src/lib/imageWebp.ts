const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_WEBP_DATA_URL_LENGTH = 23_000;
const SAFE_RASTER_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
]);

function loadImageElement(file: File): Promise<{ image: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        image: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Image illisible.'));
    };
    img.src = objectUrl;
  });
}

export async function compressImageToWebp(file: File): Promise<{ dataUrl: string; byteLength: number }> {
  if (!SAFE_RASTER_IMAGE_TYPES.has(file.type)) {
    throw new Error('Format image non autorisé (PNG, JPEG, WebP, GIF).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('L’image dépasse 15 Mo.');
  }

  let source: CanvasImageSource;
  let width: number;
  let height: number;
  let cleanup: () => void = () => undefined;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => bitmap.close();
    } catch {
      const loaded = await loadImageElement(file);
      source = loaded.image;
      width = loaded.width;
      height = loaded.height;
      cleanup = loaded.cleanup;
    }
  } else {
    const loaded = await loadImageElement(file);
    source = loaded.image;
    width = loaded.width;
    height = loaded.height;
    cleanup = loaded.cleanup;
  }

  try {
    if (width <= 0 || height <= 0) {
      throw new Error('Dimensions d’image invalides.');
    }

    const side = Math.min(width, height);
    const sx = Math.floor((width - side) / 2);
    const sy = Math.floor((height - side) / 2);

    const attempts: Array<{ dim: number; quality: number }> = [
      { dim: 128, quality: 0.72 },
      { dim: 128, quality: 0.56 },
      { dim: 128, quality: 0.42 },
      { dim: 96, quality: 0.54 },
      { dim: 96, quality: 0.36 },
      { dim: 72, quality: 0.36 },
    ];

    for (const attempt of attempts) {
      const canvas = document.createElement('canvas');
      canvas.width = attempt.dim;
      canvas.height = attempt.dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Traitement d’image indisponible.');
      }
      ctx.clearRect(0, 0, attempt.dim, attempt.dim);
      ctx.drawImage(source, sx, sy, side, side, 0, 0, attempt.dim, attempt.dim);

      const dataUrl = canvas.toDataURL('image/webp', attempt.quality);
      if (!dataUrl.startsWith('data:image/webp;base64,')) {
        throw new Error('Votre navigateur ne prend pas en charge l’encodage WebP.');
      }
      if (dataUrl.length <= MAX_WEBP_DATA_URL_LENGTH) {
        const base64 = dataUrl.slice('data:image/webp;base64,'.length);
        const byteLength = Math.floor((base64.length * 3) / 4);
        return { dataUrl, byteLength };
      }
    }

    throw new Error('L’image reste trop volumineuse après compression WebP.');
  } finally {
    cleanup();
  }
}

export async function compressChatImageToWebp(file: File): Promise<{ dataUrl: string; mimeType: string; byteLength: number }> {
  if (!SAFE_RASTER_IMAGE_TYPES.has(file.type)) {
    throw new Error('Format image non autorisé (PNG, JPEG, WebP, GIF).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('L’image dépasse 15 Mo.');
  }

  let source: CanvasImageSource;
  let width: number;
  let height: number;
  let cleanup: () => void = () => undefined;

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      cleanup = () => bitmap.close();
    } catch {
      const loaded = await loadImageElement(file);
      source = loaded.image;
      width = loaded.width;
      height = loaded.height;
      cleanup = loaded.cleanup;
    }
  } else {
    const loaded = await loadImageElement(file);
    source = loaded.image;
    width = loaded.width;
    height = loaded.height;
    cleanup = loaded.cleanup;
  }

  try {
    if (width <= 0 || height <= 0) {
      throw new Error('Image invalide.');
    }

    const attempts: Array<{ maxEdge: number; quality: number; type: 'image/webp' | 'image/jpeg' }> = [
      { maxEdge: 960, quality: 0.78, type: 'image/webp' },
      { maxEdge: 960, quality: 0.62, type: 'image/webp' },
      { maxEdge: 720, quality: 0.6, type: 'image/webp' },
      { maxEdge: 640, quality: 0.5, type: 'image/webp' },
      { maxEdge: 720, quality: 0.65, type: 'image/jpeg' },
      { maxEdge: 560, quality: 0.5, type: 'image/jpeg' },
    ];

    for (const attempt of attempts) {
      const scale = Math.min(1, attempt.maxEdge / Math.max(width, height));
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Traitement d’image indisponible.');
      }
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(source, 0, 0, targetW, targetH);

      const dataUrl = canvas.toDataURL(attempt.type, attempt.quality);
      if (dataUrl.startsWith(`data:${attempt.type};base64,`) && dataUrl.length <= 360_000) {
        const base64 = dataUrl.split(',')[1] ?? '';
        return {
          dataUrl,
          mimeType: attempt.type,
          byteLength: Math.floor((base64.length * 3) / 4),
        };
      }
    }

    throw new Error('Image trop volumineuse.');
  } finally {
    cleanup();
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Lecture du fichier impossible.'));
    };
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(blob);
  });
}
