"""Tests unitaires — millésime des libellés de session lake (ticket #17)."""

from __future__ import annotations

import pandas as pd
import pytest

from vas_recommender.config import parse_session_year
from vas_recommender.extract import _with_edition_year


@pytest.mark.parametrize(
    ("label", "expected"),
    [
        ("SILMO PARIS 2026", 2026),
        ("Wine Paris & Vinexpo Paris 2027", 2027),
        ("Wine Paris & Vinexpo Paris 23", 2023),
        ("Wine Paris & Vinexpo Paris 25 ", 2025),
        ("SILMO PARIS", None),
        ("SALON 123", None),
        ("", None),
        (None, None),
        (float("nan"), None),
    ],
)
def test_parse_session_year(label: object, expected: int | None) -> None:
    assert parse_session_year(label) == expected


def test_with_edition_year_reads_two_digit_labels_and_drops_unknown() -> None:
    df = pd.DataFrame(
        {
            "Compte": ["A", "A", "B"],
            "SESSION": [
                "Wine Paris & Vinexpo Paris 23",
                "Wine Paris & Vinexpo Paris 2026",
                "Wine Paris",
            ],
        }
    )
    out = _with_edition_year(df)
    assert list(out["annee"]) == [2023, 2026]
    assert out["annee"].dtype.kind == "i"
