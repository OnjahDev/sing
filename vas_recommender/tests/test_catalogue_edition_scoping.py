"""Tests du scoping d'édition catalogue (``select_catalogue_edition``).

Décision produit : le catalogue est STRICTEMENT scopé à l'édition cible. Tant que le
référentiel produits du lake n'est pas alimenté pour l'édition cible, le catalogue reste
vide — **aucun repli** sur une édition antérieure (qui réutiliserait les GUID Klipso de
l'édition précédente et rattacherait son catalogue au nouveau salon à l'import).
"""

from __future__ import annotations

import pandas as pd

from vas_recommender.extract import select_catalogue_edition


def _df(rows: list[tuple[str, object]]) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["session_nom_gc", "code_marketing"])


def test_returns_target_edition_when_it_has_products() -> None:
    df = _df(
        [
            ("TRUSTECH 2026", "CM1"),
            ("TRUSTECH 2025", "CM2"),
        ]
    )
    assert select_catalogue_edition(df, "TRUSTECH 2026") == "TRUSTECH 2026"


def test_no_fallback_to_previous_edition() -> None:
    # Cible 2026 absente du référentiel, 2025/2024 présentes → None (pas de repli N-1).
    df = _df(
        [
            ("TRUSTECH 2024", "CM1"),
            ("TRUSTECH 2025", "CM2"),
        ]
    )
    assert select_catalogue_edition(df, "TRUSTECH 2026") is None


def test_target_with_only_empty_codes_yields_none() -> None:
    # La cible existe mais sans code marketing exploitable, N-1 présente → None.
    df = _df(
        [
            ("TRUSTECH 2026", ""),
            ("TRUSTECH 2026", None),
            ("TRUSTECH 2025", "CM2"),
        ]
    )
    assert select_catalogue_edition(df, "TRUSTECH 2026") is None


def test_returns_none_when_no_edition_has_products() -> None:
    df = _df(
        [
            ("TRUSTECH 2024", ""),
            ("TRUSTECH 2025", None),
        ]
    )
    assert select_catalogue_edition(df, "TRUSTECH 2026") is None


def test_ignores_future_editions_for_target() -> None:
    # Une édition postérieure avec produits ne sert pas la cible (qui, elle, est vide).
    df = _df(
        [
            ("TRUSTECH 2027", "CM1"),
            ("TRUSTECH 2026", ""),
        ]
    )
    assert select_catalogue_edition(df, "TRUSTECH 2026") is None


def _df_with_nom(rows: list[tuple[object, object, object]]) -> pd.DataFrame:
    return pd.DataFrame(
        rows, columns=["session_nom_gc", "session_nom", "code_marketing"]
    )


def test_falls_back_to_session_nom_when_session_nom_gc_null() -> None:
    # WORKAROUND(session_nom_gc-null): le lake laisse session_nom_gc NULL pour certaines
    # éditions récentes (ex. RETROMOBILE 2027) alors que session_nom est rempli → repli.
    df = _df_with_nom(
        [
            (None, "RETROMOBILE 2027", "CM1"),
            ("RETROMOBILE 2026", "RETROMOBILE 2026", "CM2"),
        ]
    )
    assert select_catalogue_edition(df, "RETROMOBILE 2027") == "RETROMOBILE 2027"


def test_session_key_comparison_is_case_insensitive() -> None:
    # La clé repliée est comparée de façon normalisée (casse/espaces).
    df = _df_with_nom([("retromobile 2027", "retromobile 2027", "CM1")])
    assert select_catalogue_edition(df, "RETROMOBILE 2027") == "RETROMOBILE 2027"
