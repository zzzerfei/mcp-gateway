# Excalidraw Diagram Skill (CanvasAgents fork)

Draws on the user's **live CanvasAgents canvas**. Forked from
[coleam00/excalidraw-diagram-skill](https://github.com/coleam00/excalidraw-diagram-skill)
— the design methodology is upstream's; what changed is where the elements go.

## What this fork changes

Upstream writes a fresh `.excalidraw` file. This fork reads and writes the canvas
the user is looking at, via the `canvas-agents` CLI:

```bash
canvas-agents pull    # live canvas → .canvasagents/<canvasId>.excalidraw
# read it, render it, edit it
canvas-agents push    # three-way merge back into the live canvas
```

Three rules follow from that, all enforced in `SKILL.md`:

1. **Pull before editing.** The user's own sketches are context, and their
   coordinates determine where new work can go.
2. **New element ids need a random suffix** (`trigger_rect_k3f9a2`). The user may
   be drawing concurrently; a bare `trigger_rect` can collide with an element they
   just made, and `push` rejects collisions.
3. **Push or it didn't happen.** Editing the file changes nothing on its own.

Concurrent edits are merged per element id. If both sides changed the same
element, the user's version wins and `push` says so.

See `docs/specs/2026-07-28-agent-canvas-writeback-design.md` for the transport
design (local HTTP port → daemon → D1 → WS push to the browser).

## Setup

**Required first**, from the CanvasAgents repo root:

```bash
npm run install:agent-tools
```

Every canvas runs its tmux with cwd set to *its own project's* workdir, and
Claude Code only finds skills under `<cwd>/.claude/skills/` or
`~/.claude/skills/`. So a skill living only in this repo is invisible to a canvas
whose project is somewhere else, and the bare `canvas-agents` command this skill
tells the agent to run is not on PATH at all. That script fixes both by
symlinking the CLI into `~/.local/bin` and this skill into `~/.claude/skills`.

Symlinks, not copies — `SKILL.md` and the CLI stay version-controlled here, and
an edit takes effect everywhere immediately. Re-run it after moving or
re-cloning the repo.

## Render pipeline

Lets you see your own output before pushing:

```bash
cd .agents/skills/excalidraw-diagram/references
uv sync
uv run playwright install chromium
```

Run the two commands **one at a time** — two concurrent `playwright install`
runs deadlock on `~/Library/Caches/ms-playwright/__dirlock` and both exit 0
having installed nothing. If that happens, `rm -rf` that lock and rerun.

`render_template.html` pins `@excalidraw/excalidraw@0.18.0` on purpose; see the
comment there. The unpinned upstream URL now resolves to a version whose
sub-imports 404, which makes every render time out after 30s with no hint as to
why.

Then, from any pulled file:

```bash
cd .agents/skills/excalidraw-diagram/references
uv run python render_excalidraw.py <abs-path>/.canvasagents/<canvasId>.excalidraw
```

The PNG lands next to the source file. Because the pulled file is the *whole*
canvas, the render shows your diagram alongside the user's drawings — which is
what you want when checking overlap and scale.

## Customize colors

Edit `references/color-palette.md`. Everything else is universal design
methodology.

## File structure

```
excalidraw-diagram/
  SKILL.md                  # canvas loop + design methodology
  references/
    color-palette.md        # brand colors (edit to customize)
    element-templates.md    # JSON templates per element type
    json-schema.md          # Excalidraw JSON reference
    render_excalidraw.py    # render .excalidraw → PNG
    render_template.html    # browser template for rendering
    pyproject.toml          # python deps (playwright)
```
