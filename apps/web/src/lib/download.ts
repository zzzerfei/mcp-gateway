// Trigger a browser download for content we already fetched.
//
// Kept in lib/ rather than inline in a connector: the Blob/anchor dance is the
// same for every future export, and an inline copy is the kind of code that
// silently misses URL.revokeObjectURL and leaks the blob.
export function downloadText(
  filename: string,
  text: string,
  type = "text/csv;charset=utf-8",
): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // The click is synchronous; revoking immediately after is safe and avoids
  // holding the whole CSV in memory for the life of the tab.
  URL.revokeObjectURL(url);
}
