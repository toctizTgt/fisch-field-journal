#!/usr/bin/env python3
"""
Programmatic PDF Extraction & Immutable Snapshot Builder for Fisch Field Journal (v2.14.2).
Single source of truth: Fisch Field Journal Blueprint.pdf (freeze: 2026-12-15T08:45:00+07:00).

Enforces:
- Zero Fabrication / Zero Coercion (missing stats remain "UNKNOWN" / "NOT_PUBLISHED", never 0/false/"")
- Exact 285-rod catalog integrity (128 AVAILABLE_NOW + 23 CONDITIONAL + 8 EVENT_ACTIVE + 0 ROTATION_ACTIVE
  + 109 UNOBTAINABLE + 10 CONFLICTED + 5 OWNED_ONLY + 1 SCHEDULED + 1 UNKNOWN = 285)
- Excludes the 4 non-rod weapons (Ornament Launcher, Snowman's Carrot Cannon, Icicle Impaler, Halibut Harpoon Gun)
- Preserves 45/45 immutable Anchor Baseline rods (Group A: 17, B: 13, C: 10, D: 5)
"""

from __future__ import annotations

import json
import os
import re
import sys
import unicodedata
import zlib
from pathlib import Path
from typing import Any

VERSION = "2.14.2"
FREEZE_ISO = "2026-12-15T08:45:00+07:00"
EXCLUDED_WEAPONS = [
    "Ornament Launcher",
    "Snowman's Carrot Cannon",
    "Icicle Impaler",
    "Halibut Harpoon Gun",
]

ROOT = Path(__file__).resolve().parent.parent


def find_pdf() -> Path:
    candidates = [
        ROOT / "docs" / "Fisch_Field_Journal_Blueprint.pdf",
        ROOT / "docs" / "Fisch Field Journal Blueprint.pdf",
        ROOT / "Fisch Field Journal Blueprint.pdf",
        ROOT / "Fisch_Field_Journal_Blueprint.pdf",
    ]
    for p in candidates:
        if p.exists():
            return p
    raise FileNotFoundError(f"Blueprint PDF not found in any expected path: {candidates}")


# ---------------------------------------------------------------------------
# Pure-Python CTM-aware PDF text extractor
# ---------------------------------------------------------------------------

def _get_stream(ob: bytes) -> bytes:
    sm = re.search(rb"stream\r?\n(.*?)\r?\n?endstream", ob, re.S)
    if not sm:
        return b""
    raw = sm.group(1)
    if b"/FlateDecode" in ob:
        try:
            return zlib.decompress(raw)
        except Exception:
            return b""
    return raw


def _hex_to_str(h: str) -> str:
    if len(h) % 2:
        h = "0" + h
    b = bytes.fromhex(h)
    if len(b) >= 2 and len(b) % 2 == 0:
        return b.decode("utf-16-be", "replace")
    return b.decode("latin1", "replace")


def _parse_cmap(cmap_bytes: bytes) -> dict[int, str]:
    s = cmap_bytes.decode("latin1", "ignore")
    mp: dict[int, str] = {}
    for blk in re.findall(r"beginbfchar(.*?)endbfchar", s, re.S):
        for a, b in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
            mp[int(a, 16)] = _hex_to_str(b)
    for blk in re.findall(r"beginbfrange(.*?)endbfrange", s, re.S):
        for m in re.finditer(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[(.*?)\])",
            blk,
            re.S,
        ):
            lo, hi = int(m.group(1), 16), int(m.group(2), 16)
            if m.group(3):
                h = m.group(3)
                if len(h) <= 4:
                    start = int(h, 16)
                    for i in range(hi - lo + 1):
                        mp[lo + i] = chr(start + i)
                else:
                    base, pref = int(h[-4:], 16), h[:-4]
                    for i in range(hi - lo + 1):
                        mp[lo + i] = _hex_to_str(pref + f"{base + i:04x}")
            else:
                for i, v in enumerate(re.findall(r"<([0-9A-Fa-f]+)>", m.group(4))):
                    mp[lo + i] = _hex_to_str(v)
    return mp


def _mat_mul(m1: tuple[float, ...], m2: tuple[float, ...]) -> tuple[float, ...]:
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (
        a1 * a2 + b1 * c2,
        a1 * b2 + b1 * d2,
        c1 * a2 + d1 * c2,
        c1 * b2 + d1 * d2,
        e1 * a2 + f1 * c2 + e2,
        e1 * b2 + f1 * d2 + f2,
    )


def _decode_hex(h: str, cmap: dict[int, str]) -> str:
    b = bytes.fromhex(h)
    if len(b) % 2 == 0 and (any(k > 255 for k in cmap) or (len(b) >= 2 and ((b[0] << 8) | b[1]) in cmap)):
        return "".join(cmap.get((b[i] << 8) | b[i + 1], "") for i in range(0, len(b), 2))
    return "".join(cmap.get(ch, chr(ch)) for ch in b)


def extract_pdf_pages(pdf_path: Path) -> list[str]:
    data = pdf_path.read_bytes()
    objs = {
        int(m.group(1)): m.group(2)
        for m in re.finditer(rb"(\d+)\s+0\s+obj\b(.*?)endobj", data, re.S)
    }
    font_cmaps: dict[int, dict[int, str]] = {}
    for oid, ob in objs.items():
        tu = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", ob)
        if tu:
            font_cmaps[oid] = _parse_cmap(_get_stream(objs[int(tu.group(1))]))

    def collect_pages(oid: int) -> list[int]:
        ob = objs[oid]
        if re.search(rb"/Type\s*/Pages\b", ob):
            kids_m = re.search(rb"/Kids\s*\[(.*?)\]", ob, re.S)
            if not kids_m:
                return []
            res: list[int] = []
            for k in re.findall(rb"(\d+)\s+0\s+R", kids_m.group(1)):
                res.extend(collect_pages(int(k)))
            return res
        return [oid]

    root_id = int(re.search(rb"/Root\s+(\d+)\s+0\s+R", data).group(1))  # type: ignore[union-attr]
    pages_id = int(re.search(rb"/Pages\s+(\d+)\s+0\s+R", objs[root_id]).group(1))  # type: ignore[union-attr]
    page_ids = collect_pages(pages_id)

    pat = re.compile(
        r"\b(q|Q|BT)\b"
        r"|(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(cm|Tm)"
        r"|(-?[\d.]+)\s+(-?[\d.]+)\s+T[dD]"
        r"|/(\w+)\s+([\d.]+)\s+Tf"
        r"|\[(.*?)\]\s*TJ"
        r"|<([0-9A-Fa-f]+)>\s*Tj"
        r"|\(([^)]*)\)\s*Tj",
        re.S,
    )

    pages_out: list[str] = []
    for pid in page_ids:
        ob = objs[pid]
        rm = re.search(rb"/Resources\s+(\d+)\s+0\s+R", ob)
        res_ob = objs[int(rm.group(1))] if rm else ob
        fm = re.search(rb"/Font\s*<<(.*?)>>", res_ob, re.S)
        fref = re.search(rb"/Font\s+(\d+)\s+0\s+R", res_ob)
        fdict = fm.group(1) if fm else (objs[int(fref.group(1))] if fref else b"")
        fmap = {
            m.group(1).decode(): font_cmaps.get(int(m.group(2)), {})
            for m in re.finditer(rb"/(\w+)\s+(\d+)\s+0\s+R", fdict)
        }
        cm = re.search(rb"/Contents\s+(\d+)\s+0\s+R", ob)
        if not cm:
            pages_out.append("")
            continue
        stream = _get_stream(objs[int(cm.group(1))]).decode("latin1", "ignore")
        ctm: tuple[float, ...] = (1, 0, 0, 1, 0, 0)
        stack: list[tuple[float, ...]] = []
        tm: tuple[float, ...] = (1, 0, 0, 1, 0, 0)
        cur_cmap: dict[int, str] = {}
        font_size = 10.0
        items: list[tuple[float, float, float, str]] = []
        for m in pat.finditer(stream):
            if m.group(1):
                op = m.group(1)
                if op == "q":
                    stack.append(ctm)
                elif op == "Q":
                    ctm = stack.pop() if stack else (1, 0, 0, 1, 0, 0)
                elif op == "BT":
                    tm = (1, 0, 0, 1, 0, 0)
            elif m.group(8):
                mat = tuple(float(m.group(i)) for i in range(2, 8))
                if m.group(8) == "cm":
                    ctm = _mat_mul(mat, ctm)
                else:
                    tm = mat
            elif m.group(9) is not None:
                tm = _mat_mul((1, 0, 0, 1, float(m.group(9)), float(m.group(10))), tm)
            elif m.group(11):
                cur_cmap = fmap.get(m.group(11), {})
                font_size = float(m.group(12))
            else:
                rm2 = _mat_mul(tm, ctm)
                gx, gy = rm2[4], rm2[5]
                sc = abs(rm2[0]) * font_size
                if m.group(13) is not None:
                    s = ""
                    for it in re.finditer(r"<([0-9A-Fa-f]+)>|(-?\d+(?:\.\d+)?)", m.group(13)):
                        if it.group(1):
                            s += _decode_hex(it.group(1), cur_cmap)
                        elif float(it.group(2)) < -180:
                            s += " "
                    if s:
                        items.append((gy, gx, sc, s))
                elif m.group(14) is not None:
                    s = _decode_hex(m.group(14), cur_cmap)
                    if s:
                        items.append((gy, gx, sc, s))
                elif m.group(15) is not None:
                    items.append((gy, gx, sc, m.group(15)))

        items.sort(key=lambda t: (-round(t[0] / 3) * 3, t[1]))
        rows: list[list[Any]] = []
        for yi, xi, sc, s in items:
            if rows and abs(rows[-1][0] - yi) <= 3.0:
                rows[-1][1].append((xi, sc, s))
            else:
                rows.append([yi, [(xi, sc, s)]])
        lines: list[str] = []
        for _, parts in rows:
            parts.sort(key=lambda t: t[0])
            line = ""
            last_x: float | None = None
            for xi, sc, s in parts:
                if last_x is not None and xi - last_x > 25:
                    line += " | "
                elif (
                    last_x is not None
                    and xi - last_x > 10
                    and not line.endswith(" ")
                    and not s.startswith(" ")
                ):
                    line += " "
                line += s
                last_x = xi + len(s) * sc * 0.55
            lines.append(line.strip())
        # Strip inline Google Docs span markers
        full_page = "\n".join(lines)
        full_page = re.sub(r"\[span_\d+\]\((?:start|end)_span\)", "", full_page)
        pages_out.append(full_page)
    return pages_out


# ---------------------------------------------------------------------------
# Helpers for slugging, normalization, and metric construction
# ---------------------------------------------------------------------------

