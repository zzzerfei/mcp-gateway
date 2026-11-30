# -*- coding: utf-8 -*-
"""Programmatic geometry checks for wireframe canvases.

Why this module exists: you cannot audit a 3000-element wireframe by looking at a
rendered PNG. At the zoom level where the whole canvas fits on screen, a text run
overflowing its frame by 40px is a few pixels of ink -- invisible. These checks
are the ground truth; the render is only for judging composition.

Three checks, matching the three ways a generated wireframe actually breaks:

    band_overlap()  -- two scenes/modules colliding vertically (bad row math)
    text_overlap()  -- two labels inside one screen printed on top of each other
    out_of_frame()  -- content spilling outside the page frame that owns it

THE OWNERSHIP RULE (read before touching out_of_frame):

    An element belongs to the frame whose ID PREFIX it shares. Never infer
    ownership from coordinates.

Coordinate-based ownership ("this element's box is inside that frame's box") is
catastrophically wrong for a storyboard laid out in vertical scene rows. Scene S3
sits directly below scene S2's frame in x-range, so a naive containment test
assigns every S3 element to S2's frame, reports the entire scene as "out of
bounds", and invites you to "fix" it by squashing a correct scene into oblivion.
Prefixes are unambiguous and free -- use them.

Usage:
    python3 check.py <canvas.excalidraw> [--prefix k3] [--frame-suffix _fr]

Or as a library:
    from check import load_elements, band_overlap, text_overlap, out_of_frame
"""
import json
import re
import sys
from collections import defaultdict


# ---------- loading ----------

def load_elements(path, prefix=None):
    """Read a canvas file and return live (non-deleted) elements.

    `prefix` narrows to one scene/module -- checks run faster and, more
    importantly, report findings you can actually act on.
    """
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)
    els = [e for e in doc.get("elements", []) if not e.get("isDeleted")]
    if prefix:
        els = [e for e in els if top_prefix(e) == prefix]
    return els


def top_prefix(el, depth=1):
    """Ownership key: the first `depth` underscore-separated id segments.

    Ids look like `k3p2nav_t_a1b2c3`. depth=1 -> "k3p2nav" is usually too fine
    for scene grouping and too coarse for screen grouping, so callers pass an
    explicit `key_fn` when they need something else.
    """
    return "_".join(str(el.get("id", "")).split("_")[:depth])


def scene_key(el, n=2):
    """Scene id = leading run of letters+digits before the first descriptor.

    For `k3p2nav_t_a1b2c3` this yields "k3" with n=2. Adjust n to your naming
    scheme; the checks only require that the key be *derived from the id*.
    """
    head = str(el.get("id", "")).split("_")[0]
    return head[:n]


def screen_key(el):
    """Ownership key at SCREEN granularity, e.g. "k2_p1".

    Assumes the naming convention this skill's generators use:

        <scene>_<screen><descriptor>_<random>       k2_p1nav_suefj0
        <scene>_<screen>_<descriptor>_<random>      k2_p1_ttl_izh7rt
        <scene>_<screen>_<random>                   k2_p1_8rnnk8      (the frame)

    So: segment 0 is the scene, and the screen token is the leading
    <letters><digits> run of segment 1 -- whatever descriptor is glued after it
    is ignored.

    The screen token is deliberately NOT hardcoded to `p<N>`. Hand-authored
    canvases label screens after the option they belong to (`a1`, `b3`, `c2`),
    and a `p`-only pattern silently returns None for those -- which the checks
    treat as un-ownable and skip, so real defects go unreported. Matching any
    letter prefix costs nothing and fails closed instead of open.

    Returns None when the id does not match. None means "I cannot tell who owns
    this", which callers must treat as un-checkable rather than as a group.
    """
    segs = str(el.get("id", "")).split("_")
    if len(segs) < 2:
        return None
    m = re.match(r"^([a-zA-Z]+\d+)", segs[1])
    return f"{segs[0]}_{m.group(1)}" if m else None


def find_page_frames(els, min_height=400, stroke_width=2):
    """Heuristically identify page-frame rectangles.

    A page frame is what phone_frame()/desk_frame() draw: a tall white rectangle
    with the heavy INK border. Everything else in a wireframe is lighter,
    shorter, or unfilled. Returns a set of ids.

    If your generator differs, pass frame ids explicitly to out_of_frame().
    """
    return {e["id"] for e in els
            if e.get("type") == "rectangle"
            and e.get("strokeWidth") == stroke_width
            and e.get("backgroundColor") == "#ffffff"
            and e.get("height", 0) >= min_height}


