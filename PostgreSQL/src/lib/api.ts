let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  if (authToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) {
    const payload = (await response.json()) as { error?: string } & T;
    if (!response.ok) {
      throw new ApiError(payload.error || `Erreur serveur (${response.status}).`, response.status);
    }
    return payload;
  }

  if (!response.ok) {
    throw new ApiError(`Erreur serveur (${response.status}).`, response.status);
  }
  return undefined as T;
}

export async function apiFetchBlob(path: string): Promise<{ blob: Blob; mimeType: string } | null> {
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const response = await fetch(path, { headers });
  if (!response.ok) return null;
  const blob = await response.blob();
  return {
    blob,
    mimeType: response.headers.get('content-type') || blob.type || 'application/octet-stream',
  };
}
