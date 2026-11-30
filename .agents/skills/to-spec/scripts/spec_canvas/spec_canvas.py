"""Lay the mechanical parts of a spec out as canvas elements, straight from the spec md.

    python3 spec_canvas.py <spec.md> <pulled.excalidraw> <section> --at X,Y [--prefix P]

<section> is one of:
  table    验收一览：one band per `###` under 「## 验收标准」; left = the user stories the
           band's ACs cover (from 〔覆盖 US-x〕), middle = each AC in full, right = test-kind
           chips + the AC's 「怎么验」 in full.
  bots     e2e:bot 用例：one card per **BOT-n** under 「### e2e:bot 用例」, with its
           前置 / 步骤 / 预期 / 截图 lines in full.
  batches  开发批次：one card per **批次 n：…** paragraph under 「### 工单…」, with
           Goal and 验收标准 in full.

These three are generated, not hand-written, so the canvas never drifts from the md:
re-run after editing the spec and the same element ids are rewritten in place. The
summary sections (总览、问题与方案、实现要点、不在范围内) are composed by the agent with
canvas_lib.Builder directly.

Prints the section's bottom-right corner, so the next section can be placed below it.
Run the renderer with --measure before pushing.
"""
import argparse
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from canvas_lib import CW, C, Builder  # noqa: E402

NOSTART = set("，。、；：）」』》】〕！？,.;:)]%")
NOEND = set("〔（「『《【(")


# ── markdown ──
def wide(ch):
    return unicodedata.east_asian_width(ch) in "WF"


def join(parts):
    out = ""
    for p in parts:
        p = p.strip()
        if not p:
            continue
        if out and not (wide(out[-1]) or wide(p[0])):
            out += " "
        out += p
    return out


def inline(s):
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    return s.replace("**", "").replace("`", "").strip()