def box(el):
    """Axis-aligned bounds. Excalidraw allows negative width/height on lines
    drawn right-to-left, so normalise before comparing."""
    x, y = el.get("x", 0), el.get("y", 0)
    w, h = el.get("width", 0), el.get("height", 0)
    return (min(x, x + w), min(y, y + h), max(x, x + w), max(y, y + h))


def bbox(els):
    """Union bounds of a group. Returns None for an empty group."""
    if not els:
        return None
    bs = [box(e) for e in els]
    return (min(b[0] for b in bs), min(b[1] for b in bs),
            max(b[2] for b in bs), max(b[3] for b in bs))


def _intersect(a, b, pad=0.0):
    """Do two boxes overlap by more than `pad` on BOTH axes?

    pad tolerates the sub-pixel touching that comes from stacking elements at
    exactly adjacent coordinates (a navbar's bottom edge == content's top edge).
    """
    return (a[0] < b[2] - pad and b[0] < a[2] - pad
            and a[1] < b[3] - pad and b[1] < a[3] - pad)


# ---------- check 1: vertical band collisions between modules ----------

def band_overlap(els, key_fn=scene_key, min_overlap=1.0):
    """Report module pairs whose y-ranges overlap.

    A storyboard is laid out as stacked horizontal rows, one per scene. Rows must
    not interleave vertically: if S3's band starts before S2's ends, the two
    scenes visually merge and the reader cannot tell where one story stops.

    Returns [(key_a, key_b, overlap_px, band_a, band_b)].
    """
    groups = defaultdict(list)
    for e in els:
        groups[key_fn(e)].append(e)
    bands = {}
    for k, g in groups.items():
        b = bbox(g)
        if b:
            bands[k] = (b[1], b[3])

    out = []
    keys = sorted(bands, key=lambda k: bands[k][0])
    for i, ka in enumerate(keys):
        for kb in keys[i + 1:]:
            a, b = bands[ka], bands[kb]
            ov = min(a[1], b[1]) - max(a[0], b[0])
            if ov > min_overlap:
                out.append((ka, kb, round(ov, 1), a, b))
    return out


# ---------- check 2: text-on-text collisions within a group ----------

def text_overlap(els, key_fn=None, pad=1.0, limit=None):
    """Report pairs of text elements that intersect.

    Scoped per group (default: whole input) because comparing every text element
    against every other on a 3000-element canvas is O(n^2) and mostly compares
    things that are 10000px apart. Pass a key_fn to scope per screen.

    Only text-vs-text: text over a rectangle is normal (that is a label in a
    box); text over text is always a defect.

    Returns [(id_a, id_b, overlap_w, overlap_h, text_a, text_b)].
    """
    texts = [e for e in els if e.get("type") == "text"]
    groups = defaultdict(list)
    for e in texts:
        groups[key_fn(e) if key_fn else "*"].append(e)

    out = []
    for g in groups.values():
        g.sort(key=lambda e: box(e)[1])
        for i, a in enumerate(g):
            ba = box(a)
            for b in g[i + 1:]:
                bb = box(b)
                # sorted by top edge: once a candidate starts below a's bottom,
                # every later one does too.
                if bb[1] >= ba[3] - pad:
                    break
                if _intersect(ba, bb, pad):
                    out.append((a.get("id"), b.get("id"),
                                round(min(ba[2], bb[2]) - max(ba[0], bb[0]), 1),
                                round(min(ba[3], bb[3]) - max(ba[1], bb[1]), 1),
                                str(a.get("text", ""))[:30],
                                str(b.get("text", ""))[:30]))
                if limit and len(out) >= limit:
                    return out
    return out


# ---------- check 3: content escaping its own page frame ----------