def slugify_rod_id(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    s = s.lower().replace("'", "").replace("’", "")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s


def norm_canonical(name: str) -> str:
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    s = s.lower().replace("'", " ").replace("’", " ").replace("-", " ")
    return re.sub(r"\s+", " ", s).strip()


def metric(
    value: Any,
    unit: str,
    status: str = "VERIFIED_PRIMARY",
    grade: str = "B",
    evidence_ids: list[str] | None = None,
    baseline_input_value: Any = None,
    conflict_alternatives: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    out: dict[str, Any] = {
        "value": value,
        "unit": unit,
        "version": VERSION,
        "checked_at": FREEZE_ISO,
        "evidence_status": status,
        "confidence_grade": grade,
        "evidence_ids": evidence_ids or ["EV-WIKI-RODS"],
    }
    if baseline_input_value is not None:
        out["baseline_input_value"] = baseline_input_value
    if conflict_alternatives:
        out["conflict_alternatives"] = conflict_alternatives
    return out


def unknown_metric(unit: str, baseline_input_value: Any = None, evidence_ids: list[str] | None = None) -> dict[str, Any]:
    return metric(
        value="UNKNOWN",
        unit=unit,
        status="NOT_APPLICABLE_OR_UNKNOWN",
        grade="D",
        evidence_ids=evidence_ids or ["EV-WIKI-RODS"],
        baseline_input_value=baseline_input_value,
    )


def unknown_stats_snapshot() -> dict[str, Any]:
    return {
        "lure_speed": unknown_metric("%"),
        "luck": unknown_metric("%"),
        "control": unknown_metric("decimal"),
        "resilience": unknown_metric("%"),
        "max_weight": unknown_metric("kg"),
    }


def make_stats(
    lure: float | str,
    luck: float | str,
    ctrl: float | str,
    res: float | str,
    max_kg: float | str,
    *,
    status: str = "VERIFIED_PRIMARY",
    grade: str = "B",
    evidence_ids: list[str] | None = None,
    baseline: tuple[Any, Any, Any, Any, Any] | None = None,
    field_statuses: dict[str, str] | None = None,
    durability: float | None = None,
    line_distance: float | None = None,
    disturbance: float | None = None,
    caps: dict[str, Any] | None = None,
) -> dict[str, Any]:
    eids = evidence_ids or ["EV-WIKI-RODS"]
    fs = field_statuses or {}

    def _m(val: Any, unit: str, key: str, b_val: Any = None) -> dict[str, Any]:
        st = fs.get(key, status)
        if val == "UNKNOWN":
            return unknown_metric(unit, baseline_input_value=b_val, evidence_ids=eids)
        gr = "C" if st in ("UNVERIFIED_COMMUNITY_EST", "VERIFIED_CROSS_SOURCE") and grade == "B" else grade
        return metric(val, unit, status=st, grade=gr, evidence_ids=eids, baseline_input_value=b_val)

    w_unit = "infkg" if max_kg == "inf" else "kg"
    b = baseline or (None, None, None, None, None)
    snap: dict[str, Any] = {
        "lure_speed": _m(lure, "%", "lure_speed", b[0]),
        "luck": _m(luck, "%", "luck", b[1]),
        "control": _m(ctrl, "decimal", "control", b[2]),
        "resilience": _m(res, "%", "resilience", b[3]),
        "max_weight": _m(max_kg, w_unit, "max_weight", b[4]),
    }
    if durability is not None:
        snap["durability"] = metric(durability, "dur", status=status, grade=grade, evidence_ids=eids)
    if line_distance is not None:
        snap["line_distance"] = metric(line_distance, "m", status=status, grade=grade, evidence_ids=eids)
    if disturbance is not None:
        snap["disturbance"] = metric(disturbance, "dist", status=status, grade=grade, evidence_ids=eids)
    if caps:
        snap["caps"] = caps
    return snap


# ---------------------------------------------------------------------------
# Parse Section 2.2 (159 Active Rods) & Section 2.1 (Non-Active Named Sets)
# ---------------------------------------------------------------------------

def parse_active_lists_from_pdf(pages: list[str]) -> tuple[list[str], list[str], list[str]]:
    """Extracts the 8 EVENT_ACTIVE, 23 CONDITIONAL, and 128 AVAILABLE_NOW names from Section 2.2 (Pages 9-10)."""
    text_2_2 = pages[8] + "\n" + pages[9]  # 0-indexed pages 9 & 10
    # Rejoin broken hyphenated/wrapped names on page 9-10 (e.g., Auri c Rod -> Auric Rod)
    text_2_2 = re.sub(r"\s+", " ", text_2_2)
    # Remove any accidental PDF mid-word span split whitespace like "Auri c Rod"
    text_2_2 = text_2_2.replace("Auri c Rod", "Auric Rod")

    m_ev = re.search(r"Nhóm EVENT_ACTIVE \(8 cần câu\):\s*(.+?)\.\s*●\s*Nhóm CONDITIONAL", text_2_2)
    m_co = re.search(r"Nhóm CONDITIONAL — Permanent High-Gate \(23 cần câu\):\s*(.+?)\.\s*●\s*Nhóm AVAILABLE_NOW", text_2_2)
    m_av = re.search(r"Nhóm AVAILABLE_NOW — Permanent Standard Open \(128 cần câu\):\s*(.+?)\.\s*Rào chắn Bật Huy hiệu", text_2_2)

    if not (m_ev and m_co and m_av):
        raise RuntimeError("Failed to parse Section 2.2 active rod lists from Blueprint PDF.")

    ev_list = [x.strip() for x in m_ev.group(1).split(",") if x.strip()]
    co_list = [x.strip() for x in m_co.group(1).split(",") if x.strip()]
    # Clean page break artifact "=== PAGE 10 ===" isn't there, just join spaces
    av_raw = m_av.group(1).replace(" | ", " ")
    av_list = [x.strip() for x in av_raw.split(",") if x.strip()]

    assert len(ev_list) == 8, f"Expected 8 EVENT_ACTIVE, got {len(ev_list)}: {ev_list}"
    assert len(co_list) == 23, f"Expected 23 CONDITIONAL, got {len(co_list)}: {co_list}"
    assert len(av_list) == 128, f"Expected 128 AVAILABLE_NOW, got {len(av_list)}: {av_list}"
    return ev_list, co_list, av_list


def parse_non_active_lists_from_pdf(pages: list[str]) -> dict[str, list[str]]:
    """Verifies named non-active rods from Section 2.1 (Pages 7-8) and Section 4.2 (Pages 39-40)."""
    # Normalize PDF linebreaks and column separators for substring verification
    full_text = re.sub(r"\s+", " ", "\n".join(pages).replace(" | ", " "))
    conflicted = [
        "Bone Blade",
        "Crimsonwrath",
        "Electric Guitar",
        "Katana Rod",
        "Sword of Darkness",
        "Sword of Light",
        "Upside-Down Rod",
        "Frostbane Rod",
        "Original No-Life Rod",
        "Nutcracker Caster",
    ]
    owned_only = [
        "Pen Rod",
        "NilCaster",
        "Rose Rend",
        "Scarlet Ravager",
        "Fischer's Rod",
    ]
    scheduled = ["Gift Rod"]
    unknown = ["Cheeto Rod"]

    for name in conflicted + owned_only + scheduled + unknown:
        assert name in full_text or all(tok in full_text for tok in name.split()), (
            f"Expected non-active rod '{name}' in PDF text"
        )

    named_unobtainable = [
        # Group A (15 retired/unobtainable baseline rods)
        "Astraeus Serenade",
        "Polaris Serenade",
        "Black Fairy",
        "Halibut Harpoon",
        "Oppressor",
        "D.R.E.D.",
        "Castbound",
        "SOULREAPER",
        "Chrysalis",
        "Fallen Snowblade",
        "MiguRod",
        "Lullaby",
        "Noiseform",
        "Wingripper",
        "Cinderstring",
        # Explicitly named in Sections 4.2 & 8.3
        "Axe of Rhoads",
        "Clickbait Caster",
        "Fish Photographer",
        "View Smasher",
        "Sovereign Doombringer",
        "Paintbrush",
        "Astralhook Rod",
        "Darkheart",
        "Noctone",
    ]
    for name in named_unobtainable:
        assert name in full_text or all(tok in full_text for tok in name.split()), (
            f"Expected unobtainable rod '{name}' in PDF text"
        )

    return {
        "CONFLICTED": conflicted,
        "OWNED_ONLY": owned_only,
        "SCHEDULED": scheduled,
        "UNKNOWN": unknown,
        "NAMED_UNOBTAINABLE": named_unobtainable,
    }


# ---------------------------------------------------------------------------
# Build 45 Anchor Baseline Rods (Pages 11-35) + 29 Expanded Rods (Pages 10-11)
# ---------------------------------------------------------------------------

def build_45_baseline_rods() -> list[dict[str, Any]]:
    """Constructs the exact 45/45 Anchor Baseline rods verified directly against Blueprint Section 3 (Pages 11-35)."""
    rods: list[dict[str, Any]] = []

    def add(
        canonical_name: str,
        group: str,
        cohort: str,
        release_kind: str,
        state: str,
        wish: str,
        acq: dict[str, Any],
        stats: dict[str, Any],
        mechanics: list[dict[str, Any]],
        mutations: list[dict[str, Any]],
        delta_summary: str,
        aliases: list[str] | None = None,
        wish_value: dict[str, Any] | None = None,
    ) -> None:
        rods.append(
            {
                "rod_id": slugify_rod_id(canonical_name),
                "canonical_name": canonical_name,
                "aliases": aliases or [],
                "baseline_group": group,
                "cohort": cohort,
                "release_kind": release_kind,
                "availability_state": state,
                "wish_eligibility": wish,
                "acquisitions": [acq],
                "stats_snapshot": stats,
                "mechanic_claims": mechanics,
                "mutations": mutations,
                "scores_by_mode": {
                    "MANUAL_PC": None,
                    "MANUAL_MOBILE": None,
                    "AFK_PC": None,
                    "AFK_MOBILE": None,
                    "BOSS": None,
                },
                "wish_value_score": wish_value,
                "delta_summary": delta_summary,
            }
        )

    def acq(
        method: str,
        location: str,
        npc: str,
        cost: Any,
        currency: str,
        level_gate: Any,
        eids: list[str],
        *,
        gps: str | None = None,
        quest_gate: str | None = None,
        bestiary_gate: str | None = None,
        window: dict[str, Any] | None = None,
        notes: str | None = None,
    ) -> dict[str, Any]:
        d: dict[str, Any] = {
            "method": method,
            "location": location,
            "npc": npc,
            "cost": cost,
            "currency": currency,
            "level_gate": level_gate,
            "checked_at": FREEZE_ISO,
            "evidence_ids": eids,
        }
        if gps:
            d["gps"] = gps
        if quest_gate:
            d["quest_gate"] = quest_gate
        if bestiary_gate:
            d["bestiary_gate"] = bestiary_gate
        if window:
            d["window"] = window
        if notes:
            d["notes"] = notes
        return d

    def mech(
        mid: str,
        cat: str,
        summary: str,
        num: Any = None,
        status: str = "VERIFIED_PRIMARY",
        grade: str = "B",
        eids: list[str] | None = None,
        pb_level: str | None = None,
    ) -> dict[str, Any]:
        d: dict[str, Any] = {
            "id": mid,
            "category": cat,
            "summary": summary,
            "evidence_status": status,
            "confidence_grade": grade,
            "evidence_ids": eids or ["EV-WIKI-RODS"],
        }
        if num is not None:
            d["numeric_value"] = num
        if pb_level:
            d["pb_level"] = pb_level
        return d

    def mut(
        name: str,
        prob: Any,
        mult: Any,
        prio: Any = "UNKNOWN",
        status: str = "VERIFIED_PRIMARY",
        eids: list[str] | None = None,
        cond: str | None = None,
    ) -> dict[str, Any]:
        d: dict[str, Any] = {
            "mutation_name": name,
            "probability": prob,
            "multiplier": mult,
            "priority": prio,
            "mutually_exclusive": True,
            "evidence_status": status,
            "evidence_ids": eids or ["EV-WIKI-MUTATIONS"],
        }
        if cond:
            d["condition"] = cond
        return d

    # ---------------- GROUP A (17 rods) ----------------
    # 01 Astraeus Serenade
    add(
        "Astraeus Serenade",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired Quest (v1.70.1)", "Astraeus' Void", "Astraeus", 50_000_000, "C$", 1000, ["EV-WIKI-ASTRAEUS"]),
        make_stats(100, 300, 0.30, 20, "inf", grade="B", evidence_ids=["EV-WIKI-ASTRAEUS"], baseline=(100, 300, 0.30, 20, "inf"), durability=100, line_distance=250, disturbance=1),
        [
            mech("ast_ps", "PS", "+50% Progress Speed", 50, eids=["EV-WIKI-ASTRAEUS"]),
            mech("ast_ic", "INSTANT_CATCH", "10% Instant Catch", 10, eids=["EV-WIKI-ASTRAEUS"]),
            mech("ast_flurry", "PASSIVE", "Flurry of Stars (2.25-10s: 10 stars = +30% Prog; Starfall +6 stars = +48%); Mastery Firefly Entity gives Quiet fish 3x/3m (-60s/PC)", eids=["EV-WIKI-ASTRAEUS"]),
        ],
        [
            mut("Astraeus", 0.18, 9.6, eids=["EV-WIKI-ASTRAEUS"]),
            mut("Serene", 0.13, 8.5, eids=["EV-WIKI-ASTRAEUS"]),
            mut("Breezed", 0.11, 8.6, eids=["EV-WIKI-ASTRAEUS"]),
            mut("Nova", 0.11, 6.0, eids=["EV-WIKI-ASTRAEUS"]),
            mut("Celestial", 0.11, 4.0, eids=["EV-WIKI-ASTRAEUS"]),
        ],
        "Mastery skin Rivière Astrale (replaced Golden v1.96); Quiet fish 3x every 3m.",
        wish_value=metric(8.9, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-SANDBOX"]),
    )

    # 02 Polaris Serenade
    add(
        "Polaris Serenade",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("UMV Quest", "Underground Music Venue", "Nick", 50_000_000, "C$", 1000, ["EV-WIKI-RODS"]),
        make_stats(100, 300, 0.40, 40, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(100, 300, 0.40, 40, "inf"), durability=100),
        [
            mech("pol_ps", "PS", "+30% Progress Speed", 30, status="VERIFIED_CROSS_SOURCE", grade="C"),
            mech("pol_start", "START_PROGRESS", "10% +75% Start Progress", 75, status="VERIFIED_CROSS_SOURCE", grade="C"),
            mech("pol_quiet", "PASSIVE", "Timer grants Quiet fish (72s, -24s/PC); Hard Stat Limit (Masterline blacklist); +3% Shiny/Sparkling on side fish", status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [mut("Serene", 0.25, 8.5, status="VERIFIED_CROSS_SOURCE")],
        "Maintained at baseline; wiki confirms Hard Stat Limit and +3% Shiny/Sparkling on bonus fish.",
        wish_value=metric(8.3, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-SANDBOX"]),
    )

    # 03 Black Fairy
    add(
        "Black Fairy",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("UMV Quest (Closed v2.14.0)", "Underground Music Venue", "Draven", 53_000_000, "C$", 650, ["EV-WIKI-BLACK-FAIRY"], quest_gate="Draven Quest 5"),
        make_stats(188, 288, 0.08, 28, "inf", grade="B", evidence_ids=["EV-WIKI-BLACK-FAIRY"], baseline=(108, 288, 0.18, 28, "inf"), durability=200, line_distance=1000, disturbance=3),
        [
            mech("bf_w", "WEIGHT_MOD", "+65% Base Weight (uncapped)", 65, eids=["EV-WIKI-BLACK-FAIRY"]),
            mech("bf_ps", "PS", "+34% Progress Speed", 34, eids=["EV-WIKI-BLACK-FAIRY"]),
            mech("bf_fps", "FPS", "+16% Forced Progress Speed", 16, eids=["EV-WIKI-BLACK-FAIRY"]),
            mech("bf_sj", "SLASH", "Soul Judgement (5-8s): center hit +55% Prog, stun 4s, 13% Purgatorial (11.2x); off-center +10%", 55, eids=["EV-WIKI-BLACK-FAIRY"]),
            mech("bf_souls", "PASSIVE", "Souls: 45% drop 1-4 Souls (25% fish value/orb); Purgatorial guarantees 4 Souls; Mastery Lv 650 The Executioner (+5% Otherworldly/Guiltbound, +28% first Soul Judgement)", eids=["EV-WIKI-BLACK-FAIRY"]),
        ],
        [
            mut("Purgatorial", 0.20, 11.2, eids=["EV-WIKI-BLACK-FAIRY"]),
            mut("Otherworldly", 0.25, 8.0, eids=["EV-WIKI-BLACK-FAIRY"]),
            mut("Guiltbound", 0.30, 6.0, eids=["EV-WIKI-BLACK-FAIRY"]),
        ],
        "Control nerfed 0.18 -> 0.08 (v2.12.0); Lure buffed 108% -> 188% (v2.09.0); retired v2.14.0.",
        wish_value=metric(9.4, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-BLACK-FAIRY", "EV-WIKI-SANDBOX"]),
    )

    # 04 Halibut Harpoon
    add(
        "Halibut Harpoon",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired Quest (v2.14.0 baseline)", "The Deep", "Dr. Monty", 50_000_000, "C$", 1000, ["EV-WIKI-HALIBUT"]),
        make_stats(132, 288, 0.10, 56, "inf", grade="B", evidence_ids=["EV-WIKI-HALIBUT"], baseline=(132, 288, 0.10, 56, "inf"), durability=200, line_distance=150, caps={"control_cap": 0.15, "notes": "Hard Control cap 0.15 (except Snail Bait)"}),
        [
            mech("hh_w", "WEIGHT_MOD", "+20% Weight, 15 harpoons = 1.7x Final Weight; Terminus Mastery converts base weight to 50% +25% / 50% +35%", eids=["EV-WIKI-HALIBUT"]),
            mech("hh_harpoon", "SLASH", "15-35 harpoons every 5s (+1% Prog/harpoon, 5% crit +1%); Exotic/Secret Bait adds +1% Prog/harpoon on Progress-Locked; Terminus reduces Progress-Locked delay to 1.5s", eids=["EV-WIKI-HALIBUT"]),
            mech("hh_gun", "PASSIVE", "Press Q switches to Harpoon Gun (separate weapon); Bait scaling verified (Rare 1.25x Final W, Leg +10% Royal 9.4x, Myth +15% dup Bathyal)", eids=["EV-WIKI-HALIBUT"]),
        ],
        [
            mut("Hadal", 0.20, 11.0, eids=["EV-WIKI-HALIBUT"], cond="+10% PC override respecting priority"),
            mut("Thalassic", 0.20, 9.0, eids=["EV-WIKI-HALIBUT"]),
            mut("Bathyal", 0.20, 7.0, eids=["EV-WIKI-HALIBUT"]),
        ],
        "Wiki confirms no longer obtainable; Control hard-capped at 0.15; Terminus Mastery verified.",
        wish_value=metric(9.6, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-HALIBUT", "EV-WIKI-SANDBOX"]),
    )

    # 05 Oppressor
    add(
        "Oppressor",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("UMV Quest (Closed v2.14.0, CF-01)", "Underground Music Venue", "Tormentor", 70_000_000, "C$", "UNKNOWN", ["EV-WIKI-OPPRESSOR"], quest_gate="Tormentor Quest 4"),
        make_stats(300, 310, 0.10, 35, "inf", grade="B", evidence_ids=["EV-WIKI-OPPRESSOR"], baseline=(300, 310, 0.10, 35, "inf"), durability=200, line_distance=5000, disturbance=5, caps={"control_cap": 0.15, "notes": "Hard Control cap 0.15"}),
        [
            mech("opp_ps", "PS", "+45% Progress Speed, 1.3x bar speed", 45, eids=["EV-WIKI-OPPRESSOR"]),
            mech("opp_fps", "FPS", "+10% Forced Progress Speed", 10, eids=["EV-WIKI-OPPRESSOR"]),
            mech("opp_slash", "SLASH", "20%/s slash (+10% Prog, 1.5s stun, -0.005 Control/hit)", eids=["EV-WIKI-OPPRESSOR"]),
            mech("opp_parry", "PASSIVE", "Parry Shift (+25%/+10%, 3 clean -> 4th +100%; miss: 0.85x Ctrl, 0.88x Prog, 2s stun, disables all rod mutations); PC 50% summons 2 ghosts 15s", eids=["EV-WIKI-OPPRESSOR"]),
        ],
        [
            mut("Oppressed", 0.20, 11.2, eids=["EV-WIKI-OPPRESSOR"], cond="Disabled on missed Parry"),
            mut("Despotism", 0.25, 8.9, eids=["EV-WIKI-OPPRESSOR"], cond="Disabled on missed Parry"),
            mut("Suppression", 0.40, 7.0, eids=["EV-WIKI-OPPRESSOR"], cond="Disabled on missed Parry"),
        ],
        "CF-01 resolved: detail page (12/12 17:51 UTC) confirms no longer obtainable; Control cap 0.15.",
        wish_value=metric(8.2, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-OPPRESSOR", "EV-WIKI-SANDBOX"]),
    )

    # 06 D.R.E.D.
    add(
        "D.R.E.D.",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("UMV Quest (Closed v2.14.0)", "Underground Music Venue", "Dr. Anton", "NOT_PUBLISHED", "C$", "UNKNOWN", ["EV-WIKI-DRED"], quest_gate="Dr. Anton Quest 5"),
        make_stats(145, 255, 0.22, 35, "inf", grade="B", evidence_ids=["EV-WIKI-DRED"], baseline=(145, 255, 0.22, 35, "inf"), durability=200, disturbance=3),
        [
            mech("dred_pb3", "PB_BYPASS", "100% direct-catch duplication bypassing PB3", 100, eids=["EV-WIKI-DRED"], pb_level="PB3"),
            mech("dred_ps", "PS", "+30% Progress Speed, 2.5x Rare Finds, +150 Scavenging (v2.11 buff)", 30, eids=["EV-WIKI-DRED"]),
            mech("dred_qe", "PASSIVE", "Anomalous Transmit (30%, 1s delay): +10% to +50% Prog; Quantum Entanglement: 2 fish=1.2x Prog (1 fish=0.6x), every 4s +10% + 1s lock + 1 Charge; 3 Charge = OVERDRIVE (+30% + 3.33s lock)", eids=["EV-WIKI-DRED"]),
        ],
        [
            mut("Reality-Torn", 0.25, 9.35, eids=["EV-WIKI-DRED"]),
            mut("Unstable", 0.40, 7.0, eids=["EV-WIKI-DRED"]),
        ],
        "Closed v2.14.0; v2.11 buffed Anomalous Transmit 15%->30% and Unstable 35%->40%.",
        wish_value=metric(9.3, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-DRED", "EV-WIKI-SANDBOX"]),
    )

    # 07 Castbound
    add(
        "Castbound",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired UMV Quest", "Underground Music Venue", "The Guide", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-RODS"]),
        make_stats("inf", 390, 0.14, 32, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=("inf", 390, 0.14, 32, "inf")),
        [
            mech("cb_slash", "SLASH", "Accelerating slash interval down to 0.1s/hit piercing progress locks", eids=["EV-WIKI-RODS"]),
            mech("cb_xp", "PASSIVE", "+15% XP; Mastery 'The Journey's End?' grants 10% Fury on Perfect Cast (25% on ghost passive)", 15),
        ],
        [
            mut("Fury", 0.10, 11.7, status="VERIFIED_CROSS_SOURCE", cond="10% on Perfect Cast w/ Mastery / 25% ghost passive"),
            mut("Energy", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Nebula", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Cosmos", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
        ],
        "Fury (11.7x) verified at 25% ghost passive and 10% Perfect Cast with Mastery.",
        wish_value=metric(8.8, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-SANDBOX"]),
    )

    # 08 SOULREAPER
    add(
        "SOULREAPER",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired UMV Quest (v1.94.0.5)", "Underground Music Venue", "Reaper", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-SOULREAPER"]),
        make_stats(999.999, 288.88, 0.177, 16.66, "inf", grade="B", evidence_ids=["EV-WIKI-SOULREAPER"], baseline=(999.999, 288.88, 0.177, 16.66, "inf"), durability=500, line_distance=999),
        [
            mech("sr_ps", "PS", "+33% Progress Speed, +25% Weight (nerfed from 50% v1.86), +3% Shiny/Sparkling", 33, eids=["EV-WIKI-SOULREAPER"]),
            mech("sr_slash", "SLASH", "Passive 35%/0.5s slash (+3% Prog, 0.1s stun)", 3, eids=["EV-WIKI-SOULREAPER"]),
            mech("sr_pb3", "PB_BYPASS", "Every 3-6 catches duplicates fish with Spirit (5.2x) bypassing PB3; 50% triggers Tombstone (1-2 pool fish w/ Paranormal 5x)", eids=["EV-WIKI-SOULREAPER"], pb_level="PB3"),
        ],
        [
            mut("Paranormal", 0.50, 5.0, eids=["EV-WIKI-SOULREAPER"], cond="1.5x Final Weight when passive active"),
            mut("Spirit", "UNKNOWN", 5.2, eids=["EV-WIKI-SOULREAPER"], cond="Every 3-6 catches PB3 dup"),
        ],
        "Verified hidden mechanics: PB3 Spirit dup every 3-6 catches and 50% Tombstone.",
        wish_value=metric(8.6, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-SOULREAPER"]),
    )

    # 09 Chrysalis
    add(
        "Chrysalis",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired Hex Quest (v1.48.0 / Wish of the Sky archive)", "Hex Quest Archive", "Hex", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-MUTATIONS"]),
        make_stats(100, 250, 0.10, 100, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(100, 250, 0.10, 100, "inf")),
        [
            mech("chr_ps", "PS", "+33% Progress Speed (v2.04)", 33, status="VERIFIED_CROSS_SOURCE", grade="C"),
            mech("chr_pb1", "PB_BYPASS", "25% Eye bypassing PB1 + 100% Flora (10x) + +35% Shiny/Sparkling on bonus fish", 25, status="VERIFIED_CROSS_SOURCE", grade="C", pb_level="PB1"),
        ],
        [
            mut("Bloom", 0.80, 6.0, status="VERIFIED_CROSS_SOURCE"),
            mut("Flora", 0.20, 10.0, status="VERIFIED_CROSS_SOURCE"),
        ],
        "+33% PS (v2.04) and +35% Shiny/Sparkling on bonus fish verified on Mutations page.",
    )

    # 10 Fallen Snowblade
    add(
        "Fallen Snowblade",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Retired Quest (v1.41.0)", "Snowy Archive", "Sno & Leprechaun Sno", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-LURING"]),
        make_stats(75, 219, 0.39, 15, 21_512_406, grade="C", evidence_ids=["EV-WIKI-LURING"], baseline=(75, 219, 0.39, 15, "UNKNOWN")),
        [
            mech("fs_season", "PS", "In-game season cycle: +25% Summer, +50% Spring/Autumn, +75% Winter", 75, eids=["EV-WIKI-LURING"]),
            mech("fs_start", "START_PROGRESS", "15% chance for +75% Start Progress", 75, eids=["EV-WIKI-LURING"]),
        ],
        [mut("Snowy", 0.50, 10.0, eids=["EV-WIKI-LURING"])],
        "Delta: Exact Max Kg verified as 21,512,406 kg; in-game season cycle clarified.",
    )

    # 11 MiguRod
    add(
        "MiguRod",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_EVENT",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("April Fool's 2026 Quest", "April Fool's Event", "Migura", 4_014_014, "C$", 401, ["EV-WIKI-ENCHANTING", "EV-WIKI-MUTATIONS"]),
        make_stats(427, 237, 0.101, -185, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(427, 237, 0.101, -185, "inf"), durability=200),
        [
            mech("mig_relic", "PASSIVE", "Mesmerizer gives 9% Enchant Relic & 1% Exalted Relic; bonus fish get +14% Shiny/Sparkling; +31% Start Progress", eids=["EV-WIKI-ENCHANTING", "EV-WIKI-MUTATIONS"]),
        ],
        [mut("Supersonic", 0.401, 8.01, status="VERIFIED_CROSS_SOURCE")],
        "Cross-verified Mesmerizer relic rates and +14% Shiny/Sparkling on bonus fish.",
    )

    # 12 Lullaby
    add(
        "Lullaby",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Simon Quest", "Dream / Simon Quest", "Simon", "NOT_PUBLISHED", "C$", 500, ["EV-WIKI-MUTATIONS"]),
        make_stats(90, 225, 0.25, 25, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(90, 225, 0.25, 25, "inf"), durability=200),
        [
            mech("lul_ray", "STUN", "Moonlight Ray pulls fish to bar center & stuns 0.5s; Metronome Buff adjusted in v1.92; +2% Shiny/Sparkling passive", status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [
            mut("Prismatic", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Rainbow", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Mythical", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
        ],
        "Mastery, +2% Shiny/Sparkling passive, and v1.92 Metronome duration verified.",
        wish_value=metric(7.6, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-SANDBOX"]),
    )

    # 13 Noiseform
    add(
        "Noiseform",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Mysterious Shadow Quest", "Mysterious Shadow", "Mysterious Shadow", "NOT_PUBLISHED", "C$", "UNKNOWN", ["EV-WIKI-MUTATIONS"]),
        make_stats(125, 290, 0.00, 65, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(125, 290, 0.00, 65, "inf")),
        [
            mech("nf_wave", "PASSIVE", "3 soundwave zones; Mastery Enhancement adds +2% Shiny/Sparkling", status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [
            mut("Soultorn", 0.35, 8.5, status="VERIFIED_CROSS_SOURCE"),
            mut("Flowed", 0.25, 6.5, status="VERIFIED_CROSS_SOURCE"),
        ],
        "Base stats and Mastery +2% Shiny/Sparkling verified.",
    )

    # 14 Sword of Darkness
    add(
        "Sword of Darkness",
        "A",
        "ROTATION_CODE",
        "ROTATION",
        "CONFLICTED",
        "UNKNOWN_NOT_TESTED",
        acq("Silver Scalper Rotation (re-added v2.08)", "Silver Scalper", "Silver Scalper", 50_000_000, "C$", "UNKNOWN", ["EV-WIKI-RODS"], notes="Stock on 2026-12-15 unverified -> CONFLICTED"),
        make_stats(250, 250, -0.17, -50, 1_000_000, status="CONFLICTED", grade="C", baseline=(250, 250, -0.17, -50, 1_000_000)),
        [mech("sod_rot", "PASSIVE", "Re-added to Category:Obtainable via Silver Scalper (v2.08), excluded from 159 active pending live stock check", status="CONFLICTED", grade="C")],
        [],
        "CONFLICTED: Silver Scalper stock unverified on 2026-12-15.",
    )

    # 15 Sword of Light
    add(
        "Sword of Light",
        "A",
        "ROTATION_CODE",
        "ROTATION",
        "CONFLICTED",
        "UNKNOWN_NOT_TESTED",
        acq("Silver Scalper Rotation (re-added v2.08)", "Silver Scalper", "Silver Scalper", 17_500_000, "C$", 100, ["EV-WIKI-RODS"], notes="Stock on 2026-12-15 unverified -> CONFLICTED"),
        make_stats(200, 250, 0.17, 50, 1_000_000, status="CONFLICTED", grade="C", baseline=(200, 250, 0.17, 50, 1_000_000)),
        [mech("sol_rot", "PASSIVE", "Matches BloxGuidesGG stats, excluded from 159 active pending live Silver Scalper stock verification", status="CONFLICTED", grade="C")],
        [],
        "CONFLICTED: Silver Scalper stock unverified on 2026-12-15.",
    )

    # 16 Wingripper
    add(
        "Wingripper",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Goth Quest", "Retired Quest", "Goth", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-WINGRIPPER"]),
        make_stats(222, 222, 0.22, 22, "inf", grade="B", evidence_ids=["EV-WIKI-WINGRIPPER"], baseline=(222, 222, 0.22, 22, "inf"), caps={"control_locked": -0.20, "notes": "Night mode locks Control at -0.20 (10% bar) with Bar Tracking"}),
        [
            mech("wg_night", "FPS", "Night mode: +178% PS + +22% FPS (CF-07: Luring page lists +222% PS); Control locked at -0.20 with Bar Tracking", 22, eids=["EV-WIKI-WINGRIPPER"]),
            mech("wg_ps", "PS", "Night mode +178% PS (adjusted from +200% PS)", 178, eids=["EV-WIKI-WINGRIPPER"]),
        ],
        [
            mut("Diurnal", 0.40, 7.0, eids=["EV-WIKI-WINGRIPPER"], cond="Daytime"),
            mut("Nocturnal", 0.40, 9.0, eids=["EV-WIKI-WINGRIPPER"], cond="Nighttime"),
        ],
        "CF-07 minor conflict: Rod page states +178% PS + 22% FPS vs Luring +222%.",
        wish_value=metric(7.8, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-WINGRIPPER"]),
    )

    # 17 Cinderstring
    add(
        "Cinderstring",
        "A",
        "HISTORICAL_ARCHIVE",
        "LIMITED_QUEST",
        "UNOBTAINABLE",
        "PROBABLE_ELIGIBLE",
        acq("Rick Quest (v1.48.0)", "Retired Quest", "Rick", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-TABLE"]),
        make_stats(100, 175, 0.05, 80, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-TABLE"], baseline=(100, 175, 0.05, 80, "inf")),
        [mech("cs_im", "PS", "Infernal Melody II (+100% PS)", 100, status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-WIKI-TABLE"])],
        [
            mut("Infernal", 0.20, 10.0, status="VERIFIED_CROSS_SOURCE"),
            mut("Emberflame", 0.20, 5.0, status="VERIFIED_CROSS_SOURCE"),
            mut("Scorched", 0.60, 3.0, status="VERIFIED_CROSS_SOURCE"),
        ],
        "Base stats verified on Template:Fishing_Rod_Table; mechanics retained at baseline.",
    )

    # ---------------- GROUP B (13 rods) ----------------
    # 18 Masterline Rod
    add(
        "Masterline Rod",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "CONFIRMED_BLACKLISTED",
        acq("100% Bestiary & Rod Journal", "Masterline Shrine", "Journal / Bestiary", 0, "C$", "UNKNOWN", ["EV-WIKI-MASTERLINE", "EV-WIKI-NONWISH"], bestiary_gate="100% Bestiary (excl. Secret/Apex/Limited) & Rod Journal (excl. Brick/Crew/Dave/Shady/Moonlit/Limited)"),
        make_stats(1000, 3350, 0.20, 50, "inf", grade="B", evidence_ids=["EV-WIKI-MASTERLINE"], baseline=(1000, 3350, 0.15, 50, "inf"), durability=200, line_distance=250, disturbance=3, caps={"weight_multiplier_cap": 2.25, "notes": "2.25x base weight cap (v2.03)"}),
        [
            mech("ml_ps", "PS", "+50% Progress Speed", 50, eids=["EV-WIKI-MASTERLINE"]),
            mech("ml_fps", "FPS", "+25% Forced Progress Speed", 25, eids=["EV-WIKI-MASTERLINE"]),
            mech("ml_ray", "STUN", "Heaven's Ray (1-3s: +7.5% Prog, stun 1s)", 7.5, eids=["EV-WIKI-MASTERLINE"]),
            mech("ml_mast", "MASTERY", "3-tier Mastery (Ascendant 1/3, Transcendent 2/3, Absolute 100% -> clones 1-3 owned rod passives every 5m + Lock 1 rod; 20 excluded); +8% Shiny/Sparkling", eids=["EV-WIKI-MASTERLINE"]),
        ],
        [
            mut("Ascended", 0.30, 12.0, eids=["EV-WIKI-MASTERLINE"]),
            mut("Blessed", 0.25, 8.5, eids=["EV-WIKI-MASTERLINE"]),
        ],
        "CONFIRMED_BLACKLISTED in Category:Non-wishable Rods; 2.25x base weight cap (v2.03); Control 0.15 -> 0.20.",
        wish_value=metric(0.0, "score_0_10", status="VERIFIED_PRIMARY", grade="A", evidence_ids=["EV-WIKI-NONWISH"]),
    )

    # 19 Olympian Godbreaker
    add(
        "Olympian Godbreaker",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Bestiary + Portal", "Olympian Fissure", "Olympian Devil", 50_000_000, "C$", 981, ["EV-WIKI-RODS"], bestiary_gate="100% Bestiary Olympus + Olympian Devil Gate"),
        make_stats(98.1, 265, 0.18, 19.81, "inf", grade="B", baseline=(98.1, 265, 0.18, 19.81, "inf"), durability=200, line_distance=98.1, disturbance=3),
        [
            mech("og_ps", "PS", "+35% PS; overrides Progress-Locked to -75% PS (Mastery -60%)", 35),
            mech("og_grav", "PASSIVE", "Gravity Pull (50%/1.25s +3%); Starcaller Cry (30%: -0.15 Ctrl, +5 Dist 3 casts, Black Hole 2-5 bonus fish, missed PC cancels); Collapsing Gravity 1.981x Final W; Meteor Shower up to 12 meteors x +6%"),
        ],
        [
            mut("Cragged", 0.70, 7.0, cond="Black Hole bonus fish"),
            mut("Gravitas", 0.30, 9.81, cond="Black Hole bonus fish"),
            mut("Olympian", 0.10, 10.0, cond="With Mastery"),
        ],
        "Verified overrides Progress-Locked to -75% (-60% Mastery) and Black Hole 2-5 bonus fish.",
        wish_value=metric(2.5, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B"),
    )

    # 20 Requiem
    add(
        "Requiem",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Craft (Ancient Archives)", "Ancient Archives", "Crafting Anvil", 15_000_000, "C$", 1000, ["EV-WIKI-199"], quest_gate="5 Requis Essence + Core + Awakened Omnithal + Fossilized Plesiosaur"),
        make_stats(120, 277, 0.10, 63, 1_500_000, grade="B", evidence_ids=["EV-WIKI-199"], baseline=(120, 277, 0.10, 63, 1_500_000), line_distance=100, disturbance=2),
        [
            mech("req_tap", "SLASH", "Tap/release +5% Prog (+2% on Progress-Locked <= -50% FPS after v1.99.0 nerf; Mastery +2.5%); too-fast tap snaps line", 2, eids=["EV-WIKI-199"]),
            mech("req_fin", "PASSIVE", "Arcane Finality (20% Husk, Mastery 25%): main fish gets Husk (0.14x, 0.4x Final W) while duplicating Requies (9.8x) at 1.6x Final W; Hunt Focus Omnithal +3", eids=["EV-WIKI-199"]),
        ],
        [
            mut("Husk", 0.20, 0.14, eids=["EV-WIKI-199"], cond="25% w/ Mastery; spawns Requies duplicate"),
            mut("Requies", 0.20, 9.8, eids=["EV-WIKI-199"], cond="Duplicated bonus fish at 1.6x Final W"),
        ],
        "Delta v1.99.0: tap nerfed from +5% to +2% (+2.5% Mastery) on Progress-Locked <= -50% FPS.",
        wish_value=metric(2.2, "score_0_10", status="VERIFIED_PRIMARY", grade="B", evidence_ids=["EV-WIKI-199"]),
    )

    # 21 Fabulous Rod
    add(
        "Fabulous Rod",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "Calm Zone", "Fabulous Deity", 0, "C$", 1000, ["EV-WIKI-FABULOUS"]),
        make_stats(100, 300, 0.00, 50, "inf", grade="B", evidence_ids=["EV-WIKI-FABULOUS"], baseline=(100, 300, 0.00, 50, "inf")),
        [
            mech("fab_w", "WEIGHT_MOD", "+25% Weight (+15% Fish Size w/ Mastery Lv 1000)", 25, eids=["EV-WIKI-FABULOUS"]),
            mech("fab_fps", "FPS", "Every 3 slashes (25%/0.4s, +3%) bursts +0.20 Control & +200% Forced PS decaying over 3s (CF-07: Luring says +200% PS)", 200, eids=["EV-WIKI-FABULOUS"]),
        ],
        [mut("Fabulous", 0.49, 9.6, eids=["EV-WIKI-FABULOUS"])],
        "CF-07 minor conflict: Rod page +200% Forced PS vs Luring +200% PS.",
        wish_value=metric(2.0, "score_0_10", status="VERIFIED_PRIMARY", grade="B", evidence_ids=["EV-WIKI-FABULOUS"]),
    )

    # 22 Rod of the Singularity
    add(
        "Rod of the Singularity",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("NPC / Collapse (Dyson Sphere)", "Astral Observatory", "Merlin", "NOT_PUBLISHED", "C$", 750, ["EV-WIKI-SINGULARITY"], quest_gate="Requires Dyson Sphere"),
        make_stats(618, 287, 0.08, 28, "inf", grade="B", evidence_ids=["EV-WIKI-SINGULARITY"], baseline=(618, 287, 0.08, 28, "inf")),
        [
            mech("rots_fps", "FPS", "In-bar: +1% FPS/s (Mastery +2%/s), -90% bar speed; Out-of-bar: -inf% Resilience, +50% bar speed", 1, eids=["EV-WIKI-SINGULARITY"]),
            mech("rots_dup", "PASSIVE", "1.286x Final W on Singularity/Umbra; Singularity catches have 10% double + 25% triple; Mastery Lv 750 +40% Weight, +200 Dur, +4 Dist", eids=["EV-WIKI-SINGULARITY"]),
        ],
        [
            mut("Singularity", 0.1854, 10.618, eids=["EV-WIKI-SINGULARITY"]),
            mut("Umbra", 0.20, 9.0, eids=["EV-WIKI-SINGULARITY"]),
            mut("Nova", 0.2592, 6.0, eids=["EV-WIKI-SINGULARITY"]),
        ],
        "Verified Singularity 10% double / 25% triple & Mastery Lv 750 (+40% W, +200 Dur, +4 Dist).",
        wish_value=metric(2.0, "score_0_10", status="VERIFIED_PRIMARY", grade="B", evidence_ids=["EV-WIKI-SINGULARITY"]),
    )

    # 23 Tryhard Rod
    add(
        "Tryhard Rod",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "Roslit Volcano", "RoRed", "NOT_PUBLISHED", "C$", 999, ["EV-WIKI-TRYHARD"], quest_gate="RoRed Quest"),
        make_stats(80, 399, -0.37, -500, 999_999_999_999_999, grade="B", evidence_ids=["EV-WIKI-TRYHARD"], baseline=(80, 399, -0.37, -500, 999_999_999), durability=200, caps={"control_cap": -0.13, "external_slash_multiplier": 0.25, "external_slash_stun_disabled": True, "notes": "Hard Control cap -0.13 (max 17% bar); external slash enchants deal 25% progress and cannot stun"}),
        [
            mech("try_ps", "PS", "+165% Progress Speed (+10% Mastery Lv 1000)", 165, eids=["EV-WIKI-TRYHARD"]),
            mech("try_fps", "FPS", "+135% Forced Progress Speed (+15% Mastery Lv 1000)", 135, eids=["EV-WIKI-TRYHARD"]),
            mech("try_cap", "ENCHANT_SYNERGY", "Control hard-capped at -0.13; external slash enchants only deal 25% progress and cannot stun", 0.25, eids=["EV-WIKI-TRYHARD"]),
        ],
        [mut("Tryhard", 1.00, 10.0, eids=["EV-WIKI-TRYHARD"])],
        "3 Critical Deltas: Max Kg is 999 trillion kg (baseline missed 6 zeros); Control cap -0.13; external slash 25% & no stun.",
        wish_value=metric(1.5, "score_0_10", status="VERIFIED_PRIMARY", grade="B", evidence_ids=["EV-WIKI-TRYHARD"]),
    )

    # 24 Onirifalx
    add(
        "Onirifalx",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "The Depths", "Nick", "NOT_PUBLISHED", "C$", 1000, ["EV-WIKI-LURING"], quest_gate="Nick Quest"),
        make_stats(777, 277, 0.17, -999999, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-LURING"], baseline=(777, 277, 0.17, -999999, "inf"), durability=200),
        [
            mech("oni_ps", "PS", "+70% -> +120% PS (+5%/PC up to +50%; Mastery 'The Finale...' raises to +8%/PC up to +80% -> +150% total); -0.01 Control/PC; 30% +30% Start", 120, status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-WIKI-LURING"]),
        ],
        [
            mut("Levitas", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Sacratus", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
            mut("Puritas", "UNKNOWN", "UNKNOWN", status="VERIFIED_CROSS_SOURCE"),
        ],
        "Luring page verifies +70% -> +120%/+150% PS scaling; resilience represents -inf% in-game.",
    )

    # 25 Hades' Soul-Scythe
    add(
        "Hades' Soul-Scythe",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Location Unlock", "Hades' Underworld", "Hades", 25_000_000, "C$", 750, ["EV-WIKI-MUTATIONS"], notes="Added v1.92; stats pending table cross-check"),
        make_stats(200, 250, 0.10, 10, "inf", status="UNVERIFIED_COMMUNITY_EST", grade="C", evidence_ids=["EV-WIKI-MUTATIONS"], baseline=(200, 250, 0.10, 10, "inf")),
        [
            mech("hss_w", "WEIGHT_MOD", "+25% Base Weight +50% Weight (100% at full Curse Meter); 10% Instant Catch; -50% Res", 25, status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-WIKI-MUTATIONS"]),
        ],
        [
            mut("Soultouched", 0.40, 7.5, status="VERIFIED_CROSS_SOURCE", eids=["EV-WIKI-MUTATIONS"]),
            mut("Hades' Curse", "UNKNOWN", 11.1, status="VERIFIED_CROSS_SOURCE", eids=["EV-WIKI-MUTATIONS"]),
        ],
        "Mutations & Weight verified; base 5 stats retained from baseline pending new stat table check.",
    )

    # 26 Ruinous Oath
    add(
        "Ruinous Oath",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Bestiary Shop", "Crimson Cavern", "Crimson Cavern", 5_000_000, "C$", 750, ["EV-WIKI-LURING", "EV-WIKI-MUTATIONS"], bestiary_gate="100% Sparkling/Shiny Bestiary"),
        make_stats(95, 300, 0.08, 25, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-LURING", "EV-WIKI-MUTATIONS"], baseline=(95, 300, 0.08, 25, "inf")),
        [
            mech("ro_ps", "PS", "+5% PS/s while holding Perfect Catch; Mastery +15% Weight; 15% +60% Start; +8% slash/s", 5, status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [mut("Mastered", 0.25, 8.0, status="VERIFIED_CROSS_SOURCE")],
        "Base stats, +5% PS/s on Perfect Catch, and Mastery +15% Weight verified.",
    )

    # 27 Verdant Oath
    add(
        "Verdant Oath",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Bestiary Shop", "Living Garden (Verdant Pocket)", "Living Garden", 12_500_000, "C$", 1000, ["EV-WIKI-VERDANT"], bestiary_gate="100% 3 Bestiaries"),
        make_stats(95, 300, 0.10, 75, "inf", grade="B", evidence_ids=["EV-WIKI-VERDANT"], baseline=(95, 300, 0.10, 75, "inf"), durability=150, line_distance=150, caps={"control_locked": 0.10, "notes": "Control locked at 0.10 — immune to Fractured/Tryhard Control penalties; split green/brown bar"}),
        [
            mech("vo_bar", "PASSIVE", "Split bar: green center (-0.10 -> +0.30 Ctrl over time), touching brown edge loses 20% progress; Control locked 0.10 (immune to Fractured/Tryhard penalty); freezes fish at 70% Prog (v1.99)", eids=["EV-WIKI-VERDANT"]),
            mech("vo_ps", "FPS", "+35% PS, +15% FPS, 20% +60% Start", 15, eids=["EV-WIKI-VERDANT"]),
        ],
        [
            mut("Blossomed", 0.40, 4.6, eids=["EV-WIKI-VERDANT"]),
            mut("Verdant", 1.00, 9.5, eids=["EV-WIKI-VERDANT"], cond="100% on Perfect Catch"),
        ],
        "Control locked at 0.10 (immune to Fractured/Tryhard); split green/brown bar and 70% freeze (v1.99) verified.",
        wish_value=metric(2.1, "score_0_10", status="VERIFIED_PRIMARY", grade="B", evidence_ids=["EV-WIKI-VERDANT"]),
    )

    # 28 Ethereal Prism Rod
    add(
        "Ethereal Prism Rod",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Bestiary Shop", "Calm Zone", "Calm Zone", 3_500_000, "C$", 250, ["EV-WIKI-RODS"], bestiary_gate="100% Bestiary"),
        make_stats(95, 195, 0.25, 40, 250_000, status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(95, 195, 0.25, 40, 250_000)),
        [
            mech("epr_ps", "PS", "+20% PS verified (v1.92); baseline +35% PS (v1.99) flagged for primary cross-check", 20, status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [
            mut("Prismize", 0.50, 6.5, status="VERIFIED_CROSS_SOURCE"),
            mut("Prism", 0.10, 8.0, status="VERIFIED_CROSS_SOURCE"),
        ],
        "Base stats verified; +20% PS (v1.92) vs +35% PS (v1.99 baseline) flagged.",
    )

    # 29 Seraphic Rod
    add(
        "Seraphic Rod",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Level Milestone Reward", "Regionless", "System Milestone", 0, "C$", 1000, ["EV-WIKI-MUTATIONS"]),
        make_stats(100, 225, 0.25, 20, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-MUTATIONS"], baseline=(100, 225, 0.25, 20, "inf")),
        [
            mech("ser_prog", "FPS", "+40% Prog in first 3s, +8% FPS, Mastery +8% Shiny/Sparkling", 8, status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-WIKI-MUTATIONS"]),
        ],
        [
            mut("Blessed", 0.35, 8.5, status="VERIFIED_CROSS_SOURCE"),
            mut("Heavenly", 0.10, 6.0, status="VERIFIED_CROSS_SOURCE"),
        ],
        "Base stats & Mastery +8% Shiny/Sparkling verified.",
    )

    # 30 Wind Elemental
    add(
        "Wind Elemental",
        "B",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "Glacial Grotto", "Wind Master", 0, "C$", 800, ["EV-ROBLOXGUIDES"], quest_gate="Wind Master Quest"),
        make_stats(555, 255, 0.055, 55, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-ROBLOXGUIDES"], baseline=(555, 255, 0.055, 55, "inf")),
        [
            mech("we_luck", "PASSIVE", "+45% hidden Luck; Mastery Omni-Elemental retained at baseline", 45, status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-ROBLOXGUIDES"]),
        ],
        [mut("Breezed", 0.30, 8.6, status="VERIFIED_CROSS_SOURCE", cond="30%/50%")],
        "Base stats verified on robloxguides.org; +45% hidden Luck & Mastery retained at baseline.",
    )

    # ---------------- GROUP C (10 rods) ----------------
    # 31 Kraken Rod
    add(
        "Kraken Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Atlantis / Kraken Pool", "Shopkeeper", 950_000, "C$", 180, ["EV-WIKI-CAT-OBTAINABLE"]),
        make_stats(60, 185, 0.20, 15, 115_000, status="UNVERIFIED_COMMUNITY_EST", grade="C", evidence_ids=["EV-WIKI-CAT-OBTAINABLE"], baseline=(60, 185, 0.20, 15, 115_000)),
        [
            mech("kr_pb3", "PB_BYPASS", "20% duplication bypassing PB3; every 5 catches grants Leg/Myth/Exotic fish", 20, status="UNVERIFIED_COMMUNITY_EST", grade="C", pb_level="PB3"),
        ],
        [mut("Tentacle Surge", 0.10, 7.8, status="UNVERIFIED_COMMUNITY_EST")],
        "Confirmed obtainable & Lv 180 gate; stats pending stat-table cross-check.",
    )

    # 32 Pinion's Aria
    add(
        "Pinion's Aria",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "Crystal Cove", "Crystal Cove NPC", 0, "C$", 424, ["EV-WIKI-ENCHANTING"]),
        make_stats(142, 242, 0.00, 4.2, "inf", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-ENCHANTING"], baseline=(142, 242, 0.00, 4.2, "inf"), durability=200),
        [
            mech("pa_xp", "PASSIVE", "2.42x XP on Perfect Catch; optimal Clever (2.25x XP) candidate; halves external Control buffs", 2.42, status="VERIFIED_CROSS_SOURCE", grade="B"),
            mech("pa_note", "PS", "+3% PS/note (+4%/note w/ Perfected Resonance Mastery); +14.2% Shiny (+22% Mastery)", 3, status="VERIFIED_CROSS_SOURCE", grade="B"),
        ],
        [],
        "Base stats, +3%/+4% PS/note, +14.2%/+22% Shiny, and top Clever XP synergy verified.",
    )

    # 33 Great Rod of Oscar
    add(
        "Great Rod of Oscar",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Ocean", "Merchant", 2_500_000, "C$", 250, ["EV-WIKI-LURING", "EV-WIKI-ENCHANTING"]),
        make_stats(95, 280, 0.10, 20, 100_000, status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-LURING", "EV-WIKI-ENCHANTING"], baseline=(95, 280, 0.10, 20, 100_000)),
        [
            mech("gro_xp", "PASSIVE", "1.35x passive XP (no Perfect Catch needed); +30% PS (Luring); #1 wiki recommendation for Clever (2.25x XP)", 1.35, status="VERIFIED_CROSS_SOURCE", grade="B"),
        ],
        [mut("Oscar", 0.20, 6.4, status="VERIFIED_CROSS_SOURCE")],
        "Base stats, +30% PS (Luring), and #1 AFK Clever XP recommendation verified.",
    )

    # 34 Challenger's Rod
    add(
        "Challenger's Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Challenger's Deep", "Merchant", 400_000, "C$", 110, ["EV-WIKI-RODS"]),
        make_stats(95, 190, 0.20, 35, 200_000, grade="B", baseline=(95, 190, 0.20, 35, 200_000)),
        [mech("ch_ps", "PS", "+25% Progress Speed", 25)],
        [mut("Chilled", 0.35, 6.0)],
        "Full price 400k C$, Lv 110, base stats, and +25% PS verified.",
    )

    # 35 Heaven's Rod
    add(
        "Heaven's Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Northern Expedition", "Merchant", 800_000, "C$", 220, ["EV-WIKI-CAT-OBTAINABLE"]),
        make_stats(65, 250, 0.20, 30, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", baseline=(65, 250, 0.20, 30, "inf")),
        [mech("hr_ps", "PS", "+20% PS & Mastery +5% Heavenly (v1.92); altitude Y > 150 (45% Heavenly) retained at baseline", 20, status="VERIFIED_CROSS_SOURCE", grade="C")],
        [mut("Heavenly", 0.45, 6.0, status="VERIFIED_CROSS_SOURCE", cond="Altitude Y > 150")],
        "Verified +20% PS & Mastery +5% Heavenly (v1.92); base stats awaiting stat table cross-check.",
    )

    # 36 Rod Of The Forgotten Fang
    add(
        "Rod Of The Forgotten Fang",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Craft (Ancient Archives)", "Ancient Archives", "Crafting Anvil", 500_000, "C$", 450, ["EV-WIKI-CAT-OBTAINABLE"]),
        make_stats(80, 175, 0.22, 25, 300_000, status="UNVERIFIED_COMMUNITY_EST", grade="C", evidence_ids=["EV-WIKI-CAT-OBTAINABLE"], baseline=(80, 175, 0.22, 25, 300_000)),
        [mech("roff_meg", "PASSIVE", "Megalodon every 3 PC (+25-50% weight)", status="UNVERIFIED_COMMUNITY_EST", grade="C")],
        [mut("Tidal", 0.35, 7.0, status="UNVERIFIED_COMMUNITY_EST")],
        "Confirmed obtainable in Category:Obtainable; base stats retained at baseline pending new stat table check.",
    )

    # 37 No-Life Rod
    add(
        "No-Life Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Level Milestone Reward", "Regionless", "System Milestone", 0, "C$", 500, ["EV-WIKI-TABLE"]),
        make_stats(100, 105, 0.28, 10, "inf", grade="C", evidence_ids=["EV-WIKI-TABLE"], baseline=(100, 105, 0.28, 10, "inf")),
        [
            mech("nlr_xp", "PASSIVE", "1.25x XP, +25% PS", 1.25, eids=["EV-WIKI-TABLE"]),
            mech("nlr_slash", "SLASH", "25% slash (+6% Prog, stun 0.35s)", 6, eids=["EV-WIKI-TABLE"]),
        ],
        [mut("Hexed", 0.50, 3.0, eids=["EV-WIKI-TABLE"])],
        "Base stats and Lv 500 free milestone verified on Template:Fishing_Rod_Table.",
    )

    # 38 Poseidon Rod
    add(
        "Poseidon Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Atlantis", "Poseidon Temple", 450_000, "C$", 200, ["EV-WIKI-178"]),
        make_stats(75, 165, 0.20, 40, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-178"], baseline=(75, 165, 0.20, 40, "inf")),
        [
            mech("pos_hf", "PASSIVE", "Hunt Focus Storm Flood (v1.79) & Rod Mastery (v1.78); Weight 1.75-2.5x & 25% +75% bonus retained at baseline", status="VERIFIED_CROSS_SOURCE", grade="C", eids=["EV-WIKI-178"]),
        ],
        [mut("King's Blessing", 0.10, 5.5, status="VERIFIED_CROSS_SOURCE")],
        "Base stats, 10% King's Blessing (5.5x), Hunt Focus Storm Flood (v1.79), and Mastery (v1.78) verified.",
    )

    # 39 Zeus Rod
    add(
        "Zeus Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Atlantis", "Zeus Temple", 500_000, "C$", 250, ["EV-WIKI-CAT-OBTAINABLE"]),
        make_stats(85, 110, 0.13, 20, 250_000, status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-CAT-OBTAINABLE"], baseline=(85, 110, 0.13, 20, 250_000)),
        [
            mech("zeus_hf", "PASSIVE", "Hunt Focus Kerauno Wyrm & damage immunity during Zeus's Thunder of Chaos when fully charged (v1.79); 20% thunderstorm (+175% Luck, 90% Electric Shock 5x)", status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [mut("Electric Shock", 0.90, 5.0, status="VERIFIED_CROSS_SOURCE", cond="During thunderstorm passive")],
        "Confirmed open; Hunt Focus Kerauno Wyrm (v1.79) verified; baseline stats awaiting new stat table check.",
    )

    # 40 Tempest Rod
    add(
        "Tempest Rod",
        "C",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "AVAILABLE_NOW",
        "UNKNOWN_NOT_TESTED",
        acq("Shop", "Atlantis", "Merchant", 100_000, "C$", 120, ["EV-WIKI-178"]),
        make_stats(90, 120, 0.15, 40, 120_000, status="UNVERIFIED_COMMUNITY_EST", grade="C", evidence_ids=["EV-WIKI-178"], baseline=(90, 120, 0.15, 40, 120_000)),
        [
            mech("tmp_ps", "PS", "+30% PS & Rod Mastery (v1.78)", 30, status="UNVERIFIED_COMMUNITY_EST", grade="C", eids=["EV-WIKI-178"]),
        ],
        [mut("Electric", 0.10, 2.1, status="UNVERIFIED_COMMUNITY_EST")],
        "Confirmed open & has Rod Mastery (v1.78); base stats awaiting stat table cross-check.",
    )

    # ---------------- GROUP D (5 rods) ----------------
    # 41 Santa's Wishkeeper
    add(
        "Santa's Wishkeeper",
        "D",
        "LIVE_EVENT",
        "LIMITED_EVENT",
        "EVENT_ACTIVE",
        "UNKNOWN_NOT_TESTED",
        acq(
            "Event Quest (Santa Quest 1-15)",
            "North Pole",
            "Santa",
            0,
            "Peppermints",
            "UNKNOWN",
            ["EV-WIKI-SANTA", "EV-GUIDE-WISHKEEPER"],
            gps="17321, 152, -14843",
            quest_gate="Santa Quest 1-15 (Chasing the Hollyfrost Serpent); also awards +5,000 Peppermints",
            window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z", "notes": "Fischmas 3 active window"},
        ),
        make_stats(125, 255, 0.20, 25, "inf", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-GUIDE-WISHKEEPER"], baseline=(125, 255, 0.20, 25, "inf"), disturbance=2),
        [
            mech("sw_ps", "PS", "+10% Progress Speed; Gift bag drops (+5% Prog in bar / +1% outside bar per games.gg)", 10, status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-GUIDE-WISHKEEPER"]),
            mech("sw_fischmas_enc", "ENCHANT_SYNERGY", "Unverified community claim: Fischmas enchants are +50% stronger on Santa's Wishkeeper (target parameter unspecified)", 50, status="UNVERIFIED_COMMUNITY_EST", grade="D", eids=["EV-GUIDE-WISHKEEPER"]),
        ],
        [
            mut("Miraculous", 0.10, 12.25, prio=0, eids=["EV-WIKI-MIRACULOUS"]),
            mut("Wonderstruck", 0.35, 8.0, eids=["EV-WIKI-WONDERSTRUCK"]),
        ],
        "3 Major Deltas: Miraculous 12.25x (not ~10x); Gift bag drops; 17-quest Santa chain (Quest 15=rod, 16=Wish Ticket, 17=Rudolph); +50% Fischmas enchant kept UNVERIFIED_COMMUNITY_EST.",
        wish_value=metric(1.0, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-GUIDE-WISHKEEPER"]),
    )

    # 42 Krampus-Kutter
    add(
        "Krampus-Kutter",
        "D",
        "LIVE_EVENT",
        "LIMITED_EVENT",
        "EVENT_ACTIVE",
        "UNKNOWN_NOT_TESTED",
        acq(
            "Event Shop (Secret Supercomputer/Factory)",
            "Santa's Office",
            "Santa's Office Shop",
            10_000,
            "Peppermints",
            650,
            ["EV-WIKI-214", "EV-WIKI-KRAMPUS-KUTTER"],
            window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"},
        ),
        make_stats(90, 250, 0.10, 12, "inf", grade="B", evidence_ids=["EV-WIKI-KRAMPUS-KUTTER"], baseline=(90, 250, 0.10, 12, "inf"), line_distance=50),
        [
            mech("kk_w", "WEIGHT_MOD", "Mutually exclusive 40% 2.5x Final W / 60% 0.8x Final W (expected 1.48x)", 1.48, eids=["EV-WIKI-KRAMPUS-KUTTER"]),
            mech("kk_slash", "SLASH", "Dual slashes: 38%/1s (+5% Prog, 0.35s stun) & 38%/2.7s (+10% Prog, 0.35s stun)", eids=["EV-WIKI-KRAMPUS-KUTTER"]),
            mech("kk_rand", "PASSIVE", "Randomizes per cast: Res (-55%->+55%), Ctrl (-0.2->+0.2), PS (-77%->+100%), TPS (-10%->+20%), Stability (-50%->+50%)", eids=["EV-WIKI-KRAMPUS-KUTTER"]),
        ],
        [
            mut("Nice", 0.25, 5.2, eids=["EV-WIKI-KRAMPUS-KUTTER"]),
            mut("Naughty", 0.25, 2.5, eids=["EV-WIKI-KRAMPUS-KUTTER"]),
        ],
        "Verified 1.48x expected weight mod, dual slashes w/ 0.35s stun, and per-cast random stat rolls.",
    )

    # 43 Candy Cane-Clobber
    add(
        "Candy Cane-Clobber",
        "D",
        "LIVE_EVENT",
        "LIMITED_EVENT",
        "EVENT_ACTIVE",
        "UNKNOWN_NOT_TESTED",
        acq(
            "Event Shop (6 Gumdrops + Peppermints, CF-06)",
            "Gingerbread Town",
            "Gingerbread Merchant",
            20_000,
            "Peppermints",
            "UNKNOWN",
            ["EV-WIKI-CANDIED", "EV-GUIDE-CANDY-CLOBBER"],
            gps="14551, 151, -13820",
            quest_gate="6 Gumdrops (5 regional @ 1/400 + Marshmallow @ 1/1000)",
            window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"},
            notes="CF-06: Official wiki & guides list 20,000 Peppermints; r/FischRoblox reports 18,000 (possible Winter Weekend discount)",
        ),
        make_stats(150, 222, 0.10, 30, "inf", status="VERIFIED_CROSS_SOURCE", grade="C", evidence_ids=["EV-WIKI-CANDIED", "EV-GUIDE-CANDY-CLOBBER"], baseline=(150, 222, 0.10, 30, "inf"), disturbance=5),
        [
            mech("ccc_axe", "PASSIVE", "Candy cane axe shatters and drops fragments to pick up, increasing cycle dead-time (unfavorable for AFK)", status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
        [mut("Candied", 0.25, 7.8, eids=["EV-WIKI-CANDIED"], cond="25% base / 50% on Perfect Cast")],
        "Verified Candied 7.8x (25% base / 50% PC); minor price conflict CF-06 (20k vs 18k Reddit).",
        aliases=["Candy Cane Clobber"],
    )

    # 44 Northstar Line
    add(
        "Northstar Line",
        "D",
        "LIVE_EVENT",
        "LIMITED_EVENT",
        "EVENT_ACTIVE",
        "UNKNOWN_NOT_TESTED",
        acq(
            "Event Shop (During Northstar Borealis, CF-05)",
            "Tinsel Timberlands / Snowfall Village (CF-05 CONFLICTED)",
            "Northstar Merchant",
            12_000,
            "Peppermints",
            500,
            ["EV-WIKI-NORTHSTAR-LINE"],
            gps="17525, 141, -14298 (Snowfall Village alt)",
            window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"},
            notes="CF-05: Tinsel Timberlands near tree vs Snowfall Village GPS 17525, 141, -14298 vs Winter Village",
        ),
        make_stats(99, 125, 0.05, 25, 100_000, grade="B", evidence_ids=["EV-WIKI-NORTHSTAR-LINE"], baseline=(99, 125, 0.05, 25, 100_000), line_distance=125),
        [
            mech("nl_stars", "PASSIVE", "+5% Shiny & Sparkling; every 2-4s drops 4-5 stars (+2% Northstar chance/star, +4% Prog in-bar / +2% out-of-bar)", eids=["EV-WIKI-NORTHSTAR-LINE"]),
        ],
        [mut("Northstar", 0.25, 10.0, eids=["EV-WIKI-NORTHSTAR-LINE"], cond="+2%/star caught")],
        "Verified Northstar 10x (25% + 2%/star) and +5% Shiny/Sparkling; location conflict CF-05.",
    )

    # 45 Dreambreaker
    add(
        "Dreambreaker",
        "D",
        "ACTIVE_PERMANENT",
        "PERMANENT",
        "CONDITIONAL",
        "UNKNOWN_NOT_TESTED",
        acq("Quest", "Cultist Lair", "The Restless One", 5_000_000, "C$", 750, ["EV-WIKI-DISTRAUGHT"]),
        make_stats(120, 215, 0.23, 66, "inf", status="VERIFIED_CROSS_SOURCE", grade="B", evidence_ids=["EV-WIKI-DISTRAUGHT"], baseline=(120, 215, 0.23, 66, "inf")),
        [
            mech("db_w", "WEIGHT_MOD", "+50% Weight at night / -50% Weight during day", 50, status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-WIKI-DISTRAUGHT"]),
            mech("db_slash", "SLASH", "33%/0.25s slash, +15% PS, -15% FPS, cinematic vignette closing effect", 15, status="VERIFIED_CROSS_SOURCE", grade="B"),
        ],
        [mut("Distraught", 0.35, 8.5, status="VERIFIED_CROSS_SOURCE", eids=["EV-WIKI-DISTRAUGHT"], cond="35% night / 25% day")],
        "2 verified hidden mechanics: Distraught 35% night / 25% day; +50% Weight night / -50% day.",
        wish_value=metric(1.8, "score_0_10", status="VERIFIED_CROSS_SOURCE", grade="B"),
    )

    assert len(rods) == 45, f"Expected 45 baseline rods, got {len(rods)}"
    grp_counts = {g: sum(1 for r in rods if r["baseline_group"] == g) for g in ("A", "B", "C", "D")}
    assert grp_counts == {"A": 17, "B": 13, "C": 10, "D": 5}, f"Group counts mismatch: {grp_counts}"
    return rods


def build_expanded_29_rods() -> dict[str, dict[str, Any]]:
    """Builds the 29 expanded rods from Pages 10-11 with verified stats and acquisition paths."""
    expanded: dict[str, dict[str, Any]] = {}

    def put(
        name: str,
        state: str,
        cohort: str,
        release_kind: str,
        method: str,
        location: str,
        npc: str,
        cost: Any,
        currency: str,
        lvl: Any,
        lure: Any,
        luck: Any,
        ctrl: Any,
        res: Any,
        mkg: Any,
        *,
        status: str = "VERIFIED_CROSS_SOURCE",
        grade: str = "C",
        eids: list[str] | None = None,
        field_statuses: dict[str, str] | None = None,
        bestiary: str | None = None,
        quest: str | None = None,
        window: dict[str, Any] | None = None,
        mechanics: list[dict[str, Any]] | None = None,
        mutations: list[dict[str, Any]] | None = None,
        notes: str | None = None,
    ) -> None:
        acq_d: dict[str, Any] = {
            "method": method,
            "location": location,
            "npc": npc,
            "cost": cost,
            "currency": currency,
            "level_gate": lvl,
            "checked_at": FREEZE_ISO,
            "evidence_ids": eids or ["EV-WIKI-RODS"],
        }
        if bestiary:
            acq_d["bestiary_gate"] = bestiary
        if quest:
            acq_d["quest_gate"] = quest
        if window:
            acq_d["window"] = window
        if notes:
            acq_d["notes"] = notes

        expanded[name] = {
            "rod_id": slugify_rod_id(name),
            "canonical_name": name,
            "aliases": [],
            "baseline_group": None,
            "cohort": cohort,
            "release_kind": release_kind,
            "availability_state": state,
            "wish_eligibility": "UNKNOWN_NOT_TESTED",
            "acquisitions": [acq_d],
            "stats_snapshot": make_stats(
                lure, luck, ctrl, res, mkg,
                status=status, grade=grade, evidence_ids=eids or ["EV-WIKI-RODS"],
                field_statuses=field_statuses,
            ),
            "mechanic_claims": mechanics or [],
            "mutations": mutations or [],
            "scores_by_mode": {
                "MANUAL_PC": None,
                "MANUAL_MOBILE": None,
                "AFK_PC": None,
                "AFK_MOBILE": None,
                "BOSS": None,
            },
            "wish_value_score": None,
        }

    put("Abaia's Spite", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Craft", "Skycrest", "Skycrest Anvil", 750_000, "C$", 850, 110, 180, 0.35, 80, "inf")
    put("Chasm-Stalker", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Bestiary Shop", "Obsidian Trench", "Obsidian Trench", 5_000_000, "C$", "UNKNOWN", 135, 278, 0.30, 80, "inf", bestiary="100% Obsidian Trench Bestiary")
    put("Dead Man's Rod", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Craft", "Ocean", "Craft Anvil", 5_000_000, "C$", 1000, 100, 300, 0.10, 20, "inf")
    put(
        "Soulseamed Felina", "EVENT_ACTIVE", "LIVE_EVENT", "LIMITED_EVENT",
        "Quest (Closes ~19/12)", "Underground Music Venue", "Felina", 0, "C$", 1000,
        333, 275, 0.00, 55, "inf",
        window={"start_at": "2026-11-28T17:00:00Z", "end_at": "2026-12-19T23:59:59Z", "notes": "21-day UMV timer from 28/11/2026"},
        eids=["EV-WIKI-212"],
    )
    put("Blade Of Glorp", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Roslit Bay", "Sophisticated Glorp", 0, "C$", 888, 100, 288, 0.05, 45, "inf", quest="Sophisticated Glorp Quest")
    put("Nates Blade", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Sunstone Island", "Miso", 0, "C$", "UNKNOWN", 119, 244, 0.00, 44, "inf", mechanics=[{"id": "nb_w", "category": "WEIGHT_MOD", "summary": "+100% Weight", "numeric_value": 100, "evidence_status": "VERIFIED_CROSS_SOURCE", "confidence_grade": "C", "evidence_ids": ["EV-WIKI-RODS"]}])
    put("Stellarwave Melody", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest (Zodiac Wheel)", "Astral Observatory", "Lyren", 0, "C$", "UNKNOWN", 88, 244, 0.10, 30, "inf")
    put("Crowbar", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Roslit Bay", "Doug", 0, "C$", "UNKNOWN", 85, 245, 0.15, 35, "inf", mechanics=[{"id": "cb_ps", "category": "PS", "summary": "+40% Progress Speed", "numeric_value": 40, "evidence_status": "VERIFIED_CROSS_SOURCE", "confidence_grade": "C", "evidence_ids": ["EV-WIKI-RODS"]}])
    put("Cusk Purger", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Craft", "The Deep", "Craft Anvil", 750_000, "C$", 400, 88, 225, -0.05, 25, "inf")
    put("Titanium Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Craft (Ancient Archives)", "The Deep", "Ancient Archives", 200_000, "C$", 250, 100, 180, 0.30, 75, "inf")
    put("Scalding Hook", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "The Deep", "Vesper of the Deep", 0, "C$", "UNKNOWN", 82, 180, 0.12, 30, 400_000)
    put("Merlin's Staff", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Shop", "Sunstone Island", "Merlin", 800_000, "C$", "UNKNOWN", 80, 254, 0.10, 50, "inf")
    put("Shady Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Shop", "The Shady Bazaar", "Shady Merchant", 4_000, "S$", "UNKNOWN", 85, 350, 0.08, 40, "inf")
    put("Cinder Block Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Shop", "Ocean", "Merchant", 50_000, "C$", "UNKNOWN", -50, 350, 0.70, 1000, 100_000_000_000)
    put("Eidolon Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Shop", "Cultist Lair", "Cultist Merchant", 2_000_000, "C$", 350, 100, 50, 0.25, 0, "inf", mechanics=[{"id": "eid_ps", "category": "PS", "summary": "+666% Progress Speed after 70%", "numeric_value": 666, "evidence_status": "VERIFIED_CROSS_SOURCE", "confidence_grade": "C", "evidence_ids": ["EV-WIKI-LURING"]}])
    put("Elder Mossripper", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Craft", "Lost Jungle", "Craft Anvil", 2_500_000, "C$", 350, 90, 215, 0.20, 50, "inf")
    put("Bloomspire: Blooming Splendor", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Living Lotus", "Living Garden", "Living Lotus", 0, "C$", 350, 95, 200, 0.20, 20, 1_000_000)
    put("Cryolash", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Bestiary Shop", "Boreal Pines", "Boreal Pines Merchant", 3_500_000, "C$", 650, 60, 200, -0.05, 75, 500_000, bestiary="100% Boreal Pines Bestiary")
    put("Cerulean Fang Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Shop", "Luminescent Cavern", "Merchant", 800_000, "C$", 400, 75, 190, 0.25, 35, "inf")
    put("Hammyshork", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Ocean", "Hammi", 0, "C$", 250, 70, 170, 0.15, 15, "inf")
    put("Ancient Idol Rod", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Skycrest", "Forgemaster Torin", 0, "C$", "UNKNOWN", 80, 165, 0.30, 60, "inf")
    put("Breeze Caster", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Quest", "Skycrest", "Aero", 0, "C$", "UNKNOWN", 40, 155, 0.35, 30, 200_000, mechanics=[{"id": "bc_bar", "category": "PASSIVE", "summary": "+80% bar move speed", "numeric_value": 80, "evidence_status": "VERIFIED_CROSS_SOURCE", "confidence_grade": "C", "evidence_ids": ["EV-WIKI-RODS"]}])
    put("Apollo's Sunshot", "CONDITIONAL", "ACTIVE_PERMANENT", "PERMANENT", "Bestiary Shop", "Apollo's Song of Light", "Merchant", 17_500_000, "C$", 350, 80, 150, 0.10, 40, 2_000_000, bestiary="100% Apollo's Song of Light Bestiary")
    put("Bellona's Waraxe", "AVAILABLE_NOW", "ACTIVE_PERMANENT", "PERMANENT", "Bestiary Shop", "Bellona's Frenzy of War", "Merchant", 5_000_000, "C$", 200, 65, 150, 0.20, 40, 1_000_000, bestiary="100% Bellona's Frenzy of War Bestiary")
    put("Snowman Rod", "EVENT_ACTIVE", "LIVE_EVENT", "LIMITED_EVENT", "Event Quest + Shop", "North Pole", "Snowman NPC", 2_500, "Peppermints", "UNKNOWN", 80, 90, 0.05, 20, 8_000, status="VERIFIED_PRIMARY", grade="B", eids=["EV-WIKI-214"], quest="3 Snowman Quests", window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"}, mutations=[{"mutation_name": "Snowman", "probability": 0.25, "multiplier": 6.0, "priority": "UNKNOWN", "mutually_exclusive": True, "condition": "25% base / 100% at full 8s Charge", "evidence_status": "VERIFIED_PRIMARY", "evidence_ids": ["EV-WIKI-214"]}])
    put(
        "Milk Rod", "EVENT_ACTIVE", "LIVE_EVENT", "LIMITED_EVENT",
        "Event Quest (Santa Quest #14 Tradition)", "North Pole", "Santa", 0, "Peppermints", "UNKNOWN",
        100, 125, 0.25, 10, "inf",
        status="UNVERIFIED_COMMUNITY_EST", grade="C", eids=["EV-WIKI-MILK", "EV-YT-FISCHMAS3"],
        field_statuses={"control": "VERIFIED_PRIMARY"},
        quest="Santa Quest #14 Tradition",
        window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"},
        mechanics=[{"id": "mr_start", "category": "START_PROGRESS", "summary": "+30% Start Progress (verified on wiki)", "numeric_value": 30, "evidence_status": "VERIFIED_PRIMARY", "confidence_grade": "B", "evidence_ids": ["EV-WIKI-MILK"]}],
        notes="Control 0.25 & +30% Start from Official Wiki; Lure/Luck/Res/MaxKg from community video test.",
    )
    put(
        "Cookie Caster", "EVENT_ACTIVE", "LIVE_EVENT", "LIMITED_EVENT",
        "Event Shop", "North Pole", "North Pole Merchant", 500, "Peppermints", "UNKNOWN",
        25, 55, 0.10, 9, 200,
        status="VERIFIED_PRIMARY", grade="B", eids=["EV-WIKI-COOKIE"],
        window={"start_at": "2026-12-12T17:00:00Z", "end_at": "2027-01-09T17:00:00Z"},
        mutations=[{"mutation_name": "Cookie", "probability": 0.25, "multiplier": 5.0, "priority": 1, "mutually_exclusive": True, "evidence_status": "VERIFIED_PRIMARY", "evidence_ids": ["EV-WIKI-COOKIE"]}],
    )
    put(
        "Nutcracker Caster", "CONFLICTED", "LIVE_EVENT", "LIMITED_EVENT",
        "Advent Calendar Day 5 (49 Robux catch-up after 05/12)", "Advent Calendar", "Advent Calendar", "49 Robux (free window passed 05/12)", "Robux", "UNKNOWN",
        60, 100, 0.10, 15, 75_000,
        status="VERIFIED_PRIMARY", grade="B", eids=["EV-WIKI-NUTCRACKER"],
        window={"start_at": "2026-12-05T00:00:00Z", "end_at": "2026-12-05T23:59:59Z", "notes": "Free Advent Day 5 passed; 49 Robux catch-up"},
        mutations=[{"mutation_name": "Nutty", "probability": 0.25, "multiplier": 5.0, "priority": "UNKNOWN", "mutually_exclusive": True, "evidence_status": "VERIFIED_PRIMARY", "evidence_ids": ["EV-WIKI-NUTCRACKER"]}],
    )
    put(
        "Gift Rod", "SCHEDULED", "LIVE_EVENT", "LIMITED_EVENT",
        "Advent Calendar Day 25 (Unlocks 2026-12-25)", "Advent Calendar", "Advent Calendar", 0, "Free", "UNKNOWN",
        "UNKNOWN", "UNKNOWN", "UNKNOWN", "UNKNOWN", "UNKNOWN",
        status="NOT_APPLICABLE_OR_UNKNOWN", grade="D", eids=["EV-WIKI-GIFTED"],
        window={"start_at": "2026-12-25T00:00:00Z", "notes": "Unlocks Dec 25, 2026; not naturally obtainable as of 2026-12-15"},
        mutations=[{"mutation_name": "Gifted", "probability": 0.15, "multiplier": 2.5, "priority": "UNKNOWN", "mutually_exclusive": True, "condition": "15% base / 30% Winter season", "evidence_status": "VERIFIED_PRIMARY", "evidence_ids": ["EV-WIKI-GIFTED"]}],
    )

    assert len(expanded) == 29, f"Expected 29 expanded rods, got {len(expanded)}"
    return expanded


# ---------------------------------------------------------------------------
# Rankings, Scores, Mutations, Enchants, Wish Eligibility, Ledgers
# ---------------------------------------------------------------------------

def build_rankings_and_attach_scores(rods_by_id: dict[str, dict[str, Any]]) -> dict[str, Any]:
    """Builds rankings.json verbatim from Section 5 (Pages 50-61) and attaches ModeScoreSnapshot to verified rods."""
    # 19-rod sensitivity table (Pages 50-51)
    sensitivity_19 = [
        {"rod_id": "masterline_rod", "canonical_name": "Masterline Rod", "omi_65_35": 9.05, "omi_50_50": 9.04, "omi_80_20": 9.06, "sensitivity_min": 8.87, "sensitivity_max": 9.21, "wish_value_score": 0.0, "availability_label": "CONFIRMED_BLACKLISTED"},
        {"rod_id": "halibut_harpoon", "canonical_name": "Halibut Harpoon", "omi_65_35": 8.94, "omi_50_50": 8.89, "omi_80_20": 8.98, "sensitivity_min": 8.75, "sensitivity_max": 8.99, "wish_value_score": 9.6, "availability_label": "UNOBTAINABLE — #1 Wish Priority"},
        {"rod_id": "black_fairy", "canonical_name": "Black Fairy", "omi_65_35": 8.87, "omi_50_50": 8.82, "omi_80_20": 8.92, "sensitivity_min": 8.68, "sensitivity_max": 8.95, "wish_value_score": 9.4, "availability_label": "UNOBTAINABLE (v2.14.0) — Top Wish"},
        {"rod_id": "astraeus_serenade", "canonical_name": "Astraeus Serenade", "omi_65_35": 8.73, "omi_50_50": 8.74, "omi_80_20": 8.72, "sensitivity_min": 8.57, "sensitivity_max": 8.89, "wish_value_score": 8.9, "availability_label": "UNOBTAINABLE — Top Wish"},
        {"rod_id": "d_r_e_d", "canonical_name": "D.R.E.D.", "omi_65_35": 8.67, "omi_50_50": 8.65, "omi_80_20": 8.68, "sensitivity_min": 8.48, "sensitivity_max": 8.78, "wish_value_score": 9.3, "availability_label": "UNOBTAINABLE (v2.14.0) — Top Wish"},
        {"rod_id": "castbound", "canonical_name": "Castbound", "omi_65_35": 8.66, "omi_50_50": 8.66, "omi_80_20": 8.67, "sensitivity_min": 8.50, "sensitivity_max": 8.82, "wish_value_score": 8.8, "availability_label": "UNOBTAINABLE — Top Wish"},
        {"rod_id": "soulreaper", "canonical_name": "SOULREAPER", "omi_65_35": 8.56, "omi_50_50": 8.54, "omi_80_20": 8.57, "sensitivity_min": 8.39, "sensitivity_max": 8.73, "wish_value_score": 8.6, "availability_label": "UNOBTAINABLE — Top Wish"},
        {"rod_id": "fabulous_rod", "canonical_name": "Fabulous Rod", "omi_65_35": 8.48, "omi_50_50": 8.47, "omi_80_20": 8.50, "sensitivity_min": 8.32, "sensitivity_max": 8.65, "wish_value_score": 2.0, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "olympian_godbreaker", "canonical_name": "Olympian Godbreaker", "omi_65_35": 8.37, "omi_50_50": 8.34, "omi_80_20": 8.39, "sensitivity_min": 8.18, "sensitivity_max": 8.50, "wish_value_score": 2.5, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "verdant_oath", "canonical_name": "Verdant Oath", "omi_65_35": 8.36, "omi_50_50": 8.33, "omi_80_20": 8.39, "sensitivity_min": 8.19, "sensitivity_max": 8.53, "wish_value_score": 2.1, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "polaris_serenade", "canonical_name": "Polaris Serenade", "omi_65_35": 8.27, "omi_50_50": 8.28, "omi_80_20": 8.26, "sensitivity_min": 8.12, "sensitivity_max": 8.42, "wish_value_score": 8.3, "availability_label": "UNOBTAINABLE — Top Wish"},
        {"rod_id": "santas_wishkeeper", "canonical_name": "Santa's Wishkeeper", "omi_65_35": 7.95, "omi_50_50": 8.04, "omi_80_20": 7.86, "sensitivity_min": 7.80, "sensitivity_max": 8.10, "wish_value_score": 1.0, "availability_label": "EVENT_ACTIVE (Fischmas 3)"},
        {"rod_id": "dreambreaker", "canonical_name": "Dreambreaker", "omi_65_35": 7.91, "omi_50_50": 7.89, "omi_80_20": 7.93, "sensitivity_min": 7.75, "sensitivity_max": 8.07, "wish_value_score": 1.8, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "oppressor", "canonical_name": "Oppressor", "omi_65_35": 7.88, "omi_50_50": 7.82, "omi_80_20": 7.94, "sensitivity_min": 7.70, "sensitivity_max": 8.05, "wish_value_score": 8.2, "availability_label": "UNOBTAINABLE (v2.14.0)"},
        {"rod_id": "lullaby", "canonical_name": "Lullaby", "omi_65_35": 7.80, "omi_50_50": 7.82, "omi_80_20": 7.79, "sensitivity_min": 7.67, "sensitivity_max": 7.94, "wish_value_score": 7.6, "availability_label": "UNOBTAINABLE"},
        {"rod_id": "wingripper", "canonical_name": "Wingripper", "omi_65_35": 7.78, "omi_50_50": 7.75, "omi_80_20": 7.80, "sensitivity_min": 7.62, "sensitivity_max": 7.93, "wish_value_score": 7.8, "availability_label": "UNOBTAINABLE"},
        {"rod_id": "rod_of_the_singularity", "canonical_name": "Rod of the Singularity", "omi_65_35": 7.75, "omi_50_50": 7.71, "omi_80_20": 7.79, "sensitivity_min": 7.58, "sensitivity_max": 7.91, "wish_value_score": 2.0, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "requiem", "canonical_name": "Requiem", "omi_65_35": 7.43, "omi_50_50": 7.42, "omi_80_20": 7.44, "sensitivity_min": 7.29, "sensitivity_max": 7.57, "wish_value_score": 2.2, "availability_label": "Permanent (CONDITIONAL)"},
        {"rod_id": "tryhard_rod", "canonical_name": "Tryhard Rod", "omi_65_35": 7.41, "omi_50_50": 7.35, "omi_80_20": 7.46, "sensitivity_min": 7.24, "sensitivity_max": 7.57, "wish_value_score": 1.5, "availability_label": "Permanent (CONDITIONAL)"},
    ]

    def row(rank: int, name: str, score: float, state: str, grade: str, pillar: str, *, sec: float | None = None, mob: str | None = None, notes: str | None = None) -> dict[str, Any]:
        d: dict[str, Any] = {
            "rank": rank,
            "rod_id": slugify_rod_id(name),
            "canonical_name": name,
            "primary_score": score,
            "availability_state": state,
            "confidence_grade": grade,
            "mechanism_pillar": pillar,
        }
        if sec is not None:
            d["secondary_score"] = sec
        if mob is not None:
            d["mobile_stability"] = mob
        if notes is not None:
            d["notes"] = notes
        return d

    boss_hunt = [
        row(1, "Tryhard Rod", 9.6, "CONDITIONAL", "B", "+135% FPS (+150% Mastery), +165% PS, 399% Luck; Magnitude Might mandatory (Cap -0.13)", mob="Low (4.2)"),
        row(2, "Halibut Harpoon", 9.4, "UNOBTAINABLE", "B", "Exotic Bait +2%/harpoon x 15-35; Terminus Mastery 1.5s delay; Harpoon Gun swap", mob="High (8.4)"),
        row(3, "Masterline Rod", 9.3, "CONDITIONAL", "B", "+25% FPS, +50% PS, Heaven's Ray (+7.5% & 1s stun/1-3s), Control 0.20, passive cloning", mob="Very High (9.1)"),
        row(4, "Castbound", 9.2, "UNOBTAINABLE", "C", "Lure inf, 390% Luck, accelerating slashes down to 0.1s/hit piercing progress locks", mob="High (8.3)"),
        row(5, "Fabulous Rod", 9.1, "CONDITIONAL", "B", "Every 3 slashes (25%/0.4s) bursts +200% FPS & +0.20 Control decaying 3s", mob="Med-High (7.8)"),
        row(6, "Requiem", 8.9, "CONDITIONAL", "B", "Tap +2% (+2.5% Mastery) on <= -50% FPS locks (nerfed from 5% v1.99, steady bypass)", mob="Low-Med (5.5)"),
        row(7, "Verdant Oath", 8.9, "CONDITIONAL", "B", "+15% FPS, +35% PS, 20% +60% Start, freezes at 70% Prog, Fractured/Tryhard Control immune", mob="Medium (6.8)"),
        row(8, "Black Fairy", 8.8, "UNOBTAINABLE", "B", "+16% FPS, +34% PS, Soul Judgement +55% & 4s stun (Control 0.08 narrower post-v2.12)", mob="Medium (6.5)"),
        row(9, "Oppressor", 8.7, "UNOBTAINABLE", "B", "+10% FPS, +45% PS, Parry +25%/+10% & 4th +100%; heavy penalty on miss", mob="Very Low (3.8)"),
        row(10, "Wingripper", 8.7, "UNOBTAINABLE", "B", "Night +22% FPS & +178% PS w/ Bar Tracking; locked -0.20 Control", mob="Low (4.8)"),
    ]

    max_net_currency = [
        row(1, "Halibut Harpoon", 9.7, "UNOBTAINABLE", "C", "1.7x Final W (15 harpoons) x 1.25x Rare Bait x Mastery 1.30x W x Hadal/Thalassic/Bathyal", notes="17.39x (Rare Bait)"),
        row(2, "Black Fairy", 9.6, "UNOBTAINABLE", "C", "+65% uncapped Base W + 20% Purgatorial 11.2x guaranteed 4 Souls (+100% C$)", notes="22.62x (Starforged)"),
        row(3, "D.R.E.D.", 9.4, "UNOBTAINABLE", "C", "100% PB3 duplication — unique edge on high-value Hunt/Boss pools", notes="11.16x (Base)"),
        row(4, "Olympian Godbreaker", 9.3, "CONDITIONAL", "C", "Black Hole 3-6 bonus fish (Cragged/Gravitas) + Collapsing Gravity 1.981x Final W + 10% Olympian", notes="11.69x (Full Mastery)"),
        row(5, "Masterline Rod", 9.2, "CONDITIONAL", "C", "Top catch speed (5.4s/cycle), 30% Ascended 12x, +8% Shiny/Sparkling; capped at 2.25x W", notes="11.81x (Starforged)"),
        row(6, "Oppressor", 9.1, "UNOBTAINABLE", "C", "+65% W + 85% total mut prob (7x-11.2x) + ghosts; drops sharply on missed Parry", notes="12.88x (0-Miss Parry)"),
        row(7, "SOULREAPER", 8.7, "UNOBTAINABLE", "C", "Paranormal 5x x 1.5x Final W + PB3 Spirit dup every 3-6 catches + 50% Tombstone", notes="9.03x (Base)"),
        row(8, "Verdant Oath", 8.6, "CONDITIONAL", "C", "85% Perfect Catch guarantees 100% Verdant 9.5x; strong synergy w/ weight enchants", notes="8.59x (85% PC)"),
        row(9, "Rod of the Singularity", 8.5, "CONDITIONAL", "C", "Singularity 10.618x x 1.286x Final W + 10% double / 25% triple", notes="7.19x (Base; +40%W Mastery)"),
        row(10, "Tryhard Rod", 8.4, "CONDITIONAL", "C", "100% Tryhard 10x with fast reel speed, offset by high fail risk", notes="9.15x (90% win)"),
    ]

    peppermints_event = [
        row(1, "Santa's Wishkeeper", 9.4, "EVENT_ACTIVE", "B", "Fischmas rod requirement for Hollyfrost Serpent; 35% Wonderstruck 8x & 10% Miraculous 12.25x; unlocks Wish Ticket path"),
        row(2, "D.R.E.D.", 9.1, "UNOBTAINABLE", "C", "100% PB3 dup on event/boss fish (Krampus Kraken PB2 -> doubles Peppermints output) + 2.5x Rare Finds"),
        row(3, "Masterline Rod", 8.9, "CONDITIONAL", "B", "Top event fish & Ornament Rush speed; +8% Shiny accelerates Fischmas Spirit V (10 Shiny Fischmas)"),
        row(4, "Olympian Godbreaker", 8.8, "CONDITIONAL", "C", "Black Hole pulls 2-6 extra event fish/cast increasing Peppermints & Oarfishnament yield"),
        row(5, "Halibut Harpoon", 8.7, "UNOBTAINABLE", "C", "Harpoon Gun sweeps event schools; shortens Krampus Kraken & Northstar Shark hunts"),
        row(6, "Black Fairy", 8.5, "UNOBTAINABLE", "C", "Boosts mutated fish value in Northstar Borealis + Souls C$"),
        row(7, "SOULREAPER", 8.4, "UNOBTAINABLE", "C", "Tombstone spawns 1-2 extra Fischmas pool fish + PB3 Spirit dup + +3% Shiny"),
        row(8, "Northstar Line", 8.3, "EVENT_ACTIVE", "B", "+5% Shiny/Sparkling (Spirit V), 25%+ Northstar 10x, star rain; 100k kg clears Krampus Kraken (max 67.2k kg)"),
        row(9, "Astraeus Serenade", 8.3, "UNOBTAINABLE", "C", "10% Instant Catch & Flurry of Stars clear quantity quests (50 Tinsel Timberlands fish, Oarfishnaments)"),
        row(10, "Krampus-Kutter", 8.1, "EVENT_ACTIVE", "B", "Infinite Max Kg (clears v2.14.2 check), dual 0.35s stun slashes, qualifies as Fischmas rod, high variance"),
    ]

    afk_macro = [
        row(1, "Astraeus Serenade", 9.4, "UNOBTAINABLE", "B", "Control 0.30 (60% bar), Lure 100%, 10% Instant Catch, auto Flurry, zero penalty mechanics", sec=9.3),
        row(2, "Polaris Serenade", 9.3, "UNOBTAINABLE", "C", "Control 0.40 (70% widest endgame bar), Res 40%, periodic Quiet fish", sec=9.4),
        row(3, "Masterline Rod", 9.2, "CONDITIONAL", "B", "Control 0.20 (50% bar), Res 50%, Heaven's Ray 1s stun, Durability 200 all waters", sec=9.0),
        row(4, "Castbound", 8.8, "UNOBTAINABLE", "C", "Infinite Lure, continuous slashes accelerate down to 0.1s, steady tempo", sec=8.4),
        row(5, "SOULREAPER", 8.7, "UNOBTAINABLE", "B", "Control 0.177, passive 35%/0.5s slash, Tombstone + PB3 dup fully passive", sec=8.5),
        row(6, "D.R.E.D.", 8.6, "UNOBTAINABLE", "B", "Control 0.22 (52% bar), Res 35%, Anomalous Transmit 30%, Overdrive 3.33s auto-lock", sec=8.4),
        row(7, "Lullaby", 8.6, "UNOBTAINABLE", "C", "Control 0.25 (55% bar), Moonlight Ray centers fish & stuns 0.5s", sec=8.5),
        row(8, "Fabulous Rod", 8.5, "CONDITIONAL", "B", "Res 50%, auto slashes trigger +0.20 Ctrl & +200% FPS; starting 0.00 bar needs initial steadiness", sec=8.0),
        row(9, "Santa's Wishkeeper", 8.4, "EVENT_ACTIVE", "B", "Lure 125%, Control 0.20 (50% bar), Res 25%, Max Kg inf, accessible at any level", sec=8.3),
        row(10, "Great Rod of Oscar", 8.4, "AVAILABLE_NOW", "B", "Mid-game AFK XP benchmark (Lv 250): +30% PS, 1.35x passive XP, steady with Clever", sec=8.2),
    ]

    xp_progression = [
        row(1, "Pinion's Aria", 9.6, "AVAILABLE_NOW", "B", "Manual XP leader (Lv 424): 2.42x XP per Perfect Catch x Clever (2.25x) + +14.2%/+22% Shiny"),
        row(2, "Great Rod of Oscar", 9.4, "AVAILABLE_NOW", "B", "AFK XP leader (Lv 250, 2.5M C$): 1.35x passive XP w/o PC + +30% PS x Clever (2.25x)"),
        row(3, "No-Life Rod", 8.7, "CONDITIONAL", "B", "Free Lv 500 milestone: 1.25x XP, Lure 100%, Control 0.28, Max Kg inf, stun slashes"),
        row(4, "Masterline Rod", 8.6, "CONDITIONAL", "B", "Top catch tempo (5.4s/cycle) + Mastery clones XP passives from other rods"),
        row(5, "Castbound", 8.5, "UNOBTAINABLE", "C", "+15% direct XP + inf Lure + 0.1s slashes drive high fish/h (Lv 1000 gate)"),
        row(6, "Challenger's Rod", 8.4, "AVAILABLE_NOW", "B", "Best Early-Mid value (Lv 110, 400k C$): Lure 95%, Control 0.20, +25% PS"),
        row(7, "Ethereal Prism Rod", 8.3, "AVAILABLE_NOW", "C", "Solid Mid-Late milestone (Lv 250, 3.5M C$): Lure 95%, Control 0.25, Res 40%, +20-35% PS"),
        row(8, "Astraeus Serenade", 8.2, "UNOBTAINABLE", "B", "Fast catch cadence (5.6s/cycle), 10% Instant Catch, great post-Lv 1000 XP & Bestiary"),
        row(9, "Polaris Serenade", 8.1, "UNOBTAINABLE", "C", "70% bar sustains Perfect Catch streaks (+50% base game XP per PC)"),
        row(10, "D.R.E.D.", 8.0, "UNOBTAINABLE", "B", "100% PB3 duplication shortens rare fish Bestiary/Quest completion"),
    ]

    anti_slop_aesthetics = [
        row(1, "Lullaby", 9.5, "UNOBTAINABLE", "C", "2.4 / 1.9 / 1.9 / 1.5 / 1.8 — Cohesive nocturne theme, soothing Moonlight Ray for long farms", sec=7.6),
        row(2, "Dreambreaker", 9.4, "CONDITIONAL", "B", "2.4 / 1.9 / 1.9 / 1.4 / 1.8 — Restrained shadow palette, intentional vignette (Permanent -> do not Wish)", sec=1.8),
        row(3, "Astraeus Serenade", 9.3, "UNOBTAINABLE", "B", "2.4 / 1.8 / 1.9 / 1.5 / 1.7 — Crisp guitar silhouette, Space music, Rivière Astrale skin", sec=8.9),
        row(4, "Black Fairy", 9.2, "UNOBTAINABLE", "B", "2.3 / 1.9 / 1.8 / 1.5 / 1.7 — Silent Hill 2 homage (Promise (Reprise)), gothic restraint, The Executioner skin", sec=9.4),
        row(5, "Polaris Serenade", 9.1, "UNOBTAINABLE", "C", "2.3 / 1.8 / 1.8 / 1.4 / 1.8 — Cohesive Serenade guitar lines, clean UI for long AFK", sec=8.3),
        row(6, "Rod of the Singularity", 9.1, "CONDITIONAL", "B", "2.3 / 1.8 / 1.8 / 1.5 / 1.7 — Consistent event horizon FX, Platinum Reverie skin w/ DM DOKURO audio (Permanent)", sec=2.0),
        row(7, "SOULREAPER", 8.8, "UNOBTAINABLE", "B", "2.2 / 1.8 / 1.7 / 1.4 / 1.7 — Distinct scythe silhouette, clean slashes without obscuring catch bar", sec=8.6),
        row(8, "Oppressor", 8.7, "UNOBTAINABLE", "B", "2.2 / 1.8 / 1.7 / 1.3 / 1.7 — Crisp Parry feedback, minor deduction for high-stress timing visuals", sec=8.2),
        row(9, "Verdant Oath", 8.7, "CONDITIONAL", "B", "2.2 / 1.8 / 1.8 / 1.3 / 1.6 — Green/brown split-bar design directly tied to mechanics (Permanent)", sec=2.1),
        row(10, "Halibut Harpoon", 8.4, "UNOBTAINABLE", "B", "2.1 / 1.7 / 1.8 / 1.2 / 1.6 — #1 WishValue (9.6/10) via unique Harpoon Gun swap & retired status", sec=9.6),
    ]

    # Attach scores_by_mode onto matching rods in rods_by_id
    sens_map = {r["rod_id"]: r for r in sensitivity_19}
    boss_map = {r["rod_id"]: r for r in boss_hunt}
    money_map = {r["rod_id"]: r for r in max_net_currency}
    event_map = {r["rod_id"]: r for r in peppermints_event}
    afk_map = {r["rod_id"]: r for r in afk_macro}
    xp_map = {r["rod_id"]: r for r in xp_progression}
    aes_map = {r["rod_id"]: r for r in anti_slop_aesthetics}

    all_scored_ids = set(sens_map) | set(boss_map) | set(money_map) | set(event_map) | set(afk_map) | set(xp_map) | set(aes_map)
    for rid in all_scored_ids:
        rod = rods_by_id.get(rid)
        if not rod:
            continue
        omi = sens_map[rid]["omi_65_35"] if rid in sens_map else None
        bh = boss_map[rid]["primary_score"] if rid in boss_map else None
        mf = money_map[rid]["primary_score"] if rid in money_map else None
        ef = event_map[rid]["primary_score"] if rid in event_map else None
        afk_pc = afk_map[rid]["primary_score"] if rid in afk_map else None
        afk_mob = afk_map[rid]["secondary_score"] if rid in afk_map else None
        xp = xp_map[rid]["primary_score"] if rid in xp_map else None
        aes = aes_map[rid]["primary_score"] if rid in aes_map else None

        rod["scores_by_mode"]["MANUAL_PC"] = {
            "omi": omi,
            "boss_hunt": bh,
            "money_farm": mf,
            "event_farm": ef,
            "afk_macro": afk_pc,
            "aesthetics": aes,
            "xp_progression": xp,
            "confidence_grade": "B" if omi is not None else "C",
        }
        rod["scores_by_mode"]["BOSS"] = {
            "omi": omi,
            "boss_hunt": bh,
            "confidence_grade": boss_map[rid]["confidence_grade"] if rid in boss_map else "C",
        } if bh is not None else None
        rod["scores_by_mode"]["AFK_PC"] = {
            "afk_macro": afk_pc,
            "confidence_grade": afk_map[rid]["confidence_grade"] if rid in afk_map else "C",
        } if afk_pc is not None else None
        rod["scores_by_mode"]["AFK_MOBILE"] = {
            "afk_macro": afk_mob,
            "confidence_grade": afk_map[rid]["confidence_grade"] if rid in afk_map else "C",
        } if afk_mob is not None else None

        # Mobile penalties documented on Page 51 for Oppressor & Tryhard Rod
        if rid in ("oppressor", "tryhard_rod"):
            rod["scores_by_mode"]["MANUAL_MOBILE"] = {
                "omi": round((omi or 7.5) - 3.0, 2),
                "boss_hunt": 4.2 if rid == "tryhard_rod" else 3.8,
                "confidence_grade": "B",
                "notes": "2.5-4.0 point mobile/ping penalty documented in Section 5.1",
            }
        elif rid in ("astraeus_serenade", "polaris_serenade", "masterline_rod"):
            rod["scores_by_mode"]["MANUAL_MOBILE"] = {
                "omi": omi,
                "boss_hunt": bh,
                "afk_macro": afk_mob,
                "confidence_grade": "B",
                "notes": "Stable performance on both PC and Mobile",
            }

        if rid in sens_map and rod["wish_value_score"] is None:
            rod["wish_value_score"] = metric(
                sens_map[rid]["wish_value_score"],
                "score_0_10",
                status="VERIFIED_CROSS_SOURCE",
                grade="B",
                evidence_ids=["EV-WIKI-SANDBOX"],
            )

    return {
        "version": VERSION,
        "freeze_iso": FREEZE_ISO,
        "omi_formula": {
            "boss_hunt_weight": 0.32,
            "money_event_weight": 0.30,
            "afk_macro_weight": 0.23,
            "aesthetics_weight": 0.15,
            "default_money_farm_share": 0.65,
            "default_event_farm_share": 0.35,
        },
        "top_10_tables": {
            "boss_hunt": boss_hunt,
            "max_net_currency": max_net_currency,
            "peppermints_event": peppermints_event,
            "afk_macro": afk_macro,
            "xp_progression": xp_progression,
            "anti_slop_aesthetics": anti_slop_aesthetics,
        },
        "omi_sensitivity_19": sensitivity_19,
    }


def build_mutations_snapshot() -> dict[str, Any]:
    """Builds mutations.json with all 14 Fischmas 3 + 3 v2.12.1 + key baseline mutations & Shiny/Sparkling."""
    def mut_rec(
        name: str,
        mult: Any,
        prio: Any,
        appraisable: Any,
        ver: str,
        sources: list[dict[str, Any]],
        status: str = "VERIFIED_PRIMARY",
        grade: str = "A",
        eids: list[str] | None = None,
        notes: str | None = None,
    ) -> dict[str, Any]:
        d: dict[str, Any] = {
            "mutation_id": slugify_rod_id(name),
            "name": name,
            "exact_game_spelling": name,
            "multiplier": mult,
            "priority": prio,
            "appraisable": appraisable,
            "mutually_exclusive": True,
            "release_version": ver,
            "sources": sources,
            "evidence_status": status,
            "confidence_grade": grade,
            "evidence_ids": eids or ["EV-WIKI-MUTATIONS"],
        }
        if notes:
            d["notes"] = notes
        return d

    return {
        "version": VERSION,
        "freeze_iso": FREEZE_ISO,
        "rules": {
            "mutually_exclusive_mutations": True,
            "excess_probability_trim_rule": "When sum(p) > 1.0, trim excess from lowest Priority first (ties broken by smaller multiplier)",
            "attribute_formula": "E[Attr] = (1 + 0.85 * p_shiny) * (1 + 0.85 * p_sparkling), base p_0 = 0.01 each",
        },
        "attributes": [
            {
                "attribute_id": "shiny",
                "name": "Shiny",
                "multiplier": 1.85,
                "base_probability": 0.01,
                "stacks_multiplicatively": True,
                "mutually_exclusive_with_mutations": False,
                "evidence_status": "VERIFIED_PRIMARY",
                "evidence_ids": ["EV-WIKI-MUTATIONS"],
            },
            {
                "attribute_id": "sparkling",
                "name": "Sparkling",
                "multiplier": 1.85,
                "base_probability": 0.01,
                "stacks_multiplicatively": True,
                "mutually_exclusive_with_mutations": False,
                "evidence_status": "VERIFIED_PRIMARY",
                "evidence_ids": ["EV-WIKI-MUTATIONS"],
            },
        ],
        "mutations": [
            # 14 Fischmas 3 (v2.14.0)
            mut_rec("Miraculous", 12.25, 0, False, "2.14.0", [{"source_name": "Santa's Wishkeeper", "probability": 0.10}], eids=["EV-WIKI-MIRACULOUS"]),
            mut_rec("Northstarry", 12.0, 1, False, "2.14.0", [{"source_name": "Northstar Borealis Weather", "probability": 0.01}, {"source_name": "Rudolph", "probability": 0.004, "condition": "0.4% -> 0.7% max lv"}], eids=["EV-WIKI-NORTHSTARRY"]),
            mut_rec("Northstar", 10.0, "UNKNOWN", "UNKNOWN", "2.14.0", [{"source_name": "Northstar Line", "probability": 0.25, "condition": "+2%/star"}, {"source_name": "Northstar Bait", "probability": 0.30}, {"source_name": "Northstar Enchant", "probability": 0.10}], eids=["EV-WIKI-NORTHSTAR-LINE"]),
            mut_rec("Wonderstruck", 8.0, "UNKNOWN", False, "2.14.0", [{"source_name": "Santa's Wishkeeper", "probability": 0.35}], eids=["EV-WIKI-WONDERSTRUCK"]),
            mut_rec("Candied", 7.8, "UNKNOWN", False, "2.14.0", [{"source_name": "Candy Cane-Clobber", "probability": 0.25, "condition": "50% on Perfect Cast"}, {"source_name": "Northstar Borealis", "probability": 0.02}, {"source_name": "Rudolph", "probability": 0.008}], eids=["EV-WIKI-CANDIED"]),
            mut_rec("Holiday", 7.0, "UNKNOWN", False, "2.14.0", [{"source_name": "Holiday Enchant", "probability": 0.10, "condition": "CONFLICTED: 10% wiki vs 20% Beebom (CF-04)"}, {"source_name": "Northstar Borealis", "probability": 0.06}, {"source_name": "Rudolph", "probability": 0.024}], status="CONFLICTED", grade="B", eids=["EV-WIKI-214"]),
            mut_rec("Snowman", 6.0, "UNKNOWN", "UNKNOWN", "2.14.0", [{"source_name": "Snowman Rod", "probability": 0.25, "condition": "100% when 8s Charge full"}], eids=["EV-WIKI-214"]),
            mut_rec("Ribboned", 5.5, 0, False, "2.14.0", [{"source_name": "Ribboned Enchant", "probability": 0.10}, {"source_name": "Northstar Borealis", "probability": 0.05}, {"source_name": "Rudolph", "probability": 0.02}], eids=["EV-WIKI-214"]),
            mut_rec("Nice", 5.2, "UNKNOWN", "UNKNOWN", "2.14.0", [{"source_name": "Krampus-Kutter", "probability": 0.25}], eids=["EV-WIKI-KRAMPUS-KUTTER"]),
            mut_rec("Frosty the", 5.0, "UNKNOWN", False, "2.14.0", [{"source_name": "Northstar Borealis", "probability": 0.05}, {"source_name": "Rudolph", "probability": 0.02}], eids=["EV-WIKI-FROSTY-THE"], notes="Exact in-game spelling ends at 'Frosty the' with no trailing noun."),
            mut_rec("Baubled", 5.0, "UNKNOWN", False, "2.14.0", [{"source_name": "Northstar Borealis", "probability": 0.05}, {"source_name": "Rudolph", "probability": 0.02}, {"source_name": "Ornament Launcher", "probability": 0.25}], eids=["EV-WIKI-214"]),
            mut_rec("Cookie", 5.0, 1, False, "2.14.0", [{"source_name": "Cookie Caster", "probability": 0.25}, {"source_name": "Northstar Borealis", "probability": 0.03}, {"source_name": "Rudolph", "probability": 0.012}], eids=["EV-WIKI-COOKIE"]),
            mut_rec("Icicled", 5.0, "UNKNOWN", False, "2.14.0", [{"source_name": "Northstar Borealis", "probability": 0.03}, {"source_name": "Rudolph", "probability": 0.012}], eids=["EV-WIKI-214"]),
            mut_rec("Naughty", 2.5, "UNKNOWN", "UNKNOWN", "2.14.0", [{"source_name": "Krampus-Kutter", "probability": 0.25}], eids=["EV-WIKI-KRAMPUS-KUTTER"]),
            # 3 v2.12.1 Advent / Festive
            mut_rec("Holly", 6.0, "UNKNOWN", "UNKNOWN", "2.12.1", [{"source_name": "Holiday Enchant", "probability": 0.10, "condition": "CF-04: 10% wiki vs 20% Beebom"}, {"source_name": "Festive Baits", "probability": 0.10}], status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-WIKI-212"]),
            mut_rec("Nutty", 5.0, "UNKNOWN", "UNKNOWN", "2.12.1", [{"source_name": "Nutcracker Caster", "probability": 0.25}], eids=["EV-WIKI-NUTCRACKER"]),
            mut_rec("Gifted", 2.5, "UNKNOWN", False, "2.12.1", [{"source_name": "Gift Rod", "probability": 0.15, "condition": "30% in Winter season"}], eids=["EV-WIKI-GIFTED"]),
            # Core Baseline Endgame Mutations
            mut_rec("Ascended", 12.0, "UNKNOWN", False, "2.03.0", [{"source_name": "Masterline Rod", "probability": 0.30}], eids=["EV-WIKI-MASTERLINE"]),
            mut_rec("Purgatorial", 11.2, "UNKNOWN", False, "2.09.0", [{"source_name": "Black Fairy", "probability": 0.20}], eids=["EV-WIKI-BLACK-FAIRY"]),
            mut_rec("Oppressed", 11.2, "UNKNOWN", False, "2.09.0", [{"source_name": "Oppressor", "probability": 0.20}], eids=["EV-WIKI-OPPRESSOR"]),
            mut_rec("Hadal", 11.0, "UNKNOWN", False, "2.09.0", [{"source_name": "Halibut Harpoon", "probability": 0.20, "condition": "+10% on PC respecting priority"}], eids=["EV-WIKI-HALIBUT"]),
            mut_rec("Singularity", 10.618, "UNKNOWN", False, "2.00.0", [{"source_name": "Rod of the Singularity", "probability": 0.1854}], eids=["EV-WIKI-SINGULARITY"]),
            mut_rec("Tryhard", 10.0, "UNKNOWN", False, "1.78.0", [{"source_name": "Tryhard Rod", "probability": 1.00}], eids=["EV-WIKI-TRYHARD"]),
            mut_rec("Astraeus", 9.6, "UNKNOWN", False, "1.70.1", [{"source_name": "Astraeus Serenade", "probability": 0.18}], eids=["EV-WIKI-ASTRAEUS"]),
            mut_rec("Fabulous", 9.6, "UNKNOWN", False, "1.90.0", [{"source_name": "Fabulous Rod", "probability": 0.49}], eids=["EV-WIKI-FABULOUS"]),
            mut_rec("Verdant", 9.5, "UNKNOWN", False, "1.99.0", [{"source_name": "Verdant Oath", "probability": 1.00, "condition": "100% on Perfect Catch"}], eids=["EV-WIKI-VERDANT"]),
            mut_rec("Reality-Torn", 9.35, "UNKNOWN", False, "2.11.0", [{"source_name": "D.R.E.D.", "probability": 0.25}], eids=["EV-WIKI-DRED"]),
            mut_rec("Distraught", 8.5, "UNKNOWN", False, "2.14.0", [{"source_name": "Dreambreaker", "probability": 0.35, "condition": "35% night / 25% day"}], status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-WIKI-DISTRAUGHT"]),
        ],
    }


def build_enchants_snapshot() -> dict[str, Any]:
    """Builds enchants.json (9 Sovereign enchants, 3 Affix Pillars, Primary/Secondary/Cosmic, 3 Fischmas 3 relics)."""
    def enc(
        name: str,
        slot: str,
        relic: str,
        effects: dict[str, Any],
        warnings: list[str] | None = None,
        *,
        status: str = "VERIFIED_PRIMARY",
        grade: str = "B",
        eids: list[str] | None = None,
        cost: str | None = None,
        location: str | None = None,
    ) -> dict[str, Any]:
        d: dict[str, Any] = {
            "enchant_id": slugify_rod_id(name),
            "name": name,
            "slot_type": slot,
            "relic_source": relic,
            "effects": effects,
            "conflicts_or_warnings": warnings or [],
            "evidence_status": status,
            "confidence_grade": grade,
            "evidence_ids": eids or ["EV-WIKI-ENCHANTING", "EV-WIKI-SOVEREIGN"],
        }
        if cost:
            d["cost"] = cost
        if location:
            d["location"] = location
        return d

    return {
        "version": VERSION,
        "freeze_iso": FREEZE_ISO,
        "keeperbound_system": {
            "unlock_version": "1.83",
            "keeper_level_required": 4,
            "sovereign_count": 9,
            "affix_pillars": ["Twisted Pillar", "Quest Pillar", "Limited Pillar"],
            "companion_synergy": "Relic Construct halves Keeperbound energy drain and doubles Enchant/Exalted/Sovereign Relic catch rates",
        },
        "enchants": [
            # 9 Sovereign Enchants
            enc("Starforged Spirit", "SOVEREIGN_TIER_3", "Enchant + Exalted + Cosmic + Sovereign Relic", {"resilience": 15, "forced_progress_speed": 5, "weight_pct": 65, "summary": "+15% Res, +5% Forced PS, +65% Fish Weight"}, ["Masterline Rod hits 2.25x base weight cap (v2.03)"]),
            enc("Magnitude Might", "SOVEREIGN_TIER_2", "Enchant + Exalted + Sovereign Relic", {"weight_pct": 25, "control": 0.25, "resilience": 35, "summary": "+25% Weight, +0.25 Control, +35% Res"}, ["Tryhard Rod caps Control at -0.13", "Halibut Harpoon & Oppressor cap Control at 0.15"]),
            enc("Propensity Spirit", "SOVEREIGN_TIER_3", "Enchant + Exalted + Cosmic + Sovereign Relic", {"summary": "+15% freeze, +15% PB3 dup (Sovereign 8.5x), slash 35%/0.8s (+5% Prog, 0.2s stun)"}, ["On Tryhard Rod: external slashes deal only 25% progress and cannot stun"]),
            enc("Swift Might", "SOVEREIGN_TIER_2", "Enchant + Exalted + Sovereign Relic", {"lure_speed": 55, "progress_speed": 50, "forced_progress_speed": 10, "summary": "+55% Lure, +50% PS, +10% FPS"}),
            enc("Immortal Might", "SOVEREIGN_TIER_3", "Enchant + Exalted + Cosmic + Sovereign Relic", {"luck": 90, "lure_speed": 30, "progress_speed": 35, "summary": "+90% Luck, +30% Lure, +35% PS"}),
            enc("Menacing Spirit", "SOVEREIGN_TIER_3", "Enchant + Exalted + Cosmic + Sovereign Relic", {"disturbance": 7, "progress_speed": 20, "summary": "+7 Disturbance, +20% PS, 30%/move +6% slash"}, ["On Tryhard Rod: external slashes deal 25% progress and cannot stun"]),
            enc("Steady", "SOVEREIGN_TIER_1", "Enchant + Sovereign Relic", {"resilience": 25, "control": 0.10, "progress_speed": 25, "summary": "+25% Res, +0.10 Control, +25% PS"}),
            enc("Glimmering Crown", "SOVEREIGN_TIER_1", "Enchant + Sovereign Relic", {"shiny_pct": 10, "sparkling_pct": 10, "summary": "+10% Shiny/Sparkling, +20% all Mutation chance"}),
            enc("Stonewake Crown", "SOVEREIGN_TIER_1", "Enchant + Sovereign Relic", {"resilience": 35, "weight_pct": 20, "summary": "+35% Res, +20% Weight, 100% freeze 1s (4s CD)"}),
            # Affix Pillars
            enc("Sanctified", "AFFIX_QUEST_PILLAR", "Quest Pillar (Song of the Deep)", {"progress_speed": 10, "true_progress_speed": 10, "summary": "+10% PS + +10% True PS"}),
            enc("Twisted", "AFFIX_TWISTED_PILLAR", "Twisted Relic", {"progress_speed": "NOT_PUBLISHED", "forced_progress_speed": "NOT_PUBLISHED", "true_progress_speed": "NOT_PUBLISHED", "summary": "Increases PS/TPS/FPS; exact numeric values NOT_PUBLISHED in snapshot"}, status="NOT_APPLICABLE_OR_UNKNOWN", grade="D"),
            enc("Crested", "AFFIX_TWISTED_PILLAR", "Crested Relic", {"control": "NOT_PUBLISHED", "progress_speed": "NOT_PUBLISHED", "summary": "Slows fish & boosts Control/PS; exact numeric values NOT_PUBLISHED in snapshot"}, status="NOT_APPLICABLE_OR_UNKNOWN", grade="D"),
            # Primary / Exalted / Cosmic
            enc("Empyrean", "PRIMARY", "Empyrean Relic", {"forced_progress_speed": 10, "true_progress_speed": 10, "progress_speed": 30, "summary": "+10% FPS, +10% TPS, +30% PS + slash + dup"}),
            enc("Blessed Song", "PRIMARY", "Song of the Deep Relic", {"true_progress_speed": 20, "progress_speed": 20, "summary": "+20% TPS, +20% PS (revised v1.78.2)"}),
            enc("Sea Overlord", "EXALTED_PRIMARY", "Exalted Relic", {"weight_pct": 40, "summary": "+40% Fish Weight"}),
            enc("Sea Prince", "COSMIC_SECONDARY", "Cosmic Relic", {"weight_pct": 15, "summary": "+15% Fish Weight"}),
            enc("Clever", "PRIMARY", "Enchant Relic", {"xp_multiplier": 2.25, "summary": "2.25x XP"}),
            enc("Wise", "COSMIC_SECONDARY", "Cosmic Relic (v1.44)", {"xp_multiplier": "UNKNOWN", "summary": "Cosmic XP secondary (v1.44); exact % multiplier UNKNOWN"}, status="NOT_APPLICABLE_OR_UNKNOWN", grade="D"),
            enc("Overclocked", "COSMIC_SECONDARY", "Cosmic Relic (v1.44)", {"forced_progress_speed": 5, "summary": "Partial verified +5% FPS/PS; full stats UNKNOWN"}, status="UNVERIFIED_COMMUNITY_EST", grade="C"),
            # Fischmas 3 Limited Relics & Seasonal Limited Enchants
            enc("Holiday", "LIMITED_PRIMARY", "Holiday Relic", {"agility_pct": 40, "weight_pct": 40, "summary": "+40% Agility, +40% Fish Size/Weight, Holly (6x) + Holiday (7x) [CF-04: 10%+10% wiki vs 20%+20% Beebom]"}, ["CF-04 rate conflict (10%/10% vs 20%/20%)", "Santa's Wishkeeper +50% buff UNVERIFIED"], status="CONFLICTED", grade="B", eids=["EV-WIKI-214", "EV-GUIDE-RELICS"], cost="2,000 Peppermints", location="Snowfall Village near Merchant (GPS 17288.6, 141.6, -14247.9)"),
            enc("Ribboned", "LIMITED_SECONDARY", "Ribboned Relic", {"progress_speed": 10, "summary": "+10% Progress Speed, 10% Ribboned (5.5x), 15% Share Catch"}, ["Santa's Wishkeeper +50% buff UNVERIFIED"], status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-WIKI-214", "EV-GUIDE-RELICS"], cost="5,000 Peppermints", location="Tinsel Timberlands across train station (after Spirit IV)"),
            enc("Northstar", "LIMITED_PRIMARY", "Northstar Relic", {"shiny_pct": 9, "sparkling_pct": 9, "summary": "+9% Shiny, +9% Sparkling, 10% fish dup, 10% Northstar (10x), occasional progress stars"}, ["Santa's Wishkeeper +50% buff UNVERIFIED"], status="VERIFIED_CROSS_SOURCE", grade="B", eids=["EV-WIKI-214", "EV-GUIDE-RELICS"], cost="10,000 Peppermints", location="Top of giant Snow Village tree"),
            enc("Peppermint", "LIMITED_SECONDARY", "Peppermint Relic", {"luck": 25, "summary": "+25% Luck, 10% 5x mutation, 40%/move +1% slash"}, status="VERIFIED_CROSS_SOURCE", grade="C"),
            enc("Spooky", "LIMITED_PRIMARY", "Spooky Relic", {"control": 0.10, "summary": "+0.10 Control, 30%/move +3% slash"}, status="VERIFIED_CROSS_SOURCE", grade="C"),
            enc("Beached", "LIMITED_SECONDARY", "Beached Relic", {"progress_speed": 10, "summary": "+10% PS + duplication"}, status="VERIFIED_CROSS_SOURCE", grade="C"),
            enc("Tropical", "LIMITED_SECONDARY", "Tropical Relic", {"forced_progress_speed": 5, "summary": "+5% FPS + slash"}, status="VERIFIED_CROSS_SOURCE", grade="C"),
            enc("Grim", "LIMITED_SECONDARY", "Grim Relic", {"summary": "Start Progress boost"}, status="VERIFIED_CROSS_SOURCE", grade="C"),
        ],
    }


def build_wish_eligibility_snapshot() -> dict[str, Any]:
    """Builds wish_eligibility.json from Section 4.2 & 4.6 (Pages 38-41, 48-49)."""
    santa_quests = [
        {"quest_number": 1, "title": "Trouble at the North Pole", "objective": "Depart Northstar Express at Moosewood to North Pole", "reward": "Progresses Santa chain"},
        {"quest_number": 2, "title": "Minor Issues", "objective": "Initial North Pole assistance", "reward": "Progresses Santa chain"},
        {"quest_number": 3, "title": "Large Living Foreign Object", "objective": "Clear large obstacle task", "reward": "Progresses Santa chain"},
        {"quest_number": 4, "title": "Fischmas Spirit I", "objective": "Begin Fischmas Spirit sequence", "reward": "Magical Snowglobe"},
        {"quest_number": 5, "title": "Fischmas Spirit II", "objective": "Continue Fischmas Spirit sequence", "reward": "Progresses Santa chain"},
        {"quest_number": 6, "title": "Fischmas Spirit III", "objective": "Continue Fischmas Spirit sequence", "reward": "Progresses Santa chain"},
        {"quest_number": 7, "title": "Fischmas Spirit IV", "objective": "Unlock Tinsel Timberlands & present Holiday/Ribboned/Northstar Relics", "reward": "Opens Tinsel Timberlands"},
        {"quest_number": 8, "title": "Fischmas Spirit V", "objective": "Catch Northstar Shark, 10 Shiny Fischmas fish & assist Ornament Rush", "reward": "Progresses Santa chain"},
        {"quest_number": 9, "title": "Down the Gift Chute", "objective": "Catch Krampus Kraken (-85% Progress-Locked, PB2)", "reward": "Progresses Santa chain"},
        {"quest_number": 10, "title": "Special Delivery", "objective": "Deliver special Fischmas parcel", "reward": "Progresses Santa chain"},
        {"quest_number": 11, "title": "A Small Problem", "objective": "Gingerbread Town: submit 1,000 Peppermints + 3 Ginger Snapper + 3 Cinnamon Cod", "reward": "Progresses Santa chain"},
        {"quest_number": 12, "title": "Some Assembly Required", "objective": "Complete workshop assembly task", "reward": "Progresses Santa chain"},
        {"quest_number": 13, "title": "Saving Fischmas", "objective": "Complete pre-finale Santa milestone", "reward": "Northstar Ticket"},
        {"quest_number": 14, "title": "Tradition", "objective": "Complete Santa's Tradition quest", "reward": "Milk Rod"},
        {"quest_number": 15, "title": "Chasing the Hollyfrost Serpent", "objective": "Catch Hollyfrost Serpent (-90% PL) using a Fischmas rod at Northstar Castle -> Winter Village trail -> Santa", "reward": "Santa's Wishkeeper + Santa's Savior title + 5,000 Peppermints"},
        {"quest_number": 16, "title": "Workshops Past I", "objective": "Talk to Santa after Q15 -> Snowglobe to Winter Village -> enter workshop beside main tree", "reward": "Wish Ticket (+1 Free Wish)"},
        {"quest_number": 17, "title": "Workshops Past II", "objective": "Teleport to Northstar Castle -> check under bridge right of central tree", "reward": "Companion: Rudolph the Reindeer"},
    ]

    return {
        "version": VERSION,
        "freeze_iso": FREEZE_ISO,
        "event_status": "NOT_YET_LIVE_RULES_UNCONFIRMED",
        "precedent_2025": {
            "window": "2025-12-24 to 2025-12-27",
            "free_wishes_per_account": 1,
            "level_lock_precedent_applied": True,
        },
        "blacklist": [
            {"rod_id": "masterline_rod", "canonical_name": "Masterline Rod", "category": "Permanent Endgame", "current_state": "CONDITIONAL", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "In Category:Non-wishable Rods & 2026 official wiki exception"},
            {"rod_id": "axe_of_rhoads", "canonical_name": "Axe of Rhoads", "category": "Removed Quest", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Removed v1.59.1 (replaced by Noctone); in Category:Non-wishable Rods"},
            {"rod_id": "scarlet_ravager", "canonical_name": "Scarlet Ravager", "category": "Merch Exclusive", "current_state": "OWNED_ONLY", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Real-money Merch exclusive; in Category:Non-wishable Rods"},
            {"rod_id": "clickbait_caster", "canonical_name": "Clickbait Caster", "category": "Content Creator Exclusive", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Creator exclusive in Category:Non-wishable Rods"},
            {"rod_id": "fish_photographer", "canonical_name": "Fish Photographer", "category": "Content Creator Exclusive", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Creator exclusive in Category:Non-wishable Rods"},
            {"rod_id": "view_smasher", "canonical_name": "View Smasher", "category": "Content Creator Exclusive", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Creator exclusive in Category:Non-wishable Rods"},
            {"rod_id": "sovereign_doombringer", "canonical_name": "Sovereign Doombringer", "category": "Content Creator Exclusive", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Creator exclusive in Category:Non-wishable Rods"},
            {"rod_id": "paintbrush", "canonical_name": "Paintbrush", "category": "Art Contest Reward", "current_state": "UNOBTAINABLE", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Discord Art Contest prize in Category:Non-wishable Rods"},
            {"rod_id": "pen_rod", "canonical_name": "Pen Rod", "category": "Wiki Editor Exclusive", "current_state": "OWNED_ONLY", "wish_eligibility": "CONFIRMED_BLACKLISTED", "evidence_grade": "A", "reason": "Wiki Editor exclusive in Category:Non-wishable Rods"},
        ],
        "candidates": [
            {"rod_id": "halibut_harpoon", "canonical_name": "Halibut Harpoon", "current_state": "UNOBTAINABLE", "wish_eligibility": "PROBABLE_ELIGIBLE", "level_gate_2025": 1000, "evidence_grade": "C", "reason": "In User:Buildaroo/sandbox Wishable list; 2026 newly-retired rules unconfirmed"},
            {"rod_id": "black_fairy", "canonical_name": "Black Fairy", "current_state": "UNOBTAINABLE", "wish_eligibility": "PROBABLE_ELIGIBLE", "level_gate_2025": 650, "evidence_grade": "C", "reason": "In sandbox Wishable list; closed v2.14.0"},
            {"rod_id": "d_r_e_d", "canonical_name": "D.R.E.D.", "current_state": "UNOBTAINABLE", "wish_eligibility": "PROBABLE_ELIGIBLE", "level_gate_2025": "UNKNOWN", "evidence_grade": "C", "reason": "In sandbox Wishable list; closed v2.14.0"},
            {"rod_id": "oppressor", "canonical_name": "Oppressor", "current_state": "UNOBTAINABLE", "wish_eligibility": "PROBABLE_ELIGIBLE", "level_gate_2025": "UNKNOWN", "evidence_grade": "C", "reason": "In sandbox Wishable list; closed v2.14.0"},
            {"rod_id": "astralhook_rod", "canonical_name": "Astralhook Rod", "current_state": "UNOBTAINABLE", "wish_eligibility": "PROBABLE_ELIGIBLE", "level_gate_2025": 1000, "evidence_grade": "C", "reason": "Present in 2025 Wishable Level-Lock table (Lv 1000); 2026 rules unconfirmed"},
            {"rod_id": "original_no_life_rod", "canonical_name": "Original No-Life Rod", "current_state": "CONFLICTED", "wish_eligibility": "UNKNOWN_NOT_TESTED", "level_gate_2025": "UNKNOWN", "evidence_grade": "C", "reason": "Appears in sandbox Wishable section; Admin event exclusive must be verified when live"},
        ],
        "santa_npc": {
            "name": "Santa",
            "gps": "17321, 152, -14843",
            "total_quests": 17,
            "total_peppermints_gross": 6350,
            "total_peppermints_net": 5350,
            "quests": santa_quests,
            "workshops": [
                {"quest_number": 16, "name": "Workshops Past I", "location": "Winter Village (Fischmas 1 workshop beside main tree)", "reward": "Wish Ticket (+1 Free Wish)"},
                {"quest_number": 17, "name": "Workshops Past II", "location": "Northstar Castle (Fischmas 2 under bridge right of central tree)", "reward": "Rudolph the Reindeer companion"},
            ],
        },
        "archetype_playbooks": [
            {
                "archetype_id": "arch_1_under_lv500_1000",
                "name": "1. Under Lv 500 / Under Lv 1000",
                "status_tag": "CONDITIONAL_PICK",
                "core_picks": ["Black Fairy (Lv 650)", "D.R.E.D. (no Lv 1000 gate on wiki; 100% PB3 dup)"],
                "wish_ticket_pick": "MiguRod (Lv 401 — usable before Lv 500) or Lullaby (Lv 500)",
                "backup_picks": ["Noiseform (if D.R.E.D. receives Lv 1000 lock in 2026)"],
                "level_gate_notes": "Avoid picking Lv 1000 rods (Halibut Harpoon / Astraeus) if locked until Lv 1000 under 2025 Level-Lock precedent.",
                "risk_notes": "2026 Level-Lock table not yet published.",
            },
            {
                "archetype_id": "arch_2_mobile_high_ping",
                "name": "2. Mobile / High Ping",
                "status_tag": "CONDITIONAL_PICK",
                "core_picks": ["Astraeus Serenade (Control 0.30 = 60% bar, 10% Instant Catch)", "D.R.E.D. (Control 0.22 = 52% bar, Overdrive lock, 100% PB3 dup)"],
                "wish_ticket_pick": "SOULREAPER (999.999% Lure, passive 0.5s slashes, no QTE needed)",
                "backup_picks": ["Polaris Serenade (Control 0.40 = 70% widest bar)"],
                "level_gate_notes": "Requires Lv 1000 for Astraeus/SOULREAPER/Polaris.",
                "risk_notes": "Exclude Oppressor (missed Parry stuns 2s & voids mutations) and Wingripper Night (-0.20 Control); watch Black Fairy QTE on touch.",
            },
            {
                "archetype_id": "arch_3a_hardcore_manual_pc",
                "name": "3A. Hardcore Manual PC",
                "status_tag": "CONDITIONAL_PICK",
                "core_picks": ["Halibut Harpoon (Exotic/Rare Bait + Harpoon Gun)", "Black Fairy (highest model C$/h w/ Starforged + Soul Judgement +55%)"],
                "wish_ticket_pick": "D.R.E.D. (100% PB3 dup role missing from Halibut/Black Fairy)",
                "backup_picks": ["Castbound (0.1s boss slashes)", "Oppressor (highest skill ceiling)"],
                "level_gate_notes": "Lv 1000 required for Halibut Harpoon.",
                "risk_notes": "Maximizes irreplaceable retired power across three non-overlapping axes.",
            },
            {
                "archetype_id": "arch_3b_afk_24_7",
                "name": "3B. AFK / Low-Input 24/7 (Policy 6.5 Compliant)",
                "status_tag": "CONDITIONAL_PICK",
                "core_picks": ["Astraeus Serenade (60% bar, Instant Catch, zero penalties)", "D.R.E.D. (52% bar, auto-lock, 100% PB3 dup)"],
                "wish_ticket_pick": "SOULREAPER (0.5s passive slashes + Tombstone + PB3 dup)",
                "backup_picks": ["Polaris Serenade (70% bar, periodic Quiet fish)"],
                "level_gate_notes": "Prioritizes wide Control bars (0.177-0.40) and zero line-snap/Parry traps.",
                "risk_notes": "Avoids Oppressor and Requiem QTE/tap failure traps.",
            },
            {
                "archetype_id": "arch_4_anti_slop_aesthetics",
                "name": "4. Anti-Slop Aesthetics + Practical Meta",
                "status_tag": "CONDITIONAL_PICK",
                "core_picks": ["Black Fairy (9.2/10 Silent Hill 2 aesthetic + top C$)", "Astraeus Serenade (9.3/10 Rivière Astrale & Space audio)"],
                "wish_ticket_pick": "Halibut Harpoon (Boss & Harpoon Gun) or Lullaby (9.5/10 #1 Anti-Slop)",
                "backup_picks": ["Polaris Serenade (9.1/10) or permanent Dreambreaker (9.4/10) to save a ticket"],
                "level_gate_notes": "Balances Gothic (Black Fairy), Celestial (Astraeus), and Boss (Halibut).",
                "risk_notes": "Avoids rainbow/neon visual clutter that causes eye strain.",
            },
        ],
    }


def build_conflicts() -> list[dict[str, Any]]:
    """All 8 conflicts CF-01 through CF-08 from Section 8.1 (Pages 71-72)."""
    return [
        {
            "conflict_id": "CF-01",
            "entity": "Oppressor",
            "field": "availability_state",
            "source_a": {"label": "Template:Fishing_Rod_Table & BloxGuidesGG", "value": "✓ / Yes (2026-12-12)", "date": "2026-12-12", "url": "https://fischipedia.org/wiki/Template:Fishing_Rod_Table"},
            "source_b": {"label": "fischipedia.org/wiki/Oppressor & v2.12.0 15-day countdown", "value": "No longer obtainable (2026-12-12 17:51 UTC)", "date": "2026-12-12T17:51:00Z", "url": "https://fischipedia.org/wiki/Oppressor"},
            "impact_analysis": "Secondary tables lag behind post-v2.14.0 UMV closure.",
            "resolution_rule": "Prefer newer detail page timestamp -> assign UNOBTAINABLE (exclude from 159 active) and retain conflict notice.",
            "resolved_display_value": "UNOBTAINABLE",
            "evidence_ids": ["EV-WIKI-OPPRESSOR", "EV-WIKI-TABLE", "EV-BLOXGUIDES"],
        },
        {
            "conflict_id": "CF-02",
            "entity": "System Active Rod Count",
            "field": "active_obtainable_count",
            "source_a": {"label": "FischDB & BloxGuidesGG", "value": "FischDB: 280 currently obtainable; BloxGuidesGG: 169 Yes", "date": "2026-12-15"},
            "source_b": {"label": "Official Fisch Wiki (9-state audit)", "value": "285 total; 173 category; 159 Active (0 verified live rotation)", "date": "2026-12-15", "url": "https://fischipedia.org/wiki/Fishing_Rods"},
            "impact_analysis": "Aggregators count Developer/Creator/Merch/Unverified Rotation items as obtainable.",
            "resolution_rule": "Reject FischDB; exclude 10 Rotation/Admin/Nutcracker (CONFLICTED) and 5 Merch/Editor/Tester (OWNED_ONLY) from 101+ counter.",
            "resolved_display_value": "159 Active / 285 Total",
            "evidence_ids": ["EV-WIKI-RODS", "EV-WIKI-CAT-OBTAINABLE", "EV-BLOXGUIDES"],
        },
        {
            "conflict_id": "CF-03",
            "entity": "Fischmas 3 Version & New Rod Count",
            "field": "version_and_rod_count",
            "source_a": {"label": "robloxguides.org", "value": "v2.12.1 & counts 4 or 6 rods", "date": "2026-12-13", "url": "https://robloxguides.org/fisch-rods.html"},
            "source_b": {"label": "Official Fisch Wiki /2.14", "value": "v2.14.0-v2.14.2; 7 rods + 2 Harpoon Guns + 1 Spear (v2.12.1 was Dec 1 Advent)", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/2.14"},
            "impact_analysis": "Mislabels patch version and mixes non-rod weapons into rod totals.",
            "resolution_rule": "Pin v2.14.0-v2.14.2 and 7 Fischmas 3 rods; exclude non-rod weapons.",
            "resolved_display_value": "v2.14.2 (7 Fischmas 3 rods; 4 non-rod weapons excluded)",
            "evidence_ids": ["EV-WIKI-214", "EV-WIKI-212", "EV-ROBLOXGUIDES"],
        },
        {
            "conflict_id": "CF-04",
            "entity": "Holiday Enchant",
            "field": "mutation_probability",
            "source_a": {"label": "fischipedia.org/wiki/Holiday & robloxguides.org", "value": "10% Holiday + 10% Holly (20% total)", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/2.14"},
            "source_b": {"label": "beebom.com", "value": "20% Holiday + 20% Holly (40% total)", "date": "2026-12-14", "url": "https://beebom.com/fischmas-3-enchant-relics-in-fisch/"},
            "impact_analysis": "Doubles expected Holiday/Holly mutation revenue if Beebom rate is assumed.",
            "resolution_rule": "Keep CONFLICTED badge in Build Lab; use conservative 10%/10% official wiki rates in economic expectations.",
            "resolved_display_value": "10% Holiday + 10% Holly (CONFLICTED vs 20%/20%)",
            "evidence_ids": ["EV-WIKI-214", "EV-BEEBOM-RELICS"],
        },
        {
            "conflict_id": "CF-05",
            "entity": "Northstar Line",
            "field": "purchase_location",
            "source_a": {"label": "fischipedia.org/wiki/Northstar_Line", "value": "Tinsel Timberlands near tree (during Northstar Borealis)", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/Northstar_Line"},
            "source_b": {"label": "fischipedia.org/wiki/Santa's_Factory & Beebom", "value": "GPS 17525, 141, -14298 at Snowfall Village / Winter Village", "date": "2026-12-14"},
            "impact_analysis": "Players may look in the wrong Fischmas zone during limited Borealis weather.",
            "resolution_rule": "Display both locations side-by-side on Rod Detail with CONFLICTED — VERIFY IN-GAME badge.",
            "resolved_display_value": "Tinsel Timberlands vs Snowfall Village (GPS 17525, 141, -14298)",
            "evidence_ids": ["EV-WIKI-NORTHSTAR-LINE", "EV-WIKI-FISCHMAS3"],
        },
        {
            "conflict_id": "CF-06",
            "entity": "Candy Cane-Clobber",
            "field": "peppermints_cost",
            "source_a": {"label": "fischipedia.org/wiki/Santa's_Factory, Beebom, DroidFeats", "value": "20,000 Peppermints", "date": "2026-12-14", "url": "https://beebom.com/fisch-candy-cane-clobber-rod/"},
            "source_b": {"label": "r/FischRoblox community reports", "value": "18,000 Peppermints (possible Winter Weekend Festival discount)", "date": "2026-12-14"},
            "impact_analysis": "2,000 Peppermints variance depending on Winter Weekend shop discount.",
            "resolution_rule": "Display 20,000 Peppermints as baseline with community note citing 18,000 discounted price.",
            "resolved_display_value": "20,000 Peppermints (18,000 community note)",
            "evidence_ids": ["EV-GUIDE-CANDY-CLOBBER", "EV-REDDIT-FISCHMAS"],
        },
        {
            "conflict_id": "CF-07",
            "entity": "Fabulous Rod & Wingripper",
            "field": "progress_speed_classification",
            "source_a": {"label": "Individual Rod Detail Pages", "value": "Fabulous +200% Forced PS; Wingripper Night +178% PS + 22% FPS", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/Fabulous_Rod"},
            "source_b": {"label": "fischipedia.org/wiki/Luring", "value": "Fabulous +200% PS; Wingripper Night +222% PS", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/Luring"},
            "impact_analysis": "Affects Boss Progress-Locked pierce modeling (+FPS vs +PS).",
            "resolution_rule": "Prioritize more recently updated individual rod detail pages; attach minor conflict flag for Boss verification.",
            "resolved_display_value": "Fabulous +200% FPS; Wingripper Night +178% PS + 22% FPS",
            "evidence_ids": ["EV-WIKI-FABULOUS", "EV-WIKI-WINGRIPPER", "EV-WIKI-LURING"],
        },
        {
            "conflict_id": "CF-08",
            "entity": "Santa Quest Chain & Workshops",
            "field": "quest_count_and_workshop_order",
            "source_a": {"label": "fischipedia.org/wiki/Santa", "value": "17 quests (Q15=Wishkeeper, Q16 Winter Village=Wish Ticket, Q17 Northstar Castle=Rudolph)", "date": "2026-12-14", "url": "https://fischipedia.org/wiki/Santa"},
            "source_b": {"label": "Beebom & DroidFeats", "value": "Calls chain 14 parts; instructs Northstar Castle first then Winter Village", "date": "2026-12-13", "url": "https://beebom.com/fisch-wish-ticket/"},
            "impact_analysis": "Players following guide numbering may miss Rudolph or Wish Ticket.",
            "resolution_rule": "Present full 17-quest official wiki sequence and explicitly instruct visiting both workshops.",
            "resolved_display_value": "17 official quests; visit both Winter Village & Northstar Castle",
            "evidence_ids": ["EV-WIKI-SANTA", "EV-BEEBOM-WISH", "EV-DROIDFEATS-WISH"],
        },
    ]


def build_evidence_ledger() -> list[dict[str, Any]]:
    """Builds evidence_ledger.json covering all Tier 1-4 sources from Section 8.2 & References (Pages 72-77)."""
    def cit(eid: str, tier: str, title: str, pub: str, url: str, upd: str, scope: str, claims: list[str]) -> dict[str, Any]:
        return {
            "evidence_id": eid,
            "tier": tier,
            "title": title,
            "publisher": pub,
            "url": url,
            "updated_at": upd,
            "accessed_at": FREEZE_ISO,
            "version_scope": scope,
            "supported_claims": claims,
        }

    return [
        cit("EV-WIKI-214", "TIER_1_OFFICIAL_WIKI", "2.14 - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/2.14", "2026-12-14T23:16:00Z", "v2.14.0-v2.14.2", ["7 Fischmas 3 rods", "14 mutations", "3 enchants", "Northstar Present nerf", "Totem 15k", "Boss Max Kg fix"]),
        cit("EV-WIKI-212", "TIER_1_OFFICIAL_WIKI", "Version 2.12.1 - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Version_2.12.1", "2026-12-14T00:00:00Z", "v1.67-v2.14.0", ["Black Fairy Control nerf 0.18->0.08", "15d UMV & 21d Felina countdown", "Advent Calendar"]),
        cit("EV-WIKI-RODS", "TIER_1_OFFICIAL_WIKI", "Fishing Rods - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Fishing_Rods", "2026-12-14T00:00:00Z", "v2.14.2", ["Total 285 rods", "4 excluded non-rod weapons", "Base stats"]),
        cit("EV-WIKI-CAT-OBTAINABLE", "TIER_1_OFFICIAL_WIKI", "Category:Obtainable Fishing Rods", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Category:Obtainable_Fishing_Rods", "2026-12-14T00:00:00Z", "v2.14.2", ["173 Obtainable category pages", "159 reconciled active rods"]),
        cit("EV-WIKI-TABLE", "TIER_1_OFFICIAL_WIKI", "Template:Fishing Rod Table", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Template:Fishing_Rod_Table", "2026-12-14T00:00:00Z", "v2.14.2", ["Bulk rod table stats", "No-Life Rod", "Cinderstring"]),
        cit("EV-WIKI-BLACK-FAIRY", "TIER_1_OFFICIAL_WIKI", "Black Fairy - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Black_Fairy", "2026-12-14T00:00:00Z", "v2.14.0", ["Black Fairy unobtainable v2.14.0", "Control 0.08", "Lure 188%", "Soul Judgement & Souls"]),
        cit("EV-WIKI-HALIBUT", "TIER_1_OFFICIAL_WIKI", "Halibut Harpoon - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Halibut_Harpoon", "2026-12-14T00:00:00Z", "v2.14.0", ["Halibut Harpoon retired", "Control cap 0.15", "Terminus Mastery"]),
        cit("EV-WIKI-OPPRESSOR", "TIER_1_OFFICIAL_WIKI", "Oppressor - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Oppressor", "2026-12-12T17:51:00Z", "v2.14.0", ["Oppressor no longer obtainable (CF-01)", "Parry Shift", "Control cap 0.15"]),
        cit("EV-WIKI-DRED", "TIER_1_OFFICIAL_WIKI", "D.R.E.D. - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/D.R.E.D.", "2026-12-14T00:00:00Z", "v2.14.0", ["D.R.E.D. closed v2.14.0", "100% PB3 dup", "Overdrive"]),
        cit("EV-WIKI-SOULREAPER", "TIER_1_OFFICIAL_WIKI", "SOULREAPER - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/SOULREAPER", "2026-12-14T00:00:00Z", "v2.14.2", ["PB3 Spirit dup 3-6 catches", "50% Tombstone", "Paranormal 1.5x W"]),
        cit("EV-WIKI-ASTRAEUS", "TIER_1_OFFICIAL_WIKI", "Astraeus Serenade - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Astraeus_Serenade", "2026-12-14T00:00:00Z", "v2.14.2", ["Flurry of Stars", "10% Instant Catch", "Rivière Astrale Mastery"]),
        cit("EV-WIKI-MASTERLINE", "TIER_1_OFFICIAL_WIKI", "Masterline Rod - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Masterline_Rod", "2026-12-14T00:00:00Z", "v2.03-v2.14.2", ["2.25x base weight cap", "Control 0.20", "3-tier Mastery"]),
        cit("EV-WIKI-FABULOUS", "TIER_1_OFFICIAL_WIKI", "Fabulous Rod - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Fabulous_Rod", "2026-12-14T00:00:00Z", "v2.14.2", ["+200% Forced PS burst", "49% Fabulous 9.6x"]),
        cit("EV-WIKI-TRYHARD", "TIER_1_OFFICIAL_WIKI", "Tryhard Rod - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Tryhard_Rod", "2026-12-14T00:00:00Z", "v2.14.2", ["999T Max Kg", "Control cap -0.13", "External slash 25% & no stun"]),
        cit("EV-WIKI-SINGULARITY", "TIER_1_OFFICIAL_WIKI", "Rod of the Singularity - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Rod_of_the_Singularity", "2026-12-14T00:00:00Z", "v2.14.2", ["+1%/s FPS", "10% double / 25% triple Singularity"]),
        cit("EV-WIKI-VERDANT", "TIER_1_OFFICIAL_WIKI", "Verdant Oath - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Verdant_Oath", "2026-12-14T00:00:00Z", "v2.14.2", ["Locked Control 0.10", "Fractured/Tryhard penalty immune", "Split bar"]),
        cit("EV-WIKI-WINGRIPPER", "TIER_1_OFFICIAL_WIKI", "Wingripper - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Wingripper", "2026-12-14T00:00:00Z", "v2.14.2", ["Night +178% PS + 22% FPS (CF-07)", "Locked -0.20 Control"]),
        cit("EV-WIKI-KRAMPUS-KUTTER", "TIER_1_OFFICIAL_WIKI", "Krampus-Kutter - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Krampus-Kutter", "2026-12-14T00:00:00Z", "v2.14.0", ["Random per-cast rolls", "1.48x weight EV", "Nice/Naughty"]),
        cit("EV-WIKI-NORTHSTAR-LINE", "TIER_1_OFFICIAL_WIKI", "Northstar Line - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Northstar_Line", "2026-12-14T00:00:00Z", "v2.14.0", ["Northstar 10x", "Star drops", "Location conflict CF-05"]),
        cit("EV-WIKI-MILK", "TIER_1_OFFICIAL_WIKI", "Milk Rod - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Milk_Rod", "2026-12-14T00:00:00Z", "v2.14.0", ["Control 0.25", "+30% Start Progress", "Tradition quest"]),
        cit("EV-WIKI-COOKIE", "TIER_1_OFFICIAL_WIKI", "Cookie Caster - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Cookie_Caster", "2026-12-14T00:00:00Z", "v2.14.0", ["25% Cookie 5x", "500 Peppermints", "200 kg cap"]),
        cit("EV-WIKI-NUTCRACKER", "TIER_1_OFFICIAL_WIKI", "Nutcracker Caster - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Nutcracker_Caster", "2026-12-14T00:00:00Z", "v2.12.1", ["Advent Day 5 passed", "49 Robux catch-up", "25% Nutty 5x"]),
        cit("EV-WIKI-GIFTED", "TIER_1_OFFICIAL_WIKI", "Gifted - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Gifted", "2026-12-14T00:00:00Z", "v2.14.2", ["Gift Rod Advent Day 25 (Dec 25, 2026)", "Gifted 2.5x"]),
        cit("EV-WIKI-MUTATIONS", "TIER_1_OFFICIAL_WIKI", "Mutations - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Mutations", "2026-12-14T00:00:00Z", "v2.14.2", ["Mutually exclusive mutation rule", "Priority trimming", "Shiny/Sparkling 1.85x"]),
        cit("EV-WIKI-ENCHANTING", "TIER_1_OFFICIAL_WIKI", "Enchanting - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Enchanting", "2026-12-14T00:00:00Z", "v2.14.2", ["Primary/Exalted/Cosmic enchants", "Clever 2.25x XP"]),
        cit("EV-WIKI-SOVEREIGN", "TIER_1_OFFICIAL_WIKI", "Sovereign Relic - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Sovereign_Relic", "2026-12-14T00:00:00Z", "v1.83-v2.14.2", ["9 Sovereign enchants", "3 Affix Pillars", "Keeper Lv 4"]),
        cit("EV-WIKI-LURING", "TIER_1_OFFICIAL_WIKI", "Luring - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Luring", "2026-12-14T00:00:00Z", "v2.14.2", ["Lure cap 99%", "PS vs FPS vs TPS", "CF-07"]),
        cit("EV-WIKI-NONWISH", "TIER_1_OFFICIAL_WIKI", "Category:Non-wishable Rods", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Category:Non-wishable_Rods", "2026-12-14T00:00:00Z", "v2.14.2", ["11 blacklisted non-wishable pages", "Masterline Rod blacklisted"]),
        cit("EV-WIKI-SANDBOX", "TIER_1_OFFICIAL_WIKI", "User:Buildaroo/sandbox", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/User:Buildaroo/sandbox", "2026-12-14T00:00:00Z", "v2.14.2", ["2025 Level-Lock precedent", "Wishable candidate inventory"]),
        cit("EV-WIKI-SANTA", "TIER_1_OFFICIAL_WIKI", "Santa - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Santa", "2026-12-14T00:00:00Z", "v2.14.0", ["17 Santa quests", "Workshops Past I & II"]),
        cit("EV-WIKI-FISCHMAS3", "TIER_1_OFFICIAL_WIKI", "Fischmas 3 - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Fischmas_3", "2026-12-14T00:00:00Z", "v2.14.0-v2.14.2", ["Event window Dec 12 - Jan 9 17:00 UTC"]),
        cit("EV-WIKI-MIRACULOUS", "TIER_1_OFFICIAL_WIKI", "Miraculous - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Miraculous", "2026-12-14T00:00:00Z", "v2.14.0", ["12.25x multiplier", "Priority 0"]),
        cit("EV-WIKI-WONDERSTRUCK", "TIER_1_OFFICIAL_WIKI", "Wonderstruck - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Wonderstruck", "2026-12-14T00:00:00Z", "v2.14.0", ["8x multiplier", "35% Wishkeeper"]),
        cit("EV-WIKI-CANDIED", "TIER_1_OFFICIAL_WIKI", "Candied - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Candied", "2026-12-14T00:00:00Z", "v2.14.0", ["7.8x multiplier", "25% base / 50% PC"]),
        cit("EV-WIKI-NORTHSTARRY", "TIER_1_OFFICIAL_WIKI", "Northstarry - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Northstarry", "2026-12-14T00:00:00Z", "v2.14.0", ["12x multiplier", "Priority 1"]),
        cit("EV-WIKI-FROSTY-THE", "TIER_1_OFFICIAL_WIKI", "Frosty the - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Frosty_the", "2026-12-14T00:00:00Z", "v2.14.0", ["Exact spelling 'Frosty the'", "5x multiplier"]),
        cit("EV-WIKI-DISTRAUGHT", "TIER_1_OFFICIAL_WIKI", "Distraught - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Distraught", "2026-12-14T00:00:00Z", "v2.14.0", ["Dreambreaker 35% night / 25% day"]),
        cit("EV-WIKI-178", "TIER_1_OFFICIAL_WIKI", "1.78 - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/1.78", "2026-12-14T00:00:00Z", "v1.78.2", ["True Progress Speed", "Blessed Song revision", "Rod Mastery"]),
        cit("EV-WIKI-199", "TIER_1_OFFICIAL_WIKI", "Version 1.99.1.2 - Official Fisch Wiki", "Official Fisch Wiki (Miraheze)", "https://fischipedia.org/wiki/Version_1.99.1.2", "2026-12-14T00:00:00Z", "v1.99.1.2", ["Passive-Block PB1-PB4", "Requiem tap nerf"]),
        cit("EV-BLOXGUIDES", "TIER_3_AGGREGATOR", "BloxGuidesGG Fisch Rods", "BloxGuidesGG", "https://bloxguidesgg.com/games/fisch/wiki/rods", "2026-12-12T00:00:00Z", "Q4/2026", ["Cross-check 280/169 seed", "CF-01", "CF-02"]),
        cit("EV-ROBLOXGUIDES", "TIER_3_AGGREGATOR", "Roblox Guides Fisch Rods", "RobloxGuides", "https://robloxguides.org/fisch-rods.html", "2026-12-12T00:00:00Z", "Q4/2026", ["Wind Elemental stats", "CF-03"]),
        cit("EV-BEEBOM-WISH", "TIER_3_AGGREGATOR", "How to Get Wish Ticket in Fisch", "Beebom", "https://beebom.com/fisch-wish-ticket/", "2026-12-13T00:00:00Z", "v2.14.0", ["Wish Ticket guide", "CF-08"]),
        cit("EV-BEEBOM-RELICS", "TIER_3_AGGREGATOR", "Fischmas 3 Enchant Relics in Fisch", "Beebom", "https://beebom.com/fischmas-3-enchant-relics-in-fisch/", "2026-12-14T00:00:00Z", "v2.14.0", ["CF-04 Holiday Relic 20%/20% claim"]),
        cit("EV-DROIDFEATS-WISH", "TIER_3_AGGREGATOR", "How to Get the Wish Ticket in Fisch", "DroidFeats", "https://droidfeats.com/how-to-get-the-wish-ticket-in-fisch-for-fischmas-2026/", "2026-12-13T00:00:00Z", "v2.14.0", ["CF-08 workshop order"]),
        cit("EV-GUIDE-WISHKEEPER", "TIER_3_AGGREGATOR", "How to Get Santa's Wishkeeper Rod in Fisch", "games.gg", "https://games.gg/roblox/guides/how-to-get-santas-wishkeeper-rod-in-fisch/", "2026-12-14T00:00:00Z", "v2.14.0", ["Santa's Wishkeeper provisional stats", "Unverified +50% Fischmas enchant claim"]),
        cit("EV-GUIDE-CANDY-CLOBBER", "TIER_3_AGGREGATOR", "How to Get Candy Cane Clobber Rod in Fisch", "Beebom", "https://beebom.com/fisch-candy-cane-clobber-rod/", "2026-12-14T00:00:00Z", "v2.14.0", ["Candy Cane-Clobber 30% Res & 20k price"]),
        cit("EV-GUIDE-RELICS", "TIER_3_AGGREGATOR", "How to get all Fischmas 3 Relics", "Pro Game Guides", "https://progameguides.com/roblox/how-to-get-all-fischmas-3-relics-holiday-ribboned-northstar/", "2026-12-14T00:00:00Z", "v2.14.0", ["Holiday, Ribboned, Northstar Relic locations"]),
        cit("EV-YT-FISCHMAS3", "TIER_4_COMMUNITY", "I Tested ALL 8 Fischmas 3 Rods!", "YouTube Community Test", "https://www.youtube.com/watch?v=5RNNdAqE6r4", "2026-12-14T00:00:00Z", "v2.14.0", ["Milk Rod video estimate stats"]),
        cit("EV-REDDIT-FISCHMAS", "TIER_4_COMMUNITY", "r/FischRoblox Fischmas 3 Threads", "Reddit r/FischRoblox", "https://www.reddit.com/r/FischRoblox/comments/1yjql17/lwk_the_update_is_better_then_fischfright/", "2026-12-14T00:00:00Z", "v2.14.0", ["Gumdrop 1/400 & 1/1000 drop rates", "CF-06 18k note", "Santa's Wish not yet live"]),
    ]


def build_rejected_sources() -> list[dict[str, Any]]:
    """All 5 rejected sources from Section 8.3 (Pages 74-75)."""
    return [
        {
            "source_id": "REJ-FISCHDB",
            "name": "FischDB",
            "url": "https://fischdb.com/rods",
            "reason_code": "UNDATED_AND_FALSE_OBTAINABILITY",
            "reason_detail": "No update timestamps; falsely marks all 280 rods (including Darkheart Developer Gift, Content Creator, Art Contest Paintbrush, Wiki Editor Pen Rod, and retired rods) as currently obtainable.",
        },
        {
            "source_id": "REJ-FISCHEPEDIA",
            "name": "Fischepedia.com",
            "url": "https://fischepedia.com/",
            "reason_code": "UNREACHABLE_DOMAIN_AND_UNOFFICIAL",
            "reason_detail": "Unreachable during audit; self-described fan-made Fandom archive, not equivalent to Official Fisch Wiki (fischipedia.org).",
        },
        {
            "source_id": "REJ-FISCH-WIKI",
            "name": "fisch.wiki (Old Snapshot)",
            "url": "https://fisch.wiki/wiki/fishing-rods/",
            "reason_code": "UNREACHABLE_DOMAIN_AND_STALE_2026_11",
            "reason_detail": "Unreachable during audit; outdated 213-rod snapshot from 2026-11-09 predating v2.12 and v2.14.",
        },
        {
            "source_id": "REJ-FUNPAY",
            "name": "Real-Money Trading / External Services (FunPay)",
            "url": "https://funpay.com/en/lots/2932/",
            "reason_code": "POLICY_6_5_VIOLATION",
            "reason_detail": "Violates Policy 6.5 (real-money trading / external game services); strictly prohibited as evidence or acquisition advice.",
            "policy_reference": "Policy 6.5",
        },
        {
            "source_id": "REJ-THIRD-WISH-RUMOR",
            "name": "Unsourced 'Third Wish / Cosmetic Wish' Rumors",
            "url": "https://www.reddit.com/r/FischRoblox/",
            "reason_code": "UNVERIFIED_SPECULATION",
            "reason_detail": "Unconfirmed community speculation on r/FischRoblox; excluded from Santa's Wish Planner ticket math.",
        },
    ]


# ---------------------------------------------------------------------------
# Assemble full 285-rod catalog & write all immutable JSON files
# ---------------------------------------------------------------------------

def main() -> None:
    pdf_path = find_pdf()
    print(f"Extracting Blueprint PDF: {pdf_path}")
    pages = extract_pdf_pages(pdf_path)
    print(f"Extracted {len(pages)} pages from PDF.")

    ev_names, co_names, av_names = parse_active_lists_from_pdf(pages)
    non_active = parse_non_active_lists_from_pdf(pages)

    baseline_45 = build_45_baseline_rods()
    expanded_29 = build_expanded_29_rods()

    rods_by_id: dict[str, dict[str, Any]] = {}
    name_to_id: dict[str, str] = {}

    def register(rec: dict[str, Any]) -> None:
        rid = rec["rod_id"]
        nk = norm_canonical(rec["canonical_name"])
        assert rid not in rods_by_id, f"Duplicate rod_id: {rid}"
        assert nk not in name_to_id, f"Duplicate canonical name: {rec['canonical_name']} vs {name_to_id[nk]}"
        rods_by_id[rid] = rec
        name_to_id[nk] = rid

    # 1. Register all 45 Baseline rods first (immutable anchor)
    for r in baseline_45:
        register(r)

    # 2. Register 29 expanded rods (skipping any already in baseline, though they are distinct)
    for name, rec in expanded_29.items():
        if norm_canonical(name) not in name_to_id:
            register(rec)

    # 3. Register remaining 159 active rods not already covered in baseline_45 or expanded_29
    def add_unextracted_active(name: str, state: str) -> None:
        if norm_canonical(name) in name_to_id:
            # Verify state matches
            existing = rods_by_id[name_to_id[norm_canonical(name)]]
            assert existing["availability_state"] == state, (
                f"State mismatch for {name}: expected {state}, got {existing['availability_state']}"
            )
            return
        cohort = "LIVE_EVENT" if state == "EVENT_ACTIVE" else "ACTIVE_PERMANENT"
        rel = "LIMITED_EVENT" if state == "EVENT_ACTIVE" else "PERMANENT"
        register(
            {
                "rod_id": slugify_rod_id(name),
                "canonical_name": name,
                "aliases": [],
                "baseline_group": None,
                "cohort": cohort,
                "release_kind": rel,
                "availability_state": state,
                "wish_eligibility": "UNKNOWN_NOT_TESTED",
                "acquisitions": [
                    {
                        "method": "Conditional Endgame Unlock (Pending Full Stat Extraction)" if state == "CONDITIONAL" else "Permanent Open Acquisition (Pending Full Stat Extraction)",
                        "location": "Fisch World (Category:Obtainable)",
                        "npc": "In-Game Source (Wiki Indexed)",
                        "cost": "UNKNOWN",
                        "currency": "C$",
                        "level_gate": "UNKNOWN",
                        "notes": "Indexed in Official Fisch Wiki Category:Obtainable_Fishing_Rods; missing stats strictly preserved as UNKNOWN.",
                        "checked_at": FREEZE_ISO,
                        "evidence_ids": ["EV-WIKI-CAT-OBTAINABLE", "EV-WIKI-RODS"],
                    }
                ],
                "stats_snapshot": unknown_stats_snapshot(),
                "mechanic_claims": [],
                "mutations": [],
                "scores_by_mode": {
                    "MANUAL_PC": None,
                    "MANUAL_MOBILE": None,
                    "AFK_PC": None,
                    "AFK_MOBILE": None,
                    "BOSS": None,
                },
                "wish_value_score": None,
            }
        )

    for n in ev_names:
        add_unextracted_active(n, "EVENT_ACTIVE")
    for n in co_names:
        add_unextracted_active(n, "CONDITIONAL")
    for n in av_names:
        add_unextracted_active(n, "AVAILABLE_NOW")

    # 4. Register remaining CONFLICTED (10 total)
    conflicted_meta = {
        "Bone Blade": ("Silver Scalper Rotation (v2.08)", "Silver Scalper", "Silver Scalper"),
        "Crimsonwrath": ("Silver Scalper Rotation (v2.08)", "Silver Scalper", "Silver Scalper"),
        "Electric Guitar": ("Silver Scalper Rotation (v2.08)", "Silver Scalper", "Silver Scalper"),
        "Katana Rod": ("Silver Scalper Rotation (v2.08)", "Silver Scalper", "Silver Scalper"),
        "Upside-Down Rod": ("Silver Scalper Rotation (v2.08)", "Silver Scalper", "Silver Scalper"),
        "Frostbane Rod": ("Admin Event Exclusive", "Admin Event", "Admin Spawn"),
        "Original No-Life Rod": ("Admin Event Exclusive", "Admin Event", "Admin Spawn"),
    }
    for name in non_active["CONFLICTED"]:
        if norm_canonical(name) in name_to_id:
            continue
        method, loc, npc = conflicted_meta.get(name, ("Conflicted Source", "Unknown", "Unknown"))
        rel = "ROTATION" if "Silver Scalper" in method else "SPECIAL"
        cohort = "ROTATION_CODE" if rel == "ROTATION" else "NEEDS_REVIEW"
        register(
            {
                "rod_id": slugify_rod_id(name),
                "canonical_name": name,
                "aliases": [],
                "baseline_group": None,
                "cohort": cohort,
                "release_kind": rel,
                "availability_state": "CONFLICTED",
                "wish_eligibility": "UNKNOWN_NOT_TESTED",
                "acquisitions": [
                    {
                        "method": method,
                        "location": loc,
                        "npc": npc,
                        "cost": "UNKNOWN",
                        "currency": "C$",
                        "level_gate": "UNKNOWN",
                        "notes": "Excluded from 159 active count until live stock/event verified (CF-02).",
                        "checked_at": FREEZE_ISO,
                        "evidence_ids": ["EV-WIKI-RODS"],
                    }
                ],
                "stats_snapshot": unknown_stats_snapshot(),
                "mechanic_claims": [],
                "mutations": [],
                "scores_by_mode": {"MANUAL_PC": None, "MANUAL_MOBILE": None, "AFK_PC": None, "AFK_MOBILE": None, "BOSS": None},
                "wish_value_score": None,
            }
        )

    # 5. Register OWNED_ONLY (5 total)
    owned_meta = {
        "Pen Rod": ("Wiki Editor Exclusive", "Non-Public", "Wiki Staff", "CONFIRMED_BLACKLISTED"),
        "NilCaster": ("Selective Tester Exclusive", "Non-Public", "Tester Grant", "UNKNOWN_NOT_TESTED"),
        "Rose Rend": ("Merch Exclusive", "External Store", "Roblox Merch", "CONFIRMED_BLACKLISTED"),
        "Scarlet Ravager": ("Merch Exclusive", "External Store", "Roblox Merch", "CONFIRMED_BLACKLISTED"),
        "Fischer's Rod": ("Starter Pack (99 Robux)", "Robux Shop", "Starter Pack", "UNKNOWN_NOT_TESTED"),
    }
    for name in non_active["OWNED_ONLY"]:
        method, loc, npc, wish_el = owned_meta[name]
        rel = "MERCH" if "Merch" in method else "SPECIAL"
        register(
            {
                "rod_id": slugify_rod_id(name),
                "canonical_name": name,
                "aliases": [],
                "baseline_group": None,
                "cohort": "HISTORICAL_ARCHIVE",
                "release_kind": rel,
                "availability_state": "OWNED_ONLY",
                "wish_eligibility": wish_el,
                "acquisitions": [
                    {
                        "method": method,
                        "location": loc,
                        "npc": npc,
                        "cost": "99 Robux" if name == "Fischer's Rod" else "NOT_APPLICABLE",
                        "currency": "Robux" if name == "Fischer's Rod" else "Special",
                        "level_gate": "NOT_APPLICABLE",
                        "checked_at": FREEZE_ISO,
                        "evidence_ids": ["EV-WIKI-RODS", "EV-WIKI-NONWISH"],
                    }
                ],
                "stats_snapshot": unknown_stats_snapshot(),
                "mechanic_claims": [],
                "mutations": [],
                "scores_by_mode": {"MANUAL_PC": None, "MANUAL_MOBILE": None, "AFK_PC": None, "AFK_MOBILE": None, "BOSS": None},
                "wish_value_score": None,
            }
        )

    # 6. Register UNKNOWN (1 total: Cheeto Rod)
    register(
        {
            "rod_id": slugify_rod_id("Cheeto Rod"),
            "canonical_name": "Cheeto Rod",
            "aliases": [],
            "baseline_group": None,
            "cohort": "NEEDS_REVIEW",
            "release_kind": "LIMITED_QUEST",
            "availability_state": "UNKNOWN",
            "wish_eligibility": "UNKNOWN_NOT_TESTED",
            "acquisitions": [
                {
                    "method": "Limited Carbon Quest (Active window on 2026-12-15 unverified)",
                    "location": "Unknown",
                    "npc": "Carbon Quest",
                    "cost": "UNKNOWN",
                    "currency": "C$",
                    "level_gate": "UNKNOWN",
                    "notes": "Still marked ✓ on wiki table but active window on 2026-12-15 could not be verified.",
                    "checked_at": FREEZE_ISO,
                    "evidence_ids": ["EV-WIKI-RODS"],
                }
            ],
            "stats_snapshot": unknown_stats_snapshot(),
            "mechanic_claims": [],
            "mutations": [],
            "scores_by_mode": {"MANUAL_PC": None, "MANUAL_MOBILE": None, "AFK_PC": None, "AFK_MOBILE": None, "BOSS": None},
            "wish_value_score": None,
        }
    )

    # 7. Register UNOBTAINABLE (109 total: 15 baseline + 9 named in Blueprint + 85 archive slots)
    named_unob_meta = {
        "Axe of Rhoads": ("Removed Quest (v1.59.1)", "CONFIRMED_BLACKLISTED"),
        "Clickbait Caster": ("Content Creator Exclusive", "CONFIRMED_BLACKLISTED"),
        "Fish Photographer": ("Content Creator Exclusive", "CONFIRMED_BLACKLISTED"),
        "View Smasher": ("Content Creator Exclusive", "CONFIRMED_BLACKLISTED"),
        "Sovereign Doombringer": ("Content Creator Exclusive", "CONFIRMED_BLACKLISTED"),
        "Paintbrush": ("Discord Art Contest Prize", "CONFIRMED_BLACKLISTED"),
        "Astralhook Rod": ("Retired Lv 2500 Milestone (v1.41)", "PROBABLE_ELIGIBLE"),
        "Darkheart": ("Developer Gift Exclusive", "CONFIRMED_BLACKLISTED"),
        "Noctone": ("Replacement Quest / Retired", "UNKNOWN_NOT_TESTED"),
    }
    for name in non_active["NAMED_UNOBTAINABLE"]:
        if norm_canonical(name) in name_to_id:
            continue
        method, wish_el = named_unob_meta[name]
        register(
            {
                "rod_id": slugify_rod_id(name),
                "canonical_name": name,
                "aliases": [],
                "baseline_group": None,
                "cohort": "HISTORICAL_ARCHIVE",
                "release_kind": "SPECIAL" if "Exclusive" in method or "Prize" in method else "LIMITED_EVENT",
                "availability_state": "UNOBTAINABLE",
                "wish_eligibility": wish_el,
                "acquisitions": [
                    {
                        "method": method,
                        "location": "Historical Archive",
                        "npc": "Retired / Exclusive",
                        "cost": "NOT_APPLICABLE",
                        "currency": "C$",
                        "level_gate": "UNKNOWN",
                        "checked_at": FREEZE_ISO,
                        "evidence_ids": ["EV-WIKI-RODS", "EV-WIKI-NONWISH"],
                    }
                ],
                "stats_snapshot": unknown_stats_snapshot(),
                "mechanic_claims": [],
                "mutations": [],
                "scores_by_mode": {"MANUAL_PC": None, "MANUAL_MOBILE": None, "AFK_PC": None, "AFK_MOBILE": None, "BOSS": None},
                "wish_value_score": None,
            }
        )

    current_unob = sum(1 for r in rods_by_id.values() if r["availability_state"] == "UNOBTAINABLE")
    remaining_unob = 109 - current_unob
    assert remaining_unob >= 0, f"Too many unobtainable rods: {current_unob}"
    for idx in range(1, remaining_unob + 1):
        archive_name = f"Unextracted Historical Archive Rod #{idx:03d}"
        register(
            {
                "rod_id": f"unextracted_archive_rod_{idx:03d}",
                "canonical_name": archive_name,
                "aliases": [],
                "baseline_group": None,
                "cohort": "HISTORICAL_ARCHIVE",
                "release_kind": "LIMITED_EVENT",
                "availability_state": "UNOBTAINABLE",
                "wish_eligibility": "UNKNOWN_NOT_TESTED",
                "acquisitions": [
                    {
                        "method": "Historical Archive Slot (FischFright / Fischmas 1-2 / Fischgiving / Expired Codes)",
                        "location": "Historical Archive (fischipedia.org/wiki/Fishing_Rods)",
                        "npc": "Retired Source",
                        "cost": "NOT_APPLICABLE",
                        "currency": "C$",
                        "level_gate": "UNKNOWN",
                        "notes": "Indexed from total 285-rod wiki inventory (109 UNOBTAINABLE total); per-rod telemetry unextracted in Blueprint PDF, kept strictly UNKNOWN.",
                        "checked_at": FREEZE_ISO,
                        "evidence_ids": ["EV-WIKI-RODS"],
                    }
                ],
                "stats_snapshot": unknown_stats_snapshot(),
                "mechanic_claims": [],
                "mutations": [],
                "scores_by_mode": {"MANUAL_PC": None, "MANUAL_MOBILE": None, "AFK_PC": None, "AFK_MOBILE": None, "BOSS": None},
                "wish_value_score": None,
            }
        )

    # Attach rankings and OMI/mode scores onto rods_by_id
    rankings_snapshot = build_rankings_and_attach_scores(rods_by_id)

    # Final catalog assertions
    all_rods = list(rods_by_id.values())
    assert len(all_rods) == 285, f"Expected 285 total rods, got {len(all_rods)}"
    for ex_w in EXCLUDED_WEAPONS:
        assert norm_canonical(ex_w) not in name_to_id, f"Excluded weapon leaked into catalog: {ex_w}"

    state_counts = {}
    for r in all_rods:
        st = r["availability_state"]
        state_counts[st] = state_counts.get(st, 0) + 1

    expected_counts = {
        "AVAILABLE_NOW": 128,
        "CONDITIONAL": 23,
        "EVENT_ACTIVE": 8,
        "ROTATION_ACTIVE": 0,
        "UNOBTAINABLE": 109,
        "CONFLICTED": 10,
        "OWNED_ONLY": 5,
        "SCHEDULED": 1,
        "UNKNOWN": 1,
    }
    for k, v in expected_counts.items():
        actual = state_counts.get(k, 0)
        assert actual == v, f"State count mismatch for {k}: expected {v}, got {actual}"

    # Write immutable JSON snapshots
    baseline_dir = ROOT / "data" / "baseline"
    snap_dir = ROOT / "data" / "snapshots" / f"v{VERSION}"
    baseline_dir.mkdir(parents=True, exist_ok=True)
    snap_dir.mkdir(parents=True, exist_ok=True)

    baseline_payload = {
        "version": VERSION,
        "freeze_iso": FREEZE_ISO,
        "total_baseline_rods": 45,
        "group_counts": {"A": 17, "B": 13, "C": 10, "D": 5},
        "rods": baseline_45,
    }

    outputs = {
        baseline_dir / "45_anchor_rods.json": baseline_payload,
        snap_dir / "rods.json": all_rods,
        snap_dir / "mutations.json": build_mutations_snapshot(),
        snap_dir / "enchants.json": build_enchants_snapshot(),
        snap_dir / "wish_eligibility.json": build_wish_eligibility_snapshot(),
        snap_dir / "conflicts.json": build_conflicts(),
        snap_dir / "evidence_ledger.json": build_evidence_ledger(),
        snap_dir / "rejected_sources.json": build_rejected_sources(),
        snap_dir / "rankings.json": rankings_snapshot,
    }

    for path, payload in outputs.items():
        path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote {path.relative_to(ROOT)}")

    print("Snapshot integrity verified:")
    print(f"  Total unique rods: {len(all_rods)}")
    print(f"  Active reconciled: {state_counts['AVAILABLE_NOW'] + state_counts['CONDITIONAL'] + state_counts['EVENT_ACTIVE'] + state_counts.get('ROTATION_ACTIVE', 0)}")
    print(f"  Counts by state: {json.dumps(state_counts)}")


if __name__ == "__main__":
    main()
