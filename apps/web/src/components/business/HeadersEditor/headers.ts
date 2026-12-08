// Row model + validation adapter for the headers editor.
//
// The rules themselves live in @app/shared (`validateUpstreamHeaders`), which
// the API also enforces — sharing the function is what stops the form and the
// 400 response from disagreeing (AC-21). This file only adapts the editor's
// row array to that function's Record shape and maps the issues back to rows.
//
// The Record shape cannot carry two identical keys (HTTP can, JSON cannot), so
// exact duplicates are detected here before the record is built; case-different
// duplicates survive as distinct object keys and are caught by the shared
// validator.

import { validateUpstreamHeaders } from "@app/shared";

export interface HeaderRow {
  /** Stable React key; survives reordering and deletion. */
  id: string;
  name: string;
  value: string;
}

export type HeaderRowField = "name" | "value";

export interface HeaderValidationResult {
  /** Only rows with issues appear; fields not affected are absent. */
  rowErrors: Map<string, Partial<Record<HeaderRowField, string>>>;
  /** Whole-map limits (count / total bytes), shown once above the rows. */
  sectionErrors: string[];
  /** Non-blank rows, i.e. what a submission would send. */
  headerCount: number;
}

function addRowError(
  errors: Map<string, Partial<Record<HeaderRowField, string>>>,
  id: string,
  field: HeaderRowField,
  message: string,
) {
  const current = errors.get(id) ?? {};
  // Keep the first message per field: the UI shows one line per input, and
  // duplicating "reserved + duplicate" there would just push the layout around.
  if (!current[field]) current[field] = message;
  errors.set(id, current);
}

export function validateHeaderRows(rows: readonly HeaderRow[]): HeaderValidationResult {
  const rowErrors = new Map<string, Partial<Record<HeaderRowField, string>>>();
  const sectionErrors: string[] = [];
  const record: Record<string, string> = {};
  const exactNames = new Set<string>();

  for (const row of rows) {
    // A freshly added empty row is a prompt, not a validation failure.
    if (row.name === "" && row.value === "") continue;
    if (row.name === "") {
      addRowError(rowErrors, row.id, "name", "请输入 header 名");
      continue;
    }
    if (exactNames.has(row.name)) {
      addRowError(rowErrors, row.id, "name", "header 名重复");
      continue;
    }
    exactNames.add(row.name);
    record[row.name] = row.value;
  }

  const validation = validateUpstreamHeaders(record);
  if (!validation.ok) {
    for (const issue of validation.issues) {
      if (issue.key === "") {
        sectionErrors.push(issue.message);
        continue;
      }
      const row = rows.find((candidate) => candidate.name === issue.key);
      if (!row) continue;
      addRowError(
        rowErrors,
        row.id,
        issue.message.includes("值") ? "value" : "name",
        issue.message,
      );
    }
  }

  return { rowErrors, sectionErrors, headerCount: Object.keys(record).length };
}

/**
 * What the form submits. Blank rows are prompts; exact duplicates keep the
 * first occurrence (the same row validation marks as valid).
 */
export function headerRowsToRecord(rows: readonly HeaderRow[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const row of rows) {
    if (row.name === "") continue;
    if (!(row.name in record)) record[row.name] = row.value;
  }
  return record;
}
