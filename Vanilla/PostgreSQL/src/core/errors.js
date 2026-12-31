export function extractFriendlyError(err, fallback = 'Une erreur est survenue.') {
  if (!err) return fallback;
  if (typeof err === 'string') {
    if (err.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(err);
        if (parsed && typeof parsed.error === 'string' && parsed.error) return parsed.error;
      } catch {
        /* ignore */
      }
    }
    return err || fallback;
  }
  if (err instanceof Error) return err.message || fallback;
  return fallback;
}