def parse(md):
    """{section title: [blocks]}; blocks are ("h3", text) / ("para", text) /
    ("list", [[level, marker, text], ...])."""
    secs, cur, lines, i = {}, None, md.split("\n"), 0
    while i < len(lines):
        l = lines[i]
        if l.startswith("## "):
            cur = []; secs[l[3:].strip()] = cur; i += 1; continue
        if cur is None:
            i += 1; continue
        if l.startswith("### "):
            cur.append(("h3", l[4:].strip())); i += 1; continue
        m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", l)
        if m:
            items = []
            while i < len(lines):
                m = re.match(r"^(\s*)([-*]|\d+\.)\s+(.*)$", lines[i])
                if m:
                    items.append([len(m.group(1)) // 2, m.group(2), m.group(3)]); i += 1; continue
                if lines[i].startswith("  ") and lines[i].strip() and items:
                    items[-1][2] = join([items[-1][2], lines[i]]); i += 1; continue
                break
            cur.append(("list", items)); continue
        if l.strip() and not l.startswith(("|", ">", "#")):
            p = [l.strip()]; i += 1
            while i < len(lines) and lines[i].strip() and not re.match(r"^(#|>|\||\s*([-*]|\d+\.)\s)", lines[i]):
                p.append(lines[i].strip()); i += 1
            cur.append(("para", join(p))); continue
        i += 1
    return secs


def section(secs, prefix):
    """The `##` section whose title starts with `prefix` (titles may carry a suffix)."""
    for k, v in secs.items():
        if k.startswith(prefix):
            return v
    raise SystemExit(f"spec has no 「## {prefix}」 section")


def wrap(s, width, fs):
    budget = int((width - 8) / (fs * CW))
    out = []
    for para in s.split("\n"):
        toks = re.findall(r"[A-Za-z0-9_\-./~<>=:@#*+'\"{}()\[\]|$!?&%^]+|\s+|.", para)
        cur, n = "", 0
        for t in toks:
            w = Builder.cols(t)
            if t.isspace():
                if n + 1 > budget:
                    out.append(cur.rstrip()); cur, n = "", 0
                elif cur:
                    cur += " "; n += 1
                continue
            if n + w > budget and cur:
                if t[0] in NOSTART and n + w <= budget + 2:
                    cur += t; n += w; continue
                carry = ""
                while cur and cur[-1] in NOEND:
                    carry = cur[-1] + carry; cur = cur[:-1]
                out.append(cur.rstrip()); cur, n = carry, Builder.cols(carry)
            while w > budget:
                cut, k = "", 0
                for ch in t:
                    if k + Builder.cols(ch) > budget:
                        break
                    cut += ch; k += Builder.cols(ch)
                out.append(cut); t = t[len(cut):]; w = Builder.cols(t)
            cur += t; n += w
        out.append(cur.rstrip())
    return "\n".join(out)


def wtext(b, name, x, y, s, width, fs=15, color=None):
    return b.text(name, x, y, wrap(s, width, fs), fs, color)["height"]


# ── section: 验收一览 ──
CHIP_KINDS = [("纯函数测试", "纯函数", "blue"), ("组件测试", "组件", "purple"),
              ("后台测试", "后台", "yellow"), ("人工走查", "人工", "slate")]


def chips(how):
    out = []
    for kw, lab, color in CHIP_KINDS:
        if kw in how and (lab, color) not in out:
            out.append((lab, color))
    out += [(b, "orange") for b in dict.fromkeys(re.findall(r"BOT-\d+", how))]
    return out


def acceptance_table(secs, b, X, Y):
    stories = {}
    for kind, val in section(secs, "用户故事"):
        if kind == "list":
            for _, _, body in val:
                m = re.match(r"\*\*US-(\d+)\*\*\s*(.*)", body)
                if m:
                    stories[int(m.group(1))] = inline(m.group(2))
    bands, cur = [], None
    for kind, val in section(secs, "验收标准"):
        if kind == "h3":
            cur = [inline(val), []]; bands.append(cur)
        elif kind == "list":
            if cur is None:
                cur = ["验收标准", []]; bands.append(cur)
            ac = None
            for _, _, body in val:
                m = re.match(r"\*\*AC-((?:UI-)?\d+)\*\*\s*(.*)", body)
                if m:
                    ac = [m.group(1), inline(m.group(2)), ""]; cur[1].append(ac)
                elif ac and body.startswith("**怎么验**"):
                    ac[2] = inline(body).replace("怎么验：", "", 1)
    bands = [bd for bd in bands if bd[1]]
    if not bands:
        raise SystemExit("no **AC-n** items under 「## 验收标准」")

    UW, AXo, AW, KXo, KW = 540, 580, 780, 1400, 580
    b.text("tbl_title", X, Y, "验收一览：用户故事 → 验收标准 → 怎么验", 28, C["title"])
    b.text("tbl_sub", X, Y + 45, "每一行是一个主题；左边是用户想要什么，中间是判得出过 / 不过的标准"
           "（〔〕里是它覆盖的用户故事），右边是靠什么测试证明", 16, C["body"])
    lx = X
    for key, lab, color in [("pure", "纯函数测试", "blue"), ("comp", "组件测试（story）", "purple"),
                            ("back", "后台测试", "yellow"), ("bot", "真实页面 BOT-n", "orange"),
                            ("human", "人工走查", "slate")]:
        w = max(110, int(b.size(lab, 14)[0]) + 24)
        b.box(f"tbl_lg_{key}", lx, Y + 85, w, 34, lab, color, 14); lx += w + 14
    hy = Y + 150
    for nm, xx, t in [("h_us", X, "用户故事"), ("h_ac", X + AXo, "验收标准"), ("h_how", X + KXo, "怎么验")]:
        b.text(f"tbl_{nm}", xx, hy, t, 18, C["sub"])
    y = hy + 40
    for bi, (name, acs) in enumerate(bands):
        top = y
        b.text(f"tbl_band{bi}_n", X, y + 8, name, 20, C["title"])
        covered = []
        for _, text, _ in acs:
            for n in re.findall(r"US-(\d+)", text):
                if int(n) in stories and int(n) not in covered:
                    covered.append(int(n))
        uy = y + 44
        for u in sorted(covered):
            b.box(f"tbl_usb{bi}_{u}", X, uy, 70, 24, f"US-{u}", "blue", 13)
            h = wtext(b, f"tbl_us{bi}_{u}", X + 80, uy + 2, stories[u], UW - 80)
            uy += max(h, 24) + 8
        ay = y + 8
        for key, text, how in acs:
            k = key.replace("-", "")
            hh = wtext(b, f"tbl_ac{k}_t", X + AXo + 96, ay + 12, text, AW - 110)
            kx = X + KXo
            for j, (lab, color) in enumerate(chips(how)):
                w = int(b.size(lab, 13)[0]) + 18
                b.box(f"tbl_k{k}_{j}", kx, ay + 8, w, 28, lab, color, 13); kx += w + 8
            hw = wtext(b, f"tbl_how{k}", X + KXo, ay + 44, how or "（没写怎么验）", KW, 14, C["body"])
            H = max(hh + 24, hw + 52, 52)
            card = b.rect(f"tbl_ac{k}", X + AXo, ay, AW, H, "blue", sw=1)
            b.send_to_back_of(card, f"tbl_ac{k}_t")
            b.box(f"tbl_acb{k}", X + AXo + 12, ay + 10, 74, 26, f"AC-{key}", "primary",
                  13 if key.isdigit() else 11)
            b.line(f"tbl_sep{k}", X + KXo - 20, ay + 6, [[0, 0], [0, H - 12]], C["body"])
            ay += H + 12
        bottom = max(uy, ay) + 12
        band = b.rect(f"tbl_band{bi}", X - 20, top - 6, KXo + KW + 40, bottom - top + 6,
                      "slate", sw=1, fill="#f8fafc")
        b.send_to_back_of(band, f"tbl_band{bi}_n")
        y = bottom + 24
    return X + KXo + KW + 20, y


# ── section: BOT cards ──
def bot_cards(secs, b, X, Y, width=1250):
    blocks = section(secs, "测试决策")
    try:
        start = next(i for i, (k, v) in enumerate(blocks) if k == "h3" and "e2e:bot" in v)
    except StopIteration:
        raise SystemExit("no 「### e2e:bot 用例」 under 「## 测试决策」")
    b.text("bot_title", X, Y, "e2e:bot：在真实页面上逐条验收", 28, C["title"])
    y = Y + 50
    for kind, val in blocks[start + 1:]:
        if kind == "h3":
            break
        if kind == "para":
            y += wtext(b, f"bot_pre{y}", X, y, inline(val), width, 15, C["body"]) + 14
        if kind != "list":
            continue
        i = 0
        while i < len(val):
            m = re.match(r"\*\*BOT-(\d+)\*\*\s*(.*)", val[i][2])
            if not m:
                i += 1; continue
            n, head, kids, j = m.group(1), inline(m.group(2)), [], i + 1
            while j < len(val) and val[j][0] > val[i][0]:
                kids.append(inline(val[j][2])); j += 1
            first = f"bot{n}_head"
            b.box(f"bot{n}_badge", X + 14, y + 14, 92, 28, f"BOT-{n}", "orange", 15)
            iy = y + 14 + max(wtext(b, first, X + 118, y + 17, head, width - 132), 28) + 10
            for k, kid in enumerate(kids):
                lab = re.match(r"^(前置|步骤|预期|截图)：(.*)$", kid)
                tag, rest = (lab.group(1), lab.group(2)) if lab else ("", kid)
                if tag == "步骤":
                    rest = re.sub(r"[；;：:]\s*(\d+\.)", r"\n\1", rest)
                if tag:
                    b.box(f"bot{n}_k{k}_tag", X + 14, iy, 70, 26, tag, "slate", 14)
                h = wtext(b, f"bot{n}_k{k}", X + 96, iy + 2, rest, width - 110, 15)
                iy += max(h, 26) + 8
            card = b.rect(f"bot{n}_card", X, y, width, iy - y + 8, "orange", sw=1, fill="#fff7ed")
            b.send_to_back_of(card, f"bot{n}_badge")
            y = iy + 20
            i = j
    return X + width, y


# ── section: 开发批次 ──
def batch_cards(secs, b, X, Y, width=1250):
    blocks = section(secs, "涉及层与路径")
    try:
        start = next(i for i, (k, v) in enumerate(blocks) if k == "h3" and v.startswith("工单"))
    except StopIteration:
        raise SystemExit("no 「### 工单…」 under 「## 涉及层与路径」")
    b.text("bat_title", X, Y, "开发批次", 28, C["title"])
    y, n = Y + 50, 0
    title = None
    for kind, val in blocks[start + 1:]:
        if kind == "h3":
            break
        if kind == "para":
            m = re.match(r"^\*\*(批次[^*]+)\*\*\s*$", val)
            if m:
                title = inline(m.group(1))
            else:
                y += wtext(b, f"bat_pre{n}_{y}", X, y, inline(val), width, 15, C["body"]) + 14
            continue
        if kind != "list" or not title:
            continue
        n += 1
        first = f"bat{n}_title"
        b.text(first, X + 16, y + 14, title, 20, C["title"])
        iy = y + 52
        for k, (_, _, body) in enumerate(val):
            body = inline(body)
            lab = re.match(r"^(Goal|输入|验收标准|交接物)：(.*)$", body)
            tag, rest = (lab.group(1), lab.group(2)) if lab else ("", body)
            if tag not in ("Goal", "验收标准", "交接物", ""):
                continue  # 输入 is for the engineer, not for review
            if tag:
                b.box(f"bat{n}_k{k}_tag", X + 16, iy, 84, 26, tag, "purple", 14)
            h = wtext(b, f"bat{n}_k{k}", X + 112, iy + 2, rest, width - 128, 15)
            iy += max(h, 26) + 8
        card = b.rect(f"bat{n}_card", X, y, width, iy - y + 8, "purple", sw=1, fill="#f5f3ff")
        b.send_to_back_of(card, first)
        y = iy + 20
        title = None
    if n == 0:
        raise SystemExit("no **批次 n：…** paragraphs under 「### 工单…」")
    return X + width, y


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("spec"); ap.add_argument("canvas")
    ap.add_argument("section", choices=["table", "bots", "batches"])
    ap.add_argument("--at", required=True, help="x,y of the section's top-left corner")
    ap.add_argument("--prefix", help="id prefix (default: derived from the spec file name)")
    a = ap.parse_args()
    x, y = (float(v) for v in a.at.split(","))
    prefix = a.prefix or "spec" + re.sub(r"[^0-9a-z]", "", Path(a.spec).stem.lower())[:16]
    secs = parse(Path(a.spec).read_text())
    b = Builder(prefix)
    right, bottom = {"table": acceptance_table, "bots": bot_cards, "batches": batch_cards}[a.section](secs, b, x, y)
    n = b.commit(a.canvas)
    print(f"{a.section}: {n} elements, prefix {prefix}, right {right:.0f}, bottom {bottom:.0f}")


if __name__ == "__main__":
    main()
