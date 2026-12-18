export class ApiRequestError extends Error {
  status: number;
  code: string;
  details: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function formatErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) {
    return err.message;
  }
  if (err instanceof Error) {
    if (err.message === 'Failed to fetch' || err.name === 'TypeError') {
      return 'Unable to reach the PAYMIND AI backend server. Please verify the server is running.';
    }
    return err.message || 'An unexpected error occurred.';
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return 'An unexpected error occurred. Please try again.';
}

export function extractFieldErrors(err: unknown): Record<string, string> {
  if (err instanceof ApiRequestError && err.details && typeof err.details === 'object') {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(err.details)) {
      if (typeof v === 'string') {
        out[k] = v;
      }
    }
    return out;
  }
  return {};
}
