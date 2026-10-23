"""Tests de la classification VAS / hors-VAS des ventes (``enrich_code_marketing``).

Régression réelle : FISKENS / RETROMOBILE 2026 affichait un CA VAS N-1 négatif
(-17 581 €) parce que le mapping cross-salon ``prediction_codemarketing.csv`` prédisait un
code VAS (VOPEM01 / VCPPP01) pour les libellés génériques « Remise m² » et « 3 faces »,
alors que le référentiel produit de Rétromobile (``dwh.mvp_ai_vas_produit``) les liste
avec un code marketing vide (hors VAS). Le référentiel du salon doit faire autorité ; le
mapping cross-salon ne doit intervenir que pour les produits qu'il ne connaît pas.
"""

from __future__ import annotations

import pandas as pd

from vas_recommender.extract import enrich_code_marketing


def _ventes(rows: list[tuple[str, object]]) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["Nom du produit", "Code marketing"])


def _articles(rows: list[tuple[str, object]]) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["article_nom", "code_marketing"])


def test_raw_code_marketing_wins_over_catalogue_and_prediction() -> None:
    ventes = _ventes([("Badge exposant complémentaire", "EVPBA02")])
    articles = _articles([("Badge exposant complémentaire", "")])
    prediction = pd.Series({"Badge exposant complémentaire": "AUTRE"})
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.tolist() == ["EVPBA02"]


def test_catalogue_blank_code_overrides_cross_salon_prediction() -> None:
    # Cas réel FISKENS : "Remise m²" prédit VAS (VOPEM01) par le mapping cross-salon, mais
    # le référentiel Rétromobile le liste avec un code marketing vide → doit rester hors VAS.
    ventes = _ventes([("Remise m²", ""), ("3 faces", "")])
    articles = _articles([("Remise m²", ""), ("3 faces", None)])
    prediction = pd.Series({"Remise m²": "VOPEM01", "3 faces": "VCPPP01"})
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.isna().all()


def test_catalogue_real_code_is_used_even_if_prediction_disagrees() -> None:
    ventes = _ventes([("Wifi Expert", "")])
    articles = _articles([("Wifi Expert", "BOS06VAS")])
    prediction = pd.Series({"Wifi Expert": "AUTRE"})
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.tolist() == ["BOS06VAS"]


def test_falls_back_to_cross_salon_prediction_when_absent_from_catalogue() -> None:
    # Produit absent du référentiel du salon cible (ex. jamais vendu pour cette marque) :
    # le mapping cross-salon reste le seul signal disponible.
    ventes = _ventes([("Elingue - + de 12", "")])
    articles = _articles([("Stand nu", "")])
    prediction = pd.Series({"Elingue - + de 12": "BOS06AUT"})
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.tolist() == ["BOS06AUT"]


def test_unknown_everywhere_stays_non_vas() -> None:
    ventes = _ventes([("Produit jamais vu", "")])
    articles = _articles([("Stand nu", "")])
    prediction = pd.Series({"Autre produit": "CODE"})
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.isna().all()


def test_catalogue_prefers_non_null_code_across_editions() -> None:
    # Un même nom peut apparaître plusieurs éditions dans le référentiel ; si l'une d'elles
    # porte un code marketing réel, on le garde plutôt qu'un blanc d'une autre édition.
    ventes = _ventes([("Pack sponsoring", "")])
    articles = _articles(
        [("Pack sponsoring", ""), ("Pack sponsoring", "VSPO01")]
    )
    prediction = pd.Series(dtype=object)
    result = enrich_code_marketing(ventes, articles, prediction)
    assert result.tolist() == ["VSPO01"]
