# -*- coding: utf-8 -*-
"""Complete page-frame primitives -- every screen gets its real structural layers.

This module exists to enforce one hard rule: a wireframe screen is never a list
of words inside a border. Every mobile screen must render

    status bar -> nav bar -> content area -> bottom tab bar or function-key bar

and every desktop screen must render its top bar and side rail. Building screens
out of these primitives makes that structure automatic rather than a thing you
remember to draw.

Each builder returns (elements, next_y) or just elements, so screens compose
top-down without hand-computing offsets:

    els, y = phone_frame("s2p1", x, y0, "队列", "跨项目统一入口")
    nav, y = navbar("s2p1nav", x, y, "待处理", right="全部项目")
    tabs, content_bottom = tabbar("s2p1tab", x, y0 + MH, active=0)

Sizes are phone-realistic on purpose (320x640 ~= a 2x-scaled iPhone SE viewport):
big enough that real copy fits at a legible font size, small enough that six
screens fit side by side in one scene row.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# Re-exported wholesale so `from frame import *` gives callers the element
# constructors and the palette too -- a screen always needs both, and importing
# from two modules just to draw one arrow is friction that invites hardcoding.
from wf import (  # noqa: E402,F401
    rect, txt, ctxt, line, arrow, dot, sfx, _textw,
    load, save, add, snapshot, resolve_path,
    INK, LINE, FAINT, MUTE, FILL_GREY, FILL_DARK,
    ACCENT, ACCENT_FILL, ACTIVE, ACTIVE_FILL,
)

# ---- H5 geometry ----
MW, MH = 320, 640
STATUS_H = 22      # iOS status bar
NAV_H = 46         # nav bar (44pt + hairline)
TAB_H = 52         # bottom tab bar (49pt + home indicator margin)
KEY_H = 52         # terminal function-key bar, same height so screens align


def phone_frame(nm, x, y, title=None, sub=None):
    """Phone outline + status bar. Returns (elements, content_top).

    title/sub are the *annotation* above the frame (e.g. "② 待处理队列"), not
    in-screen copy -- they label the screen for the reader of the wireframe.
    """
    o = [rect(nm, x, y, MW, MH, INK, "#ffffff", 2)]
    if title:
        o += [txt(nm + "_ttl", x, y - 34, title, 12.5, INK)]
    if sub:
        o += [txt(nm + "_sub", x, y - 17, sub, 10, MUTE)]
    # status bar: cheap, but its absence is what makes a screen look like a list
    o += [rect(nm + "_st", x, y, MW, STATUS_H, FAINT, "#ffffff", 1, round_=False)]
    o += [txt(nm + "_stl", x + 12, y + 5, "9:41", 9.5, INK)]
    o += [txt(nm + "_str", x + MW - 52, y + 5, "▮▮▮ ⚡", 9, INK)]
    return o, y + STATUS_H


def navbar(nm, x, y, title, back=False, right=None, sub=None):
    """Nav bar. Returns (elements, next_y).

    `sub` shifts the title up and adds a second line -- use it for context that
    would otherwise need its own row (e.g. "队列 1/5").
    """
    o = [rect(nm, x, y, MW, NAV_H, FAINT, FILL_GREY, 1, round_=False)]
    tx = x + 14
    if back:
        o += [txt(nm + "_b", x + 12, y + 14, "←", 15, INK)]
        tx = x + 36
    o += [txt(nm + "_t", tx, y + (8 if sub else 15), title, 12.5, INK)]
    if sub:
        o += [txt(nm + "_s", tx, y + 26, sub, 9.5, MUTE)]
    if right:
        # Right-align using the real width estimator, not len()*const: a CJK
        # label is ~2x as wide per character, so a character-count estimate
        # silently overflows the frame edge.
        o += [txt(nm + "_r", x + MW - 14 - _textw(right, 11), y + 15, right, 11,
                  ACTIVE)]
    return o, y + NAV_H


def tabbar(nm, x, y_bottom, labels=("待处理", "项目", "我的"), active=0, badge=True):
    """Bottom tab bar. y_bottom = the phone frame's bottom edge.

    Returns (elements, y) where y is the top of the bar -- i.e. the bottom of the
    usable content area, so callers can size content against it.
    """
    y = y_bottom - TAB_H
    o = [rect(nm, x, y, MW, TAB_H, FAINT, FILL_GREY, 1, round_=False)]
    n = len(labels)
    slot = MW / n
    for i, l in enumerate(labels):
        cx = x + slot * (i + 0.5)
        o += [ctxt(f"{nm}_i{i}", "▣" if i == active else "▢", cx, y + 8, 12,
                   ACTIVE if i == active else MUTE)]
        o += [ctxt(f"{nm}_t{i}", l, cx, y + 26, 10, ACTIVE if i == active else MUTE)]
        if i == 0 and badge:
            o += [dot(f"{nm}_d", cx + 20, y + 10, 4)]
    return o, y


# Default key set for a terminal-style function bar. (glyph, label, is_accent).
# Accent = the two keys used every single interaction; they earn the highlight.
DEFAULT_KEYS = [("＋", "新建", False), ("⤵", "粘贴", True), ("⏎", "回车", True),
                ("✎", "改名", False), ("✕", "关闭", False)]


def keybar(nm, x, y_bottom, keys=None, dark=True, destructive="关闭"):
    """Terminal function-key bar -- the mobile stand-in for a physical keyboard.

    Occupies the same slot and height as tabbar() so a screen that swaps one for
    the other keeps its content area geometry.
    """
    keys = keys or DEFAULT_KEYS
    y = y_bottom - KEY_H
    o = [rect(nm, x, y, MW, KEY_H, "#495057" if dark else FAINT,
              FILL_DARK if dark else "#ffffff", 1, round_=False)]
    n = len(keys)
    gap = 3
    w = (MW - 16 - gap * (n - 1)) / n
    kx = x + 8
    for i, (g, l, acc) in enumerate(keys):
        fill = "#1864ab" if acc else (FILL_DARK if dark else "#ffffff")
        stroke = ACTIVE if acc else (ACCENT if l == destructive else "#868e96")
        o += [rect(f"{nm}_k{i}", kx, y + 5, w, 42, stroke, fill)]
        c = "#ffffff" if acc else (ACCENT if l == destructive else "#ced4da")
        o += [ctxt(f"{nm}_g{i}", g, kx + w / 2, y + 10, 13, c)]
        o += [ctxt(f"{nm}_l{i}", l, kx + w / 2, y + 29, 9, c)]
        kx += w + gap
    return o


def queue_row(nm, x, y, primary, secondary, msg, state, unread=0, active=False,
              h=62, states=None):
    """One row of a work queue / inbox list.

    state drives the dot color and the status line: the row must say *why* it is
    waiting, otherwise the list is just names. Override `states` to relabel.
    """
    states = states or {"wait": ("等待你输入", ACCENT),
                        "run": ("运行中", "#f08c00"),
                        "done": ("已完成", "#2f9e44")}
    label, col = states[state]
    o = [rect(nm, x + 10, y, MW - 20, h, ACTIVE if active else FAINT,
              ACTIVE_FILL if active else "#ffffff", 2 if active else 1)]
    o += [dot(nm + "_d", x + 26, y + 16, 4, col, col)]
    o += [txt(nm + "_p", x + 38, y + 8, f"{primary} › {secondary}", 11, INK)]
    o += [txt(nm + "_m", x + 38, y + 26, msg, 9.5, MUTE)]
    o += [txt(nm + "_l", x + 38, y + 43, label, 9.5, col)]
    if unread:
        o += [rect(nm + "_b", x + MW - 44, y + 8, 22, 15, ACCENT, ACCENT_FILL),
              ctxt(nm + "_bt", str(unread), x + MW - 33, y + 10, 10, ACCENT)]
    return o


def term_block(nm, x, y, w, h, lines, chips=None, handle=False, label=None):
    """Terminal surface (dark).

    chips  = [(name, is_active, has_unread)] -- the parallel-window switcher.
    handle = draw a drag grabber, i.e. this panel is a resizable sheet.

    Line prefixes are colored so terminal output reads as output rather than as
    body copy:
        ●  needs attention    ◐  in progress    ✓  success
        $ ❯  shell prompt     ─  rule
    """
    o = [rect(nm, x, y, w, h, INK, FILL_DARK, 1, round_=False)]
    ty = y + 8
    if handle:
        o += [line(nm + "_h", x + w / 2 - 20, y + 7, [[0, 0], [40, 0]], "#868e96", 3)]
        ty = y + 20
    if label:
        o += [txt(nm + "_lb", x + 12, ty, label, 9.5, "#ced4da", font=8)]
        ty += 18
    if chips:
        cx = x + 10
        for i, (n, act, ub) in enumerate(chips):
            cw = 30 + len(n) * 6
            o += [rect(f"{nm}_c{i}", cx, ty, cw, 22, ACTIVE if act else "#868e96",
                       "#1864ab" if act else FILL_DARK)]
            o += [ctxt(f"{nm}_ct{i}", n, cx + cw / 2, ty + 5, 9.5,
                       "#ffffff" if act else "#ced4da")]
            if ub:
                o += [dot(f"{nm}_cd{i}", cx + cw - 4, ty + 2, 3.5)]
            cx += cw + 6
        ty += 30
    for j, l in enumerate(lines):
        if not l:
            ty += 16          # blank line = paragraph break in terminal output
            continue
        c = "#ced4da"
        if l.startswith("●"):
            c = "#ffa8a8"
        elif l.startswith("◐"):
            c = "#ffd8a8"
        elif l.startswith("✓"):
            c = "#8ce99a"
        elif l.startswith(("$", "❯")):
            c = "#e9ecef"
        elif l.startswith("─"):
            c = "#495057"
        o += [txt(f"{nm}_l{j}", x + 12, ty, l, 9.5, c, font=8)]
        ty += 17              # 9.5px mono at 1.25 line-height, rounded up
    return o


def canvas_block(nm, x, y, w, h, mode="empty", label=None, selection=None):
    """Document/canvas surface (light). mode: empty / content / selected.

    `selected` shows the selection-plus-action state, which is the only way a
    wireframe can argue that "select here, act there" happens on one screen.
    selection = (line1, line2, action_label).
    """
    o = [rect(nm, x, y, w, h, FAINT, "#ffffff", 1, round_=False)]
    if label:
        o += [txt(nm + "_lb", x + 12, y + 8, label, 9.5, MUTE)]
    if mode == "empty":
        o += [ctxt(nm + "_e", "（空白画布）", x + w / 2, y + h / 2 - 8, 10, FAINT)]
    elif mode == "content":
        o += [rect(nm + "_s1", x + 18, y + 28, 90, 44, FAINT, FILL_GREY)]
        o += [rect(nm + "_s2", x + 122, y + 28, 70, 44, FAINT, FILL_GREY)]
        o += [line(nm + "_s3", x + 18, y + 86, [[0, 0], [150, 0]], FAINT)]
    elif mode == "selected":
        l1, l2, act = selection or ("选中的内容", "第二行", "⤵ 投喂到终端")
        o += [rect(nm + "_sel", x + 18, y + 26, 130, 52, ACTIVE, ACTIVE_FILL, 2,
                   ss="dashed")]
        o += [txt(nm + "_st", x + 28, y + 34, l1, 10, ACTIVE)]
        o += [txt(nm + "_st2", x + 28, y + 52, l2, 10, ACTIVE)]
        o += [rect(nm + "_s2", x + 162, y + 26, 70, 40, FAINT, FILL_GREY)]
        o += [rect(nm + "_fd", x + 18, y + 88, 116, 26, ACTIVE, ACTIVE_FILL, 2)]
        o += [txt(nm + "_fdt", x + 28, y + 94, act, 9.5, ACTIVE)]
    return o


def banner(nm, x, y, w, title, sub, kind="error"):
    """In-screen banner for degraded/error/info states. Width-aware so it can sit
    in either a phone (w=MW) or a desktop column."""
    col = {"error": ACCENT, "warn": "#f08c00", "info": ACTIVE}[kind]
    fill = {"error": ACCENT_FILL, "warn": "#fff4e6", "info": ACTIVE_FILL}[kind]
    o = [rect(nm, x + 10, y, w - 20, 44, col, fill, 2)]
    o += [txt(nm + "_t", x + 22, y + 7, title, 10.5, col)]
    o += [txt(nm + "_s", x + 22, y + 24, sub, 9, MUTE)]
    return o


# ---- desktop geometry ----
# 900x520 is not a real viewport -- it is a 1440x900 window at readable wireframe
# scale, sized so one desktop screen occupies about the width of three phones.
DW_, DH_ = 900, 520
DTOP_H = 40
DSB_W = 220


def desk_frame(nm, x, y, title=None, sub=None, product="CanvasAgents",
               search="⌘K 跳到任意任务", status="本机已连接"):
    """Desktop outline + top bar. Returns (elements, content_top).

    The top bar carries the three things a desktop shell always owes the user:
    identity (product), a global jump (search), and connection state.
    """
    o = [rect(nm, x, y, DW_, DH_, INK, "#ffffff", 2)]
    if title:
        o += [txt(nm + "_ttl", x, y - 34, title, 12.5, INK)]
    if sub:
        o += [txt(nm + "_sub", x, y - 17, sub, 10, MUTE)]
    o += [rect(nm + "_tp", x, y, DW_, DTOP_H, FAINT, FILL_GREY, 1, round_=False)]
    o += [txt(nm + "_lg", x + 12, y + 13, product, 11, INK)]
    o += [rect(nm + "_sr", x + 120, y + 7, 190, 25, FAINT, "#ffffff")]
    o += [txt(nm + "_srt", x + 130, y + 14, search, 9.5, MUTE)]
    o += [dot(nm + "_dm", x + DW_ - 130, y + 20, 3.5, "#2f9e44", "#2f9e44")]
    o += [txt(nm + "_dmt", x + DW_ - 120, y + 13, status, 9.5, MUTE)]
    o += [txt(nm + "_set", x + DW_ - 46, y + 13, "⚙", 12, MUTE)]
    return o, y + DTOP_H
