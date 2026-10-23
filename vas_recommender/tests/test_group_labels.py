"""Card labels per code marketing, derived from the VAS nomenclature (issue #47)."""

from __future__ import annotations

import csv
from pathlib import Path

import pytest

from vas_recommender.group_labels import (
    LABEL_ALIASES,
    build_label_rows,
    derive_labels,
    group_name,
    load_group_labels,
    write_labels_csv,
)

REPO = Path(__file__).resolve().parents[2]
NOMENCLATURE = REPO / "tools" / "code-marketing-matcher" / "nomenclature_vas.csv"
LABELS_CSV = REPO / "data" / "input" / "code_marketing_labels.csv"


def _row(code: str, ssf: str, type_: str = "", produit: str = "", decl: str = "") -> dict[str, str]:
    return {
        "CODE MARKETING PRODUIT": code,
        "SOUS-SOUS FAMILLE": ssf,
        "TYPE DE PRODUIT": type_,
        "PRODUIT": produit,
        "DECLINAISON PRODUIT": decl,
    }


def test_type_alone_when_unique() -> None:
    labels = derive_labels([_row("VOPEM01", "Opération de promotion sur salon", "Exposition matériel")])
    assert labels == {"VOPEM01": "Exposition matériel"}


def test_deeper_levels_until_unique() -> None:
    labels = derive_labels(
        [
            _row("VOBGV01", "Catalogues et guides", "Guide de visite", "Publicité", "Logo"),
            _row("VOBGV02", "Catalogues et guides", "Guide de visite", "Publicité", "Page intérieure"),
            _row("VOBGE01", "Catalogues et guides", "Guide des events"),
        ]
    )
    assert labels["VOBGV01"] == "Guide de visite – Publicité – Logo"
    assert labels["VOBGV02"] == "Guide de visite – Publicité – Page intérieure"
    assert labels["VOBGE01"] == "Guide des events"


def test_same_label_in_two_families_gets_family() -> None:
    labels = derive_labels(
        [
            _row("BLOSR02", "Location d'espace", "Business Lounge"),
            _row("VSPBL01", "Sponsoring espaces et évènements", "Business Lounge"),
        ]
    )
    assert labels["BLOSR02"] == "Business Lounge (Location d'espace)"
    assert labels["VSPBL01"] == "Business Lounge (Sponsoring espaces et évènements)"


def test_merged_cells_filled_within_code_family() -> None:
    labels = derive_labels(
        [
            _row("VMMDI01", "Publicité multimedia sur salon", "Dooh It (Fosfor)", "Simple"),
            _row("VMMDI02", "Publicité multimedia sur salon", "", "360"),
            _row("VMMEG01", "Publicité multimedia sur salon", "Spot pub"),
            _row("RETROCE", "Retrocession VAS"),
        ]
    )
    assert labels["VMMDI02"] == "Dooh It (Fosfor) – 360"
    assert labels["VMMEG01"] == "Spot pub"
    assert labels["RETROCE"] == "Retrocession VAS"


def test_family_prefix_and_shouting_word() -> None:
    labels = derive_labels(
        [
            _row("BLBLC01", "Lecteur de Badge", "Licence"),
            _row("BSGPP01", "Signalétique", "PLAN", "Plan de visite papier", "Logo"),
            _row("BSGPP02", "Signalétique", "PLAN", "Plan de visite papier", "Dos"),
        ]
    )
    assert labels["BLBLC01"] == "Lecteur de Badge – Licence"
    assert labels["BSGPP01"] == "Plan – Plan de visite papier – Logo"


@pytest.mark.skipif(not NOMENCLATURE.is_file(), reason="nomenclature absente")
def test_real_nomenclature_examples_and_aliases() -> None:
    rows = {r["code_marketing"]: r for r in build_label_rows(NOMENCLATURE)}
    assert rows["VOPEM01"]["label"] == "Exposition matériel"
    assert rows["VSPESAT"]["label"] == "Sponsoring autres espaces ou évènements"
    for alias, source in LABEL_ALIASES.items():
        assert rows[alias]["label"] == rows[source]["label"]
        assert rows[alias]["label_from"] == source
    own = [r["label"] for r in rows.values() if r["label_from"] == r["code_marketing"]]
    assert len(own) == len(set(own)), "two nomenclature codes share a label"


@pytest.mark.skipif(not NOMENCLATURE.is_file(), reason="nomenclature absente")
def test_committed_labels_file_is_up_to_date(tmp_path: Path) -> None:
    out = tmp_path / "labels.csv"
    write_labels_csv(build_label_rows(NOMENCLATURE), out)
    assert LABELS_CSV.read_text(encoding="utf-8") == out.read_text(encoding="utf-8"), (
        "data/input/code_marketing_labels.csv is stale: run python -m vas_recommender.group_labels"
    )


def test_group_name_priority(tmp_path: Path) -> None:
    path = tmp_path / "labels.csv"
    with path.open("w", encoding="utf-8", newline="") as fh:
        csv.writer(fh).writerows([["code_marketing", "label", "label_from"], ["VOPEM01", "Exposition matériel", "VOPEM01"]])
    labels = load_group_labels(path)
    assert group_name("VOPEM01", {}, labels) == "Exposition matériel"
    assert group_name("BSGKK01", {"BSGKK01": "Kakémono au dessus du stand"}, labels) == "Kakémono au dessus du stand"
    assert group_name("ZZUNK01", {}, labels) == "ZZUNK01"
    assert load_group_labels(tmp_path / "absent.csv") == {}
