/* eslint-disable no-console */
type Fields = Record<string, unknown>;

function emit(level: string, message: string, fields?: Fields): void {
  const line = JSON.stringify({ ts: Date.now(), level, message, ...(fields ?? {}) });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const logger = {
  info: (message: string, fields?: Fields) => emit("info", message, fields),
  warn: (message: string, fields?: Fields) => emit("warn", message, fields),
  error: (message: string, fields?: Fields) => emit("error", message, fields),
  debug: (message: string, fields?: Fields) => {
    if (process.env.NODE_ENV !== "production") emit("debug", message, fields);
  },
};
