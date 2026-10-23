"""Tests de normalisation des colonnes catalogue (descriptifs lake)."""

from __future__ import annotations

import pandas as pd

from vas_recommender.extract import _normalize_catalogue_columns


def test_normalize_renames_descriptive_columns() -> None:
    df = pd.DataFrame(
        [
            {
                "tarif_id_kli": "uuid-1",
                "produit_code_kli": "CODE01",
                "Descriptif": "Desc FR",
                "Descriptif_En": "Desc EN",
                "Libelle_En": "Label EN",
                "x_Libelle_court_en": "Short EN",
            }
        ]
    )
    out = _normalize_catalogue_columns(df)
    assert "produit_id_kli" in out.columns
    assert out.loc[0, "produit_id_kli"] == "uuid-1"
    assert out.loc[0, "descriptif_fr"] == "Desc FR"
    assert out.loc[0, "descriptif_en"] == "Desc EN"
    assert out.loc[0, "libelle_en"] == "Label EN"
    assert out.loc[0, "libelle_court_en"] == "Short EN"


def test_normalize_keeps_existing_produit_id_kli() -> None:
    df = pd.DataFrame(
        [
            {
                "produit_id_kli": "id-existing",
                "tarif_id_kli": "id-tarif",
                "produit_code_kli": "CODE02",
            }
        ]
    )
    out = _normalize_catalogue_columns(df)
    assert out.loc[0, "produit_id_kli"] == "id-existing"


def test_normalize_noop_when_columns_absent() -> None:
    df = pd.DataFrame([{"produit_id_kli": "x", "produit_code_kli": "y"}])
    out = _normalize_catalogue_columns(df)
    assert list(out.columns) == ["produit_id_kli", "produit_code_kli"]


def test_normalize_renames_and_formats_vas_klipso_fields() -> None:
    df = pd.DataFrame(
        [
            {
                "produit_id_kli": "uuid-1",
                "produit_code_kli": "CODE01",
                "x_DatelimitecommandeVAS": "2026-06-20",
                "x_KPIdigitaux": "38000 abonnés touchés",
                "x_MargeinterneVAS": "45%",
            },
            {
                "produit_id_kli": "uuid-2",
                "produit_code_kli": "CODE02",
                "x_DatelimitecommandeVAS": "",
                "x_KPIdigitaux": None,
                "x_MargeinterneVAS": None,
            },
        ]
    )
    out = _normalize_catalogue_columns(df)
    # Renommage lake → colonnes stables.
    assert "date_limite_commande_vas" in out.columns
    assert "kpi_digitaux" in out.columns
    assert "marge_interne_vas" in out.columns
    # DLC normalisée en ISO ; textes libres conservés tels quels.
    assert out.loc[0, "date_limite_commande_vas"] == "2026-06-20"
    assert out.loc[0, "kpi_digitaux"] == "38000 abonnés touchés"
    assert out.loc[0, "marge_interne_vas"] == "45%"
    # DLC vide/non parsable → cellule vide.
    assert pd.isna(out.loc[1, "date_limite_commande_vas"])
