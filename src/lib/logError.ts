// Error messages from the database and the request parser can repeat what people typed
// (names, emails, health details). Log only what identifies the fault, never the message.
const SAFE_FIELDS = ['code', 'type', 'constraint', 'table', 'column', 'routine', 'status'] as const;

export function describeError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 4; depth++) {
    if (typeof current !== 'object') {
      parts.push(`non-error thrown (${typeof current})`);
      break;
    }
    const e = current as Record<string, unknown> & { stack?: string; cause?: unknown };
    const fields = SAFE_FIELDS.filter((f) => ['string', 'number'].includes(typeof e[f]))
      .map((f) => `${f}=${String(e[f])}`);
    const frames = String(e.stack ?? '')
      .split('\n')
      .filter((line) => /^\s+at .+:\d+:\d+\)?$/.test(line))
      .slice(0, 6);
    parts.push([`${(e as object).constructor?.name ?? 'Error'} ${fields.join(' ')}`.trim(), ...frames].join('\n'));
    current = e.cause;
  }
  return parts.join('\ncaused by: ');
}

export function logError(context: string, error: unknown): void {
  console.error(context, describeError(error));
}
