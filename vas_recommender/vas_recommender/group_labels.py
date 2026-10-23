"""Generic label of a catalogue card, one per ``code_marketing`` (issue #47).

A catalogue card groups every product of a salon sharing the same ``code_marketing``.
Its name is the label of that generic product in the VAS nomenclature, never the name of
one of its formats.

The nomenclature (``tools/code-marketing-matcher/nomenclature_vas.csv``) is turned once into
a two-column file, ``data/input/code_marketing_labels.csv``, read as-is by the back
(``back/src/lib/code-marketing-labels.ts``) and by this engine. The derivation rule lives
here only; regenerate the file after any nomenclature change::

    python -m vas_recommender.group_labels \\
        --nomenclature tools/code-marketing-matcher/nomenclature_vas.csv \\
        --out data/input/code_marketing_labels.csv

Derivation rule (per nomenclature row):

1. Start from ``TYPE DE PRODUIT`` (``SOUS-SOUS FAMILLE`` when empty).
2. While that label is shared by several codes, append the next non-empty level
   (``PRODUIT``, then ``DECLINAISON PRODUIT``), joined by `` – ``.
3. A label still shared after that gets its ``SOUS-SOUS FAMILLE`` in brackets.

In a few families the product type alone says nothing out of context ("Licence",
"Home Page"...): their ``SOUS-SOUS FAMILLE`` is put first (:data:`FAMILY_PREFIXED`).
Each level is capitalised and an all-caps first word ("DISPLAY", "PLAN") is title-cased.

Empty cells left by merged spreadsheet cells are filled from the previous row when it
belongs to the same code family (same 5-character prefix and same ``SOUS-SOUS FAMILLE``).
"""

from __future__ import annotations

import argparse
import csv
import logging
import re
from collections import Counter
from pathlib import Path

log = logging.getLogger(__name__)

#: Codes missing from the nomenclature that are known variants of a listed code: they take
#: the label of that code (announced to the business on issue #47, 2026-10-15).
LABEL_ALIASES: dict[str, str] = {
    "VCPPP05": "VCPPP01",
    "VCPPP06": "VCPPP01",
    "VCPPP07": "VCPPP01",
    "VCPPP09": "VCPPP01",
    "VCPPX05": "VCPPX01",
}

#: ``SOUS-SOUS FAMILLE`` (casefolded) whose product types need the family name in front.
FAMILY_PREFIXED: frozenset[str] = frozenset({"catalogue digital", "lecteur de badge", "market place"})

LABELS_FILENAME = "code_marketing_labels.csv"
LABELS_COLUMNS = ("code_marketing", "label", "label_from")

_COL_CODE = "CODE MARKETING PRODUIT"
_COL_SSF = "SOUS-SOUS FAMILLE"
_LEVELS = ("TYPE DE PRODUIT", "PRODUIT", "DECLINAISON PRODUIT")
_SEPARATOR = " – "


def _clean(value: str | None) -> str:
    """Collapse whitespace, drop zero-width spaces and a trailing colon."""
    text = re.sub(r"\s+", " ", (value or "").replace("​", "")).strip()
    return text.rstrip(":").strip()


def _tidy_level(text: str) -> str:
    """Capitalise a level and title-case a shouting first word ("DISPLAY" → "Display")."""
    if not text:
        return text
    first, _, rest = text.partition(" ")
    if len(first) > 3 and first.isupper():
        first = first.capitalize()
    text = f"{first} {rest}" if rest else first
    return text[:1].upper() + text[1:]


def derive_labels(rows: list[dict[str, str]]) -> dict[str, str]:
    """Return ``{code_marketing: label}`` for every nomenclature row (see module doc)."""
    entries: list[tuple[str, str, list[str], int]] = []
    previous: dict[str, str] = {}
    for row in rows:
        code = _clean(row.get(_COL_CODE)).upper()
        if not code:
            continue
        ssf = _clean(row.get(_COL_SSF))
        same_family = (
            previous.get("code", "")[:5] == code[:5] and previous.get("ssf") == ssf and bool(ssf)
        )
        levels: list[str] = []
        for col in _LEVELS:
            value = _clean(row.get(col))
            if not value and same_family and col != _LEVELS[-1]:
                value = previous.get(col, "")
            levels.append(value)
        previous = {"code": code, "ssf": ssf, **dict(zip(_LEVELS, levels))}
        parts = [p for p in levels if p] or ([ssf] if ssf else [code])
        prefixed = ssf.casefold() in FAMILY_PREFIXED
        if (prefixed or not levels[0]) and ssf and parts[0] != ssf:
            parts.insert(0, ssf)
        parts = [_tidy_level(p) for p in parts]
        # A family prefix alone is not a label: start one level deeper.
        entries.append((code, ssf, parts, 2 if prefixed and len(parts) > 1 else 1))

    def labels_at(depths: dict[str, int]) -> dict[str, str]:
        return {code: _SEPARATOR.join(parts[: depths[code]]) for code, _, parts, _ in entries}

    depths = {code: start for code, _, _, start in entries}
    while True:
        current = labels_at(depths)
        counts = Counter(current.values())
        grown = False
        for code, _, parts, _ in entries:
            if counts[current[code]] > 1 and depths[code] < len(parts):
                depths[code] += 1
                grown = True
        if not grown:
            break

    labels = labels_at(depths)
    counts = Counter(labels.values())
    for code, ssf, _, _ in entries:
        if counts[labels[code]] > 1 and ssf and ssf.casefold() not in labels[code].casefold():
            labels[code] = f"{labels[code]} ({ssf})"
    return labels


def build_label_rows(nomenclature: Path) -> list[dict[str, str]]:
    """Rows of ``code_marketing_labels.csv``, aliases included, sorted by code."""
    with nomenclature.open(encoding="utf-8-sig", newline="") as fh:
        labels = derive_labels(list(csv.DictReader(fh)))
    out = [{"code_marketing": c, "label": lbl, "label_from": c} for c, lbl in labels.items()]
    for alias, source in LABEL_ALIASES.items():
        if alias in labels:
            continue
        if source not in labels:
            raise ValueError(f"alias {alias} → {source} : code source absent de la nomenclature")
        out.append({"code_marketing": alias, "label": labels[source], "label_from": source})
    return sorted(out, key=lambda r: r["code_marketing"])


def write_labels_csv(rows: list[dict[str, str]], out: Path) -> None:
    with out.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=LABELS_COLUMNS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def load_group_labels(path: Path) -> dict[str, str]:
    """Read ``code_marketing_labels.csv``; a missing file yields ``{}`` (cards show the code)."""
    if not path.is_file():
        log.warning("%s absent : les cartes afficheront le code marketing.", path)
        return {}
    with path.open(encoding="utf-8-sig", newline="") as fh:
        return {
            (row.get("code_marketing") or "").strip().upper(): (row.get("label") or "").strip()
            for row in csv.DictReader(fh)
            if (row.get("code_marketing") or "").strip() and (row.get("label") or "").strip()
        }


def group_name(code_marketing: str, nom_groupe_map: dict[str, str], labels: dict[str, str]) -> str:
    """Card name: curated ``nomGroupeMap`` > nomenclature label > the code itself."""
    code = (code_marketing or "").strip()
    curated = (nom_groupe_map.get(code) or "").strip()
    return curated or labels.get(code.upper()) or code


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--nomenclature", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    rows = build_label_rows(args.nomenclature)
    write_labels_csv(rows, args.out)
    print(f"{len(rows)} libellé(s) écrits dans {args.out}")


if __name__ == "__main__":
    main()
