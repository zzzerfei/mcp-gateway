/**
 * DESIGN.md → Tailwind @theme generator.
 *
 * DESIGN.md is the single source of truth for design tokens; this script projects
 * its YAML front matter into the `@theme` block of apps/web/src/styles.css.
 *
 * Two modes:
 *   --write   rewrite the @theme block from DESIGN.md
 *   --check   exit 1 if the block is stale (used by CI and test:all)
 *
 * Why a generator rather than "remember to update both": two hand-written copies
 * of the same token drift silently. Nothing type-checks a hex value, so the only
 * way the mismatch surfaces is a designer noticing the wrong blue in production.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DESIGN_MD = resolve(ROOT, "DESIGN.md");
const STYLES_CSS = resolve(ROOT, "apps/web/src/styles.css");

const BEGIN = "  /* >>> generated from DESIGN.md — run `pnpm tokens` after editing it */";
const END = "  /* <<< end generated */";
const VALUES_BEGIN = "/* >>> generated theme values from DESIGN.md — do not edit by hand */";
const VALUES_END = "/* <<< end generated theme values */";

/** A leaf token: dotted path plus its literal value. */
type Token = { path: string[]; value: string };

/**
 * Minimal YAML reader for the front matter shape design-system produces:
 * nested maps, scalar leaves, `{ inline: maps }`, quoted or bare values.
 * Comments and blank lines are skipped.
 *
 * A real YAML parser would be a dependency for one file with a known shape;
 * this stays in-repo so the build has no extra install. It deliberately throws
 * on anything it does not recognise rather than guessing.
 */