def out_of_frame(els, frame_ids, key_fn=None, pad=2.0, ignore_types=("arrow",)):
    """Report elements that stick out of the page frame they BELONG to.

    `frame_ids` is the set of element ids that are page frames (phone/desktop
    outlines). Ownership is resolved by key_fn(element) == key_fn(frame) -- i.e.
    by id prefix. An element whose key matches no frame is skipped, not blamed.

    Arrows are ignored by default: inter-screen connectors are *supposed* to
    start inside one frame and end in another.

    ANNOTATIONS ARE IDENTIFIED BY GEOMETRY, NOT BY NAME. A wireframe screen is
    routinely captioned above the frame and footnoted below it, and those
    annotations legitimately sit outside. Deciding which ones by matching id
    descriptors (`ttl`, `sub`, `lbl`, `tabn`, `rn`, …) is a losing game: the
    suffix vocabulary is open-ended, and every unlisted one becomes a false
    positive that trains you to ignore the report.

    The reliable rule: an element only participates in the check if its top edge
    STARTS INSIDE the frame's vertical span. Something that begins above the
    frame's top, or below its bottom, is an annotation about the screen rather
    than content of it -- there is nothing for it to overflow. What remains is
    the real defect: content that starts inside and then spills out.

    Returns [(element_id, frame_id, dx, dy)] where dx/dy are overflow amounts.
    """
    key_fn = key_fn or screen_key
    frames = {}
    for e in els:
        if e.get("id") in frame_ids:
            k = key_fn(e)
            # A frame whose key is None has an id our key_fn cannot parse. Never
            # register it: every other unparseable element would then "belong"
            # to it and get reported as escaping a frame it has nothing to do
            # with. Silence here is correct; a bogus owner is not.
            if k is not None:
                frames[k] = e

    out = []
    for e in els:
        if e.get("id") in frame_ids or e.get("type") in ignore_types:
            continue
        k = key_fn(e)
        if k is None:
            continue                      # unownable id -> cannot judge it
        fr = frames.get(k)
        if fr is None:
            continue                      # no owning frame -> not our business
        fb, eb = box(fr), box(e)
        # Annotation test: does this element START inside the frame vertically?
        # If not, it is a caption above / footnote below and has no obligation
        # to stay in bounds.
        if not (fb[1] - pad <= eb[1] <= fb[3] + pad):
            continue
        dx = max(fb[0] - eb[0], eb[2] - fb[2], 0)
        dy = max(fb[1] - eb[1], eb[3] - fb[3], 0)
        if dx > pad or dy > pad:
            out.append((e.get("id"), fr.get("id"), round(dx, 1), round(dy, 1)))
    return out


# ---------- report ----------

def report(path, prefix=None, key_fn=None):
    """Run all three checks and print a human-readable report.

    Returns the number of findings, so a caller can gate on it.
    """
    key_fn = key_fn or screen_key
    els = load_elements(path, prefix)
    print(f"[check] {path}"
          + (f"  prefix={prefix}" if prefix else "")
          + f"  elements={len(els)}")
    n = 0

    bands = band_overlap(els)
    print(f"\n-- band overlap ({len(bands)}) --")
    for ka, kb, ov, a, b in bands[:20]:
        print(f"  {ka} y[{a[0]:.0f},{a[1]:.0f}] X {kb} y[{b[0]:.0f},{b[1]:.0f}]"
              f"  overlap {ov}px")
    n += len(bands)

    tov = text_overlap(els, key_fn=key_fn, limit=200)
    print(f"\n-- text overlap ({len(tov)}) --")
    for a, b, w, h, ta, tb in tov[:20]:
        print(f"  {a} X {b}  {w}x{h}px  {ta!r} / {tb!r}")
    n += len(tov)

    fids = find_page_frames(els)
    owned = sum(1 for e in els if key_fn(e) is not None)
    oof = out_of_frame(els, fids, key_fn=key_fn)
    print(f"\n-- out of frame ({len(oof)}) --")
    print(f"   frames={len(fids)}  ownable elements={owned}/{len(els)}")
    if fids and not owned:
        print("   NOTE: no element ids match the expected <scene>_<pN>… scheme;"
              " pass a key_fn suited to your naming.")
    for eid, fid, dx, dy in oof[:20]:
        print(f"  {eid} escapes {fid} by dx={dx} dy={dy}")
    n += len(oof)

    print(f"\n[check] {n} finding(s)")
    return n


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    path = argv[1]
    prefix = None
    for i, a in enumerate(argv):
        if a == "--prefix" and i + 1 < len(argv):
            prefix = argv[i + 1]
    return 1 if report(path, prefix) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
