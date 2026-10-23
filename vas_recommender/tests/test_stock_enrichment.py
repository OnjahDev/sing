"""Tests de la fusion stock catalogue : base datalake, override CSV par produit."""

from __future__ import annotations

import numpy as np
import pandas as pd

from vas_recommender.extract import merge_catalogue_enrichissement


def test_csv_stock_overrides_datalake_per_product() -> None:
    catalogue = pd.DataFrame(
        {
            "produit_code_kli": ["A", "B", "C", "D"],
            "stock": [10, 20, None, 40],  # datalake : C est NULL
            "code_marketing": ["x", "y", "z", "w"],
        }
    )
    csv = pd.DataFrame(
        {
            "produit_code_kli": ["A", "C", "E"],  # E absent du catalogue → ignoré (left join)
            "stock": [99, 7, 5],
            "marge": [1, 1, 1],
        }
    )
    out = merge_catalogue_enrichissement(catalogue, csv).set_index("produit_code_kli")
    assert out.loc["A", "stock"] == 99  # CSV écrase le datalake
    assert out.loc["B", "stock"] == 20  # absent du CSV → stock datalake conservé
    assert out.loc["C", "stock"] == 7   # CSV comble le NULL datalake
    assert out.loc["D", "stock"] == 40  # absent du CSV → datalake conservé
    assert "E" not in out.index         # produit hors catalogue non ajouté
    assert "marge" in out.columns       # colonne nouvelle du CSV ajoutée
    assert pd.isna(out.loc["B", "marge"])  # produit absent du CSV → marge NaN


def test_empty_csv_stock_cell_falls_back_to_datalake() -> None:
    catalogue = pd.DataFrame({"produit_code_kli": ["A"], "stock": [10]})
    csv = pd.DataFrame({"produit_code_kli": ["A"], "stock": [np.nan], "marge": [2]})
    out = merge_catalogue_enrichissement(catalogue, csv).set_index("produit_code_kli")
    assert out.loc["A", "stock"] == 10  # cellule stock CSV vide → repli datalake


def test_product_without_stock_anywhere_is_nan() -> None:
    catalogue = pd.DataFrame({"produit_code_kli": ["A"], "stock": [None]})
    csv = pd.DataFrame({"produit_code_kli": ["Z"], "stock": [5]})
    out = merge_catalogue_enrichissement(catalogue, csv).set_index("produit_code_kli")
    assert pd.isna(out.loc["A", "stock"])  # ni datalake ni CSV → NaN


def test_csv_without_stock_column_keeps_datalake_stock() -> None:
    catalogue = pd.DataFrame({"produit_code_kli": ["A"], "stock": [10]})
    csv = pd.DataFrame({"produit_code_kli": ["A"], "marge": [3]})
    out = merge_catalogue_enrichissement(catalogue, csv).set_index("produit_code_kli")
    assert out.loc["A", "stock"] == 10  # CSV sans colonne stock → datalake conservé
    assert out.loc["A", "marge"] == 3   # colonnes CSV quand même ajoutées
