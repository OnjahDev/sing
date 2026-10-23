"""Ticket #46: products flagged invisible front AND back in Klipso leave the catalogue.

Invisible front only and invisible back only stay. The sales history is not touched:
the filter only applies to the target-edition catalogue."""

from __future__ import annotations


import pandas as pd

from vas_recommender import datalake as dl
from vas_recommender.extract import (
    _klipso_retired_mask,
    _retired_products_frame,
    enrich_code_marketing,
    split_catalogue_edition,
)

TARGET = "GOURMET SELECTION 2026"


def _articles() -> pd.DataFrame:
    return pd.DataFrame(
        [
            # (session, code_marketing, code, guid, name, klipso_retire)
            (TARGET, "CM1", "P-VISIBLE", "g1", "Kakemono", 0),
            (TARGET, "CM2", "P-FRONT-ONLY", "g2", "Badge", 0),
            (TARGET, "CM3", "P-RETIRED", "g3", "Totem", 1),
            (TARGET, None, "P-RETIRED-NOCM", "g4", "Stand nu", 1),
            ("GOURMET SELECTION 2024", "CM3", "P-OLD", "g5", "Totem", 1),
        ],
        columns=[
            "session_nom_gc",
            "code_marketing",
            "produit_code_kli",
            "produit_id_kli",
            "article_nom",
            "klipso_retire",
        ],
    )


def test_catalogue_drops_only_front_and_back_invisible_products() -> None:
    catalogue, withdrawn = split_catalogue_edition(_articles(), TARGET)
    assert sorted(catalogue["produit_code_kli"]) == ["P-FRONT-ONLY", "P-VISIBLE"]
    assert sorted(withdrawn["produit_code_kli"]) == ["P-RETIRED", "P-RETIRED-NOCM"]


def test_withdrawn_list_is_scoped_to_target_edition() -> None:
    _, withdrawn = split_catalogue_edition(_articles(), TARGET)
    assert "P-OLD" not in set(withdrawn["produit_code_kli"])


def test_missing_flag_column_keeps_every_product() -> None:
    df = _articles().drop(columns=["klipso_retire"])
    catalogue, withdrawn = split_catalogue_edition(df, TARGET)
    assert sorted(catalogue["produit_code_kli"]) == ["P-FRONT-ONLY", "P-RETIRED", "P-VISIBLE"]
    assert withdrawn.empty


def test_flag_parsing_treats_missing_values_as_visible() -> None:
    df = pd.DataFrame({"klipso_retire": [1, 0, None, True, "1"]})
    assert _klipso_retired_mask(df).tolist() == [True, False, False, True, True]


def test_retired_frame_keeps_keys_once() -> None:
    _, withdrawn = split_catalogue_edition(_articles(), TARGET)
    frame = _retired_products_frame(pd.concat([withdrawn, withdrawn]))
    assert list(frame.columns) == ["produit_code_kli", "produit_id_kli"]
    assert sorted(frame["produit_code_kli"]) == ["P-RETIRED", "P-RETIRED-NOCM"]


def test_retired_frame_empty_has_header_columns() -> None:
    frame = _retired_products_frame(_articles().iloc[0:0])
    assert list(frame.columns) == ["produit_code_kli", "produit_id_kli"]
    assert frame.empty


def test_sales_history_still_classified_by_withdrawn_products() -> None:
    # A product withdrawn after its edition keeps classifying its past sales.
    ventes = pd.DataFrame({"Nom du produit": ["Totem"], "Code marketing": [None]})
    enriched = enrich_code_marketing(ventes, _articles(), pd.Series(dtype=object))
    assert enriched.tolist() == ["CM3"]


def test_article_queries_flag_without_filtering() -> None:
    for query in (dl.QUERY_ARTICLES, dl.QUERY_ARTICLES_BY_ANALYTIQUE):
        assert "LEFT JOIN klipso.produit AS kp ON kp.Id = v.produit_id_kli" in query
        assert "x_Invisible_Front" in query and "x_Invisible_Back" in query
        assert "AS klipso_retire" in query
        where = query.split("WHERE", 1)[1]
        assert "Invisible" not in where
