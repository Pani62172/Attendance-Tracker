export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }

  if (typeof err === 'object' && err !== null && 'message' in err) {
    const record = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    if (typeof record.message === 'string' && record.message.trim()) {
      const extra = [record.details, record.hint]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .join(' — ');
      return extra ? `${record.message} (${extra})` : record.message;
    }
  }

  return fallback;
}

export function toError(err: unknown, fallback: string): Error {
  return new Error(getErrorMessage(err, fallback));
}
