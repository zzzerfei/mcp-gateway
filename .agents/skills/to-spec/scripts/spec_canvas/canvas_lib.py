"""Excalidraw element helpers for laying a spec out on the live canvas.

Ids are DETERMINISTIC: `<prefix>_<name>_<hash6>`. Re-running a section rewrites the same
ids in place, so a later push never deletes an earlier batch (excalidraw-diagram skill:
"Never regenerate ids for elements you already pushed").

Text widths are an estimate (mono-ish, `cols * fontSize * CW`); always run the renderer
with `--measure` before pushing — it measures with the real font.
"""
import hashlib
import json
import unicodedata

C = {
    "title": "#1e40af", "sub": "#3b82f6", "body": "#64748b", "ink": "#374151",
    "line": "#1e3a5f",
    "blue": ("#dbeafe", "#1e40af"), "primary": ("#3b82f6", "#1e3a5f"),
    "orange": ("#fed7aa", "#c2410c"), "green": ("#a7f3d0", "#047857"),
    "red": ("#fee2e2", "#dc2626"), "yellow": ("#fef3c7", "#b45309"),
    "purple": ("#ddd6fe", "#6d28d9"), "slate": ("#f1f5f9", "#64748b"),
    "code": ("#1e293b", "#1e293b"),
}
CW = 0.58  # em per column; --measure has the final word
LH = 1.25


class Builder:
    """Collects one section's elements; `commit` merges them into a pulled canvas file."""

    def __init__(self, prefix: str):
        self.prefix = prefix
        self.els: list[dict] = []

    # ── ids & sizes ──
    def eid(self, name: str) -> str:
        h = hashlib.sha1(f"{self.prefix}/{name}".encode()).hexdigest()[:6]
        return f"{self.prefix}_{name}_{h}"

    @staticmethod
    def cols(s: str) -> int:
        return sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in s)

    def size(self, t: str, fs: float) -> tuple[float, float]:
        lines = t.split("\n")
        return max(self.cols(l) for l in lines) * fs * CW + 6, len(lines) * fs * LH

    # ── primitives ──
    def _base(self, kind, name, x, y, w, h, stroke, bg="transparent", **kw):
        seed = int(hashlib.sha1(f"{self.prefix}/{name}".encode()).hexdigest()[:7], 16)
        e = {
            "id": self.eid(name), "type": kind, "x": x, "y": y, "width": w, "height": h,
            "angle": 0, "strokeColor": stroke, "backgroundColor": bg, "fillStyle": "solid",
            "strokeWidth": kw.pop("sw", 2), "strokeStyle": kw.pop("dash", "solid"),
            "roughness": 0, "opacity": 100, "groupIds": [], "frameId": None,
            "roundness": kw.pop("roundness", None), "seed": seed, "version": 1,
            "versionNonce": seed + 1, "isDeleted": False, "boundElements": None,
            "updated": 1, "link": None, "locked": False,
        }
        e.update(kw)
        self.els.append(e)
        return e

    def text(self, name, x, y, t, fs=16, color=None):
        w, h = self.size(t, fs)
        return self._base("text", name, x, y, w, h, color or C["ink"], sw=1, text=t,
                          originalText=t, fontSize=fs, fontFamily=3, textAlign="left",
                          verticalAlign="top", containerId=None, autoResize=True, lineHeight=LH)

    def rect(self, name, x, y, w, h, color="blue", sw=2, fill=None, stroke=None):
        bg, st = C[color]
        return self._base("rectangle", name, x, y, w, h, stroke or st, fill or bg, sw=sw,
                          roundness={"type": 3})

    def box(self, name, x, y, w, h, t, color="blue", fs=15):
        """A rectangle with bound, centred text (badges, chips)."""
        r = self.rect(name, x, y, w, h, color)
        tw, th = self.size(t, fs)
        tcol = "#ffffff" if color in ("primary", "code") else C["ink"]
        te = self._base("text", name + "_t", x + (w - tw) / 2, y + (h - th) / 2, tw, th, tcol,
                        sw=1, text=t, originalText=t, fontSize=fs, fontFamily=3,
                        textAlign="center", verticalAlign="middle", containerId=r["id"],
                        autoResize=True, lineHeight=LH)
        r["boundElements"] = [{"type": "text", "id": te["id"]}]
        return r

    def line(self, name, x, y, pts, color=None, sw=1):
        xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
        return self._base("line", name, x, y, max(xs) - min(xs), max(ys) - min(ys),
                          color or C["line"], sw=sw, points=pts, lastCommittedPoint=None,
                          startBinding=None, endBinding=None, startArrowhead=None,
                          endArrowhead=None)

    def send_to_back_of(self, el: dict, first_name: str):
        """Move `el` (just appended) right before element `first_name`, so a card sits
        under the contents that were drawn before it was sized."""
        self.els.remove(el)
        i = next(k for k, e in enumerate(self.els) if e["id"] == self.eid(first_name))
        self.els.insert(i, el)

    # ── merge into the pulled file ──
    def commit(self, canvas_path: str) -> int:
        d = json.load(open(canvas_path))
        mine = {e["id"] for e in self.els}
        keep = [e for e in d["elements"] if e["id"] not in mine]
        # New elements go on top: valid fractional keys after the current maximum
        # (an invalid `index` breaks every drawing tool on the canvas).
        b62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
        top = max((e.get("index") or "a0") for e in keep) if keep else "a0"
        for i, e in enumerate(self.els):
            e["index"] = top + "V" + b62[i // 61] + b62[1 + i % 61]
        d["elements"] = keep + self.els
        json.dump(d, open(canvas_path, "w"), ensure_ascii=False)
        return len(self.els)
