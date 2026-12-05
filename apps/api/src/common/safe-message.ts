// Errors returned to a model must not carry internal IPs, SQL fragments, file
// paths, stacks or credentials. The raw error stays in the audit row only.
const SECRET = /(Bearer\s+)\S+|(api[_-]?key|token|password|secret)\s*[:=]\s*\S+/gi;
const SQL = /\b(select|insert|update|delete)\s+.{0,80}\b(from|into|where)\b/gi;
const IPV4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const PATH = /(?:\/[\w.-]+){2,}/g;

export function safeMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "unknown error");
  return raw
    .replace(/at\s+.+:\d+:\d+/g, "")
    .replace(SECRET, "$1[REDACTED]")
    .replace(SQL, "[SQL]")
    .replace(IPV4, "[IP]")
    .replace(PATH, "[PATH]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

export function rawErrorMessage(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}\n${err.stack ?? ""}`.slice(0, 4000);
  return String(err).slice(0, 4000);
}
