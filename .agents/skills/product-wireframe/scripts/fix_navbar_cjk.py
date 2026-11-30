# -*- coding: utf-8 -*-
"""Fix the 4 navbar right-labels that overflow their phone frame by 3.2px.

Cause: the original navbar() right-aligned by `len(text) * 7`, but CJK glyphs
render ~2x wider than that estimate, so "全部项目 ▾" (59.2px actual vs 42px
assumed) pushed past the frame's right edge. frame.py now uses the CJK-aware
_textw(); this aligns the 4 elements already on the canvas to that same rule.

Edits x only -- ids, width and every other field are untouched, so this is a
diff rather than a rebuild and no id is regenerated.

Usage:
    python3 fix_navbar_cjk.py <canvas.excalidraw>          # apply in place
    python3 fix_navbar_cjk.py <canvas.excalidraw> --dry    # report only
"""
import json
import sys

# id -> corrected x, computed as frame.x + MW(320) - 14 - _textw("全部项目 ▾", 11)
FIX = {
    "k2_p2n_r_siptdd": 790.8,
    "k2_p6n_r_n9dzzi": 2438.8,
    "k3_b3n_r_jxo4ib": 1202.8,
    "k4_a1n_r_8zg4um": 378.8,
}


def main(path, dry=False):
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)

    seen, changed = set(), 0
    for e in doc["elements"]:
        new_x = FIX.get(e.get("id"))
        if new_x is None:
            continue
        seen.add(e["id"])
        old_x = e["x"]
        if abs(old_x - new_x) < 0.05:
            print(f"  {e['id']}: already at {new_x}, skipped")
            continue
        print(f"  {e['id']}: x {old_x} -> {new_x}  ({new_x - old_x:+.1f})"
              f"  right edge {old_x + e['width']:.1f} -> {new_x + e['width']:.1f}")
        if not dry:
            e["x"] = new_x
        changed += 1

    missing = set(FIX) - seen
    if missing:
        # Fail loudly: a missing id means the canvas moved on and these
        # coordinates may no longer be right.
        print(f"\nERROR: {len(missing)} id(s) not found: {sorted(missing)}",
              file=sys.stderr)
        return 1

    if dry:
        print(f"\n[dry run] would change {changed} element(s)")
        return 0

    with open(path, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print(f"\nwrote {path} ({changed} element(s) changed)")
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], "--dry" in sys.argv))