function parseFrontMatter(md: string): Token[] {
  const match = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) throw new Error("DESIGN.md has no YAML front matter");

  const tokens: Token[] = [];
  // Stack of open maps: indent column → key path at that level.
  const stack: { indent: number; key: string }[] = [];

  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, ""); // strip trailing comment
    if (!line.trim() || line.trim().startsWith("#")) continue;

    const indent = line.length - line.trimStart().length;
    const body = line.trim();
    const colon = body.indexOf(":");
    if (colon === -1) throw new Error(`Cannot parse DESIGN.md line: ${rawLine}`);

    const key = body
      .slice(0, colon)
      .trim()
      .replace(/^["']|["']$/g, "");
    const rest = body.slice(colon + 1).trim();

    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();

    if (!rest) {
      stack.push({ indent, key });
      continue;
    }

    const path = [...stack.map((s) => s.key), key];

    if (rest.startsWith("{")) {
      // Inline map: { 1: "#fff", 6: "#eee" }
      const inner = rest.replace(/^\{|\}$/g, "");
      for (const pair of inner.split(",")) {
        if (!pair.trim()) continue;
        const at = pair.indexOf(":");
        if (at === -1) throw new Error(`Cannot parse inline map in: ${rawLine}`);
        const k = pair
          .slice(0, at)
          .trim()
          .replace(/^["']|["']$/g, "");
        const v = pair
          .slice(at + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
        tokens.push({ path: [...path, k], value: v });
      }
      continue;
    }

    tokens.push({ path, value: rest.replace(/^["']|["']$/g, "") });
  }

  return tokens;
}

/**
 * Tailwind 4 derives utilities from the token namespace, so the prefix decides
 * which utilities exist: `--color-*` yields bg-/text-/border-, `--spacing-*`
 * yields p-/m-/gap-, `--radius-*` yields rounded-. Sections we do not map
 * (typography, components) stay documentation-only — they describe how to
 * combine utilities, not new ones to generate.
 */
const NAMESPACES: Record<string, string> = {
  colors: "color",
  spacing: "spacing",
  rounded: "radius",
};

/**
 * Colour tokens carry two values — `{ light: "#…", dark: "#…" }` — so the front
 * matter parser hands us leaves like `colors.primary.6.light`. They must NOT
 * become two utilities (`bg-primary-6-light`, `bg-primary-6-dark`): components
 * would then hardcode the theme at every call site, which is precisely the
 * hardcoding ADR 0002 set out to remove.
 *
 * Instead one utility name is emitted, pointing at an indirection variable:
 *
 *   @theme { --color-primary-6: var(--tk-primary-6); }
 *   :root         { --tk-primary-6: #12874F; }   // light
 *   :root.dark    { --tk-primary-6: #3DD68C; }   // dark wins by cascade
 *
 * So `bg-primary-6` resolves to whichever value the active theme installed.
 */
type Split = { theme: string[]; light: string[]; dark: string[] };

function toThemeLines(tokens: Token[]): Split {
  const theme: string[] = [];
  const light: string[] = [];
  const dark: string[] = [];
  const seen = new Set<string>();

  for (const { path, value } of tokens) {
    const namespace = NAMESPACES[path[0]];
    if (!namespace) continue; // typography / components / name / version …

    // A component token referencing another token ("colors.primary.6") is an
    // alias for documentation, not a new CSS variable — skip it.
    if (/^(colors|spacing|rounded)\./.test(value)) continue;

    const tail = path[path.length - 1];
    const isThemed = tail === "light" || tail === "dark";
    const name = (isThemed ? path.slice(1, -1) : path.slice(1)).join("-").toLowerCase();
    if (!name) continue;

    if (!isThemed) {
      theme.push(`  --${namespace}-${name}: ${value};`);
      continue;
    }

    // Declare the utility once, on first sight of either half of the pair.
    if (!seen.has(name)) {
      seen.add(name);
      theme.push(`  --${namespace}-${name}: var(--tk-${name});`);
    }
    (tail === "light" ? light : dark).push(`  --tk-${name}: ${value};`);
  }

  if (!theme.length) throw new Error("DESIGN.md produced no tokens — check its front matter");

  // A slot with only one half declared would silently inherit in the other
  // theme — no error, just the wrong colour. Catch it here instead.
  const lightNames = new Set(light.map((l) => l.slice(0, l.indexOf(":"))));
  const darkNames = new Set(dark.map((l) => l.slice(0, l.indexOf(":"))));
  const lopsided = [...lightNames]
    .filter((n) => !darkNames.has(n))
    .concat([...darkNames].filter((n) => !lightNames.has(n)));
  if (lopsided.length) {
    throw new Error(
      `DESIGN.md colour slots missing a light/dark counterpart: ${lopsided
        .map((n) => n.trim().replace(/^--tk-/, ""))
        .join(", ")}`,
    );
  }

  return { theme, light, dark };
}

function buildBlock(tokens: Token[]): string {
  return [BEGIN, ...toThemeLines(tokens).theme, END].join("\n");
}

/**
 * The light/dark value pairs live OUTSIDE `@theme`, in their own generated
 * region, because they are ordinary custom properties resolved by the cascade
 * rather than Tailwind token declarations.
 */
function buildValuesBlock(tokens: Token[]): string {
  const { light, dark } = toThemeLines(tokens);
  if (!light.length) return "";
  return [
    VALUES_BEGIN,
    ":root {",
    ...light,
    "}",
    "",
    "/* `.dark` on <html> outranks :root, so an explicit choice beats the system",
    "   preference in both directions. The class is set by a blocking inline",
    "   script before first paint to avoid a flash — see ADR 0002. */",
    ":root.dark {",
    ...dark,
    "}",
    VALUES_END,
  ].join("\n");
}

/** Replace the generated region in styles.css, inserting it if absent. */
function splice(css: string, block: string): string {
  const begin = css.indexOf(BEGIN);
  const end = css.indexOf(END);

  if (begin !== -1 && end !== -1) {
    return css.slice(0, begin) + block + css.slice(end + END.length);
  }

  const theme = css.indexOf("@theme {");
  if (theme === -1) throw new Error("styles.css has no @theme block to write into");
  const insertAt = theme + "@theme {".length;
  return `${css.slice(0, insertAt)}\n${block}${css.slice(insertAt)}`;
}

/**
 * Same idea for the light/dark values region, but it sits after the closing
 * brace of `@theme` rather than inside it.
 */
function spliceValues(css: string, block: string): string {
  if (!block) return css;

  const begin = css.indexOf(VALUES_BEGIN);
  const end = css.indexOf(VALUES_END);
  if (begin !== -1 && end !== -1) {
    return css.slice(0, begin) + block + css.slice(end + VALUES_END.length);
  }

  // First run: place it immediately after the @theme block closes.
  const themeStart = css.indexOf("@theme {");
  if (themeStart === -1) throw new Error("styles.css has no @theme block");
  const close = css.indexOf("\n}", themeStart);
  if (close === -1) throw new Error("styles.css @theme block is not closed");
  const at = close + 2;
  return `${css.slice(0, at)}\n\n${block}${css.slice(at)}`;
}

function main(): void {
  const mode = process.argv.includes("--write")
    ? "write"
    : process.argv.includes("--check")
      ? "check"
      : null;

  if (!mode) {
    console.error("usage: design-tokens.ts --write | --check");
    process.exit(2);
  }

  let md: string;
  try {
    md = readFileSync(DESIGN_MD, "utf8");
  } catch {
    // No DESIGN.md yet is a valid state for the template itself: the example
    // app styles its Basics with hand-written @theme tokens. Only once a
    // project runs design-system does this file become the source of truth.
    console.log("DESIGN.md not found — nothing to generate (skipping).");
    return;
  }

  const css = readFileSync(STYLES_CSS, "utf8");
  const tokens = parseFrontMatter(md);
  const next = spliceValues(splice(css, buildBlock(tokens)), buildValuesBlock(tokens));

  if (mode === "check") {
    if (next !== css) {
      console.error(
        "styles.css @theme is out of sync with DESIGN.md.\nRun `pnpm tokens` and commit the result.",
      );
      process.exit(1);
    }
    console.log("@theme is in sync with DESIGN.md.");
    return;
  }

  if (next === css) {
    console.log("@theme already up to date.");
    return;
  }
  writeFileSync(STYLES_CSS, next);
  console.log(`Wrote @theme tokens from DESIGN.md to ${STYLES_CSS}.`);
}

main();
