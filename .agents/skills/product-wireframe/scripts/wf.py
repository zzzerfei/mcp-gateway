# -*- coding: utf-8 -*-
"""Excalidraw element constructors for information-structure wireframes.

Wireframe discipline: near-monochrome greyscale, because a wireframe argues about
information structure, not about styling. Exactly two non-grey colors are allowed,
and both are *semantic* -- they encode state that is part of the information
architecture, so they survive the "no colors" rule:

    ACCENT  -> "this needs your attention"  (unread / blocked / destructive)
    ACTIVE  -> "this is where you are now"  (current focus / selection)

If you find yourself wanting a third color, you are styling, not wireframing.

Canvas path resolution, in priority order:
    1. explicit argument to load()/save()
    2. $WIREFRAME_CANVAS environment variable
    3. the single .excalidraw file under $PWD/.canvasagents/

Never hardcode a canvas path in this module -- the skill runs against whatever
canvas the current tmux session is bound to.
"""
import json
import os
import random
import string
import glob

# --- wireframe palette (deliberately near-monochrome) ---
INK = "#1e1e1e"        # primary text / strong outline (page frame border)
LINE = "#868e96"       # standard wireframe outline
FAINT = "#adb5bd"      # secondary outline, dividers
MUTE = "#868e96"       # annotation text
FILL_GREY = "#f1f3f5"  # inert surface (chrome: navbar, tabbar)
FILL_DARK = "#343a40"  # terminal surface
ACCENT = "#e03131"     # ONLY for unread / needs-attention / destructive
ACCENT_FILL = "#ffe3e3"
ACTIVE = "#1971c2"     # ONLY for "currently focused" state
ACTIVE_FILL = "#d0ebff"

# Excalidraw needs a stable-ish integer `seed` per element; a shared counter keeps
# them distinct without the cost of a PRNG call per element. Start high so these
# never collide with the low seeds Excalidraw itself mints for hand-drawn shapes.
_seed = [200000]


def _b(eid, etype, x, y, w, h, sc=LINE, bg="transparent", sw=1, ss="solid", rd=None):
    """Base element with every field Excalidraw's schema requires."""
    _seed[0] += 13
    return {
        "id": eid, "type": etype, "x": float(x), "y": float(y),
        "width": float(w), "height": float(h), "angle": 0,
        "strokeColor": sc, "backgroundColor": bg, "fillStyle": "solid",
        "strokeWidth": sw, "strokeStyle": ss,
        # roughness 0 = crisp CAD-like edges. A wireframe claims to be a spec,
        # so the hand-drawn look (roughness 1) sends the wrong signal.
        "roughness": 0, "opacity": 100,
        "groupIds": [], "frameId": None, "index": None, "roundness": rd,
        "seed": _seed[0], "version": 1, "versionNonce": _seed[0],
        "isDeleted": False, "boundElements": [], "updated": 1786067646363,
        "link": None, "locked": False,
    }


def sfx():
    """6 random alphanumerics -- the collision-proof id suffix.

    WARNING: ids minted here must be generated ONCE. Re-running a generator
    after a successful push mints fresh suffixes and silently deletes the
    previously pushed batch. See SKILL.md "id 复用".
    """
    return "".join(random.choices(string.ascii_lowercase + string.digits, k=6))


def rect(name, x, y, w, h, sc=LINE, bg="transparent", sw=1, ss="solid", round_=True):
    return _b(f"{name}_{sfx()}", "rectangle", x, y, w, h, sc, bg, sw, ss,
              {"type": 3} if round_ else None)


def _textw(s, size):
    """Estimate rendered text width.

    Excalidraw does not reflow text for us, so a wrong width clips or overlaps.
    CJK codepoints (>= U+2E80) render full-width at ~1.02x the font size; Latin
    averages ~0.56x. Measure the widest line, not the whole string.
    """
    return max(sum(1.02 if ord(c) > 0x2E80 else 0.56 for c in ln)
               for ln in s.split("\n")) * size


def txt(name, x, y, s, size=13, color=INK, align="left", font=5):
    """Free-floating text. font=5 is Excalidraw's Nunito (UI copy); use font=8
    (monospace) for terminal output so column alignment survives."""
    e = _b(f"{name}_{sfx()}", "text", x, y, _textw(s, size) + 2,
           len(s.split("\n")) * size * 1.25, sc=color)
    e.update({"text": s, "originalText": s, "fontSize": size, "fontFamily": font,
              "textAlign": align, "verticalAlign": "top", "containerId": None,
              "autoResize": True, "lineHeight": 1.25})
    return e


def ctxt(name, s, cx, y, size=13, color=INK, font=5):
    """Text horizontally centred on cx. Excalidraw's textAlign only centres
    within the element box, so we shift x by half the measured width."""
    e = txt(name, 0, y, s, size, color, "center", font)
    e["x"] = cx - e["width"] / 2
    return e


def line(name, x, y, pts, sc=FAINT, sw=1, ss="solid"):
    """Polyline. `pts` are offsets relative to (x, y)."""
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    e = _b(f"{name}_{sfx()}", "line", x, y,
           max(xs) - min(xs), max(ys) - min(ys), sc, sw=sw, ss=ss)
    e.update({"points": [[float(a), float(b)] for a, b in pts],
              "lastCommittedPoint": None,
              "startBinding": None, "endBinding": None,
              "startArrowhead": None, "endArrowhead": None})
    return e


def arrow(name, x, y, pts, sc=MUTE, sw=1, ss="solid"):
    """Unbound arrow. Deliberately not bound to elements: binding makes
    Excalidraw re-route the arrow when a screen moves, which scrambles a
    hand-placed storyboard layout."""
    e = line(name, x, y, pts, sc, sw, ss)
    e["type"] = "arrow"
    e["endArrowhead"] = "arrow"
    return e


def dot(name, cx, cy, r=5, sc=ACCENT, bg=ACCENT):
    """Small filled circle centred on (cx, cy) -- unread badge, status marker."""
    return _b(f"{name}_{sfx()}", "ellipse", cx - r, cy - r, r * 2, r * 2, sc, bg)


# --- canvas io ---

def resolve_path(path=None):
    """Resolve the target .excalidraw file. See module docstring for order."""
    if path:
        return path
    env = os.environ.get("WIREFRAME_CANVAS")
    if env:
        return env
    found = sorted(glob.glob(os.path.join(os.getcwd(), ".canvasagents", "*.excalidraw")))
    if len(found) == 1:
        return found[0]
    if not found:
        raise RuntimeError(
            "No canvas found. Run `canvas-agents pull` first, or set "
            "$WIREFRAME_CANVAS to the .excalidraw path.")
    raise RuntimeError(
        f"Ambiguous canvas ({len(found)} files under .canvasagents/). "
        "Set $WIREFRAME_CANVAS to pick one.")


def load(path=None):
    with open(resolve_path(path), encoding="utf-8") as f:
        return json.load(f)


def save(doc, path=None):
    with open(resolve_path(path), "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)


def add(doc, els):
    doc["elements"].extend(els)
    return doc


def snapshot(els, path):
    """Persist the exact element list just written, so a later fix can reuse
    these ids instead of minting new ones. Do this after every phase."""
    with open(path, "w", encoding="utf-8") as f:
        json.dump(els, f, ensure_ascii=False, indent=1)
    return path
