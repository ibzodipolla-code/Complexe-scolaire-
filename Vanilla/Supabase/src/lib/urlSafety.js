const SAFE_DATA_MEDIA_RE =
  /^data:(?:image\/(?:webp|jpeg|png|gif|bmp|avif)|audio\/(?:webm|mp4|mpeg|mp3|ogg|wav|x-wav|aac|x-m4a|opus)(?:; ?[a-zA-Z0-9._-]+=[a-zA-Z0-9.,_-]+){0,4}|video\/(?:mp4|webm|ogg|quicktime|x-m4v)(?:; ?[a-zA-Z0-9._-]+=[a-zA-Z0-9.,_-]+){0,4}|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(String(value ?? '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafeDataMediaUrl(value) {
  return SAFE_DATA_MEDIA_RE.test(String(value ?? '').trim());
}

export function isSafeMediaUrl(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (trimmed.startsWith('data:')) return isSafeDataMediaUrl(trimmed);
  return isSafeHttpUrl(trimmed);
}

export function sanitizeDownloadName(name, fallback = 'document') {
  const withoutControls = Array.from(name ?? '')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('');
  const cleaned = withoutControls.replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 120);
  return cleaned || fallback;
}
