export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code = '',
  ) {
    super(message);
  }
}
const KEY = 'kb:token';
export const store = {
  get<T>(k: string, d: T): T {
    try {
      const v = localStorage.getItem(k);
      return v ? (JSON.parse(v) as T) : d;
    } catch {
      return d;
    }
  },
  set(k: string, v: unknown) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* private mode or full: the site still works */
    }
  },
};
let token = store.get<string | null>(KEY, null);
export const hasToken = () => !!token;
export const setToken = (t: string | null) => {
  token = t;
  store.set(KEY, t);
};
let onExpired = () => {};
export const whenExpired = (f: () => void) => {
  onExpired = f;
};

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch('/api' + path, {
      method,
      signal: AbortSignal.timeout(15_000),
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0, 'OFFLINE');
  }
  const data = await r.json().catch(() => null);
  if (r.ok) return data as T;
  if (r.status === 401 && token && data?.code === 'LOGIN_NEEDED') {
    setToken(null);
    onExpired();
  }
  throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', r.status, data?.code);
}
