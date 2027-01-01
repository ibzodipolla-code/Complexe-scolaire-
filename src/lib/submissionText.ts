import { createSchoolFileUrl, isSafeMediaUrl } from '@/lib/storage';

const MAX_EXTRACT_BYTES = 8 * 1024 * 1024;
const MAX_INFLATED_BYTES = 4 * 1024 * 1024;
const TEXT_EXT_RE = /\.(txt|md|csv|tex|py|js|ts|json|html|css|rtf)$/i;

function decodeXmlEntities(xml: string): string {
  return xml
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

async function inflateRawBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate-raw');
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const reader = new Blob([copy.buffer]).stream().pipeThrough(ds).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_INFLATED_BYTES) {
          await reader.cancel().catch(() => undefined);
          return null;
        }
        chunks.push(value);
      }
    }
    const out = new Uint8Array(total);
    let pos = 0;
    for (const chunk of chunks) {
      out.set(chunk, pos);
      pos += chunk.byteLength;
    }
    return out;
  } catch {
    return null;
  }
}

async function extractDocxText(buffer: ArrayBuffer): Promise<string | null> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compressedSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLen;
    const dataStart = nameEnd + extraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) break;

    const entryName = new TextDecoder().decode(bytes.subarray(nameStart, nameEnd));
    if (entryName === 'word/document.xml') {
      const payload = bytes.subarray(dataStart, dataEnd);
      const rawXmlBytes = method === 0 ? payload : method === 8 ? await inflateRawBytes(payload) : null;
      if (!rawXmlBytes) return null;
      const xml = new TextDecoder('utf-8').decode(rawXmlBytes);
      const text = decodeXmlEntities(
        xml
          .replace(/<\/w:p>/g, '\n')
          .replace(/<w:br[^>]*\/>/g, '\n')
          .replace(/<w:tab[^>]*\/>/g, ' ')
          .replace(/<[^>]+>/g, ''),
      )
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      return text || null;
    }

    offset = dataEnd;
  }
  return null;
}

function extractPdfStrings(buffer: ArrayBuffer): string | null {
  const raw = new TextDecoder('latin1').decode(buffer);
  const matches = raw.match(/\(([^()\\]{2,}|\\.)+\)\s*Tj|\[([\s\S]{1,1200}?)\]\s*TJ/g);
  if (!matches || matches.length === 0) return null;

  const chunks: string[] = [];
  for (const m of matches.slice(0, 600)) {
    const inner = m.match(/\(([^()\\]{1,}|\\.)+\)/g) ?? [];
    const line = inner
      .map((part) =>
        part
          .slice(1, -1)
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, ' ')
          .replace(/\\t/g, ' ')
          .replace(/\\([()\\])/g, '$1'),
      )
      .join('');
    if (line.trim()) chunks.push(line.trim());
  }
  const combined = chunks.join(' ').replace(/\s{2,}/g, ' ').trim();
  return combined.length >= 25 ? combined : null;
}

export async function extractTextFromFile(file: File): Promise<{ text: string | null; reason?: string }> {
  if (file.size > MAX_EXTRACT_BYTES) {
    return { text: null, reason: 'Fichier trop volumineux (8 Mo max).' };
  }
  const lower = file.name.toLowerCase();
  if (file.type.startsWith('text/') || TEXT_EXT_RE.test(lower)) {
    const text = (await file.text()).trim();
    return text ? { text } : { text: null, reason: 'Le fichier texte est vide.' };
  }
  if (lower.endsWith('.docx') || file.type.includes('wordprocessingml')) {
    const text = await extractDocxText(await file.arrayBuffer());
    return text ? { text } : { text: null, reason: 'Impossible de lire ce fichier Word.' };
  }
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
    const text = extractPdfStrings(await file.arrayBuffer());
    return text
      ? { text }
      : { text: null, reason: 'PDF scanné ou illisible automatiquement : copiez le texte manuellement.' };
  }
  if (file.type.startsWith('image/')) {
    return { text: null, reason: 'Image détectée : collez le texte transcrit pour l’analyser.' };
  }
  return { text: null, reason: 'Format non lisible automatiquement (TXT, DOCX, PDF texte).' };
}

export async function extractTextFromStoredAttachment(path: string): Promise<{ text: string | null; reason?: string }> {
  try {
    const url = await createSchoolFileUrl(path);
    if (!url || !isSafeMediaUrl(url)) return { text: null, reason: 'Fichier joint inaccessible.' };
    const response = await fetch(url);
    if (!response.ok) return { text: null, reason: 'Téléchargement du fichier impossible.' };
    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > MAX_EXTRACT_BYTES) {
      return { text: null, reason: 'Fichier trop volumineux (8 Mo max).' };
    }
    const blob = await response.blob();
    if (blob.size > MAX_EXTRACT_BYTES) {
      return { text: null, reason: 'Fichier trop volumineux (8 Mo max).' };
    }
    const cleanName = path.split('/').pop()?.split('?')[0] ?? 'document';
    const file = new File([blob], cleanName, { type: blob.type });
    return await extractTextFromFile(file);
  } catch {
    return { text: null, reason: 'Lecture du fichier bloquée par le serveur de stockage.' };
  }
}
