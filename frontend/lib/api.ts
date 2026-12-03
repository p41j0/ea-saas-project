const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

/**
 * HeadersInit bisa berupa Headers, array pasangan, atau objek.
 * Diseragamkan ke Record<string, string> supaya header default bisa digabung
 * tanpa kehilangan tipe.
 */
function toHeaderRecord(init?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!init) return out;
  if (init instanceof Headers) {
    init.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(init)) {
    for (const [key, value] of init) out[key] = value;
    return out;
  }
  return { ...init };
}

export async function apiRequest(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  // Autentikasi melalui cookie `token` (HttpOnly) yang dikirim otomatis
  // browser dengan `credentials: 'include'`. Tidak ada pembacaan
  // `document.cookie` di sisi klien dan tidak ada header Authorization.
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...toHeaderRecord(options.headers),
  };

  return fetch(`${API_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });
}

export async function get<T>(endpoint: string): Promise<T> {
  const res = await apiRequest(endpoint, { method: 'GET' });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function post<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await apiRequest(endpoint, {
    method: 'POST',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function put<T>(endpoint: string, body: unknown): Promise<T> {
  const res = await apiRequest(endpoint, {
    method: 'PUT',
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

export async function del<T>(endpoint: string): Promise<T> {
  const res = await apiRequest(endpoint, { method: 'DELETE' });
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}