// Talks to the HomeFix server.
// On a phone, set EXPO_PUBLIC_API_URL to your computer's address (e.g. http://192.168.1.20:4000).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

let disabledListener: (() => void) | null = null;

/** Called when an admin disabled the logged-in account (the app then logs out). */
export function onAccountDisabled(listener: (() => void) | null) {
  disabledListener = listener;
}

/** An error from the server, with its code (e.g. "EMAIL_TAKEN"). */
export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  // Files are sent as FormData (the browser/phone sets the right headers itself).
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...(isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      body: isForm ? (options.body as FormData) : options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError('NETWORK_ERROR', 0);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (data.error === 'ACCOUNT_DISABLED' && options.token) disabledListener?.();
    throw new ApiError(data.error ?? 'SERVER_ERROR', response.status);
  }
  return data as T;
}
