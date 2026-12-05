// Redaction happens BEFORE the audit row is written, never at query time: the
// audit database would otherwise become the largest PII leak in the system.
const EMAIL = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IDCARD = /(?<!\d)\d{17}[\dXx](?!\d)/g;
const BANKCARD = /(?<!\d)\d{16,19}(?!\d)/g;
const PHONE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;

function mask(match: string): string {
  if (match.length <= 7) return "*".repeat(match.length);
  return `${match.slice(0, 3)}****${match.slice(-4)}`;
}

function redactString(input: string): { value: string; redacted: boolean } {
  let value = input.replace(EMAIL, (_full, first: string) => `${first}***@${_full.split("@")[1]}`);
  let redacted = value !== input;
  for (const pattern of [IDCARD, BANKCARD, PHONE]) {
    const next = value.replace(pattern, (match) => mask(match));
    if (next !== value) redacted = true;
    value = next;
  }
  return { value, redacted };
}

export interface RedactResult<T = unknown> {
  value: T;
  redacted: boolean;
}

/** Recursively scan JSON-like values; never mutate the caller's object. */
export function redactValue<T>(value: T): RedactResult<T> {
  if (typeof value === "string") {
    const result = redactString(value);
    return { value: result.value as T, redacted: result.redacted };
  }
  if (Array.isArray(value)) {
    const items = value.map((item) => redactValue(item));
    return {
      value: items.map((item) => item.value) as T,
      redacted: items.some((item) => item.redacted),
    };
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([key, item]) => [key, redactValue(item)] as const);
    return {
      value: Object.fromEntries(entries.map(([key, item]) => [key, item.value])) as T,
      redacted: entries.some(([, item]) => item.redacted),
    };
  }
  return { value, redacted: false };
}
