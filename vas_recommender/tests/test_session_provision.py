"""Tests du provisionnement des entrées recommender per-session."""

from __future__ import annotations

import pandas as pd
import pytest

from vas_recommender.config import CATALOGUE_ENRICHISSEMENT_FILENAME
from vas_recommender.session_provision import (
    CODEMARKETING_FILENAME,
    _build_catalogue_enrichment_df,
    _build_codemarketing_df,
    provision_session_inputs,
)


def test_build_codemarketing_from_ventes_and_catalogue() -> None:
    df_ventes = pd.DataFrame(
        [
            ("Trustech 2024", "Produit A", "CODEA"),
            ("Trustech 2024", "Produit B", ""),
        ],
        columns=["SESSION", "Nom du produit", "Code marketing"],
    )
    df_articles = pd.DataFrame(
        [
            ("Trustech 2026", "Produit B", "CODEB", "P002"),
            ("Trustech 2026", "Produit C", "CODEC", "P003"),
        ],
        columns=["session_nom_gc", "article_nom", "code_marketing", "produit_code_kli"],
    )

    out = _build_codemarketing_df(df_ventes, df_articles, "Trustech 2026")

    assert len(out) == 3
    assert set(out["nom_produit"]) == {"Produit A", "Produit B", "Produit C"}
    assert out.loc[out["nom_produit"] == "Produit A", "methode"].iloc[0] == "datalake_ventes"
    assert out.loc[out["nom_produit"] == "Produit C", "methode"].iloc[0] == "datalake_catalogue"


def test_build_codemarketing_skips_none_and_nan_codes() -> None:
    # Le datalake renvoie souvent None / NaN pour les codes marketing absents ;
    # astype(str) les transforme en littéraux « None » / « nan » qui ne doivent PAS
    # être écrits comme des codes valides.
    df_ventes = pd.DataFrame(
        [
            ("Trustech 2024", "Produit None", None),
            ("Trustech 2024", "Produit NaN", float("nan")),
            ("Trustech 2024", "Produit OK", "CODEOK"),
        ],
        columns=["SESSION", "Nom du produit", "Code marketing"],
    )
    df_articles = pd.DataFrame(
        columns=["session_nom_gc", "article_nom", "code_marketing", "produit_code_kli"],
    )

    out = _build_codemarketing_df(df_ventes, df_articles, "Trustech 2026")

    assert list(out["nom_produit"]) == ["Produit OK"]
    assert "None" not in set(out["code_marketing"])
    assert "nan" not in set(out["code_marketing"])


def test_build_catalogue_enrichment_for_session() -> None:
    df_articles = pd.DataFrame(
        [
            ("Trustech 2026", "CODEA", "P001", 10),
            ("Trustech 2026", "CODEB", "P002", None),
            ("Trustech 2024", "CODEC", "P003", 5),
        ],
        columns=["session_nom_gc", "code_marketing", "produit_code_kli", "stock"],
    )

    out = _build_catalogue_enrichment_df(df_articles, "Trustech 2026")

    assert list(out["produit_code_kli"]) == ["P001", "P002"]
    assert out.loc[out["produit_code_kli"] == "P001", "stock"].iloc[0] == 10


def test_build_codemarketing_falls_back_to_session_nom() -> None:
    # WORKAROUND(session_nom_gc-null): session_nom_gc NULL mais session_nom rempli
    # (ex. RETROMOBILE 2027) → repli sur session_nom pour retrouver le catalogue.
    df_ventes = pd.DataFrame(
        columns=["SESSION", "Nom du produit", "Code marketing"],
    )
    df_articles = pd.DataFrame(
        [(None, "RETROMOBILE 2027", "Produit Z", "CODEZ", "P009")],
        columns=[
            "session_nom_gc",
            "session_nom",
            "article_nom",
            "code_marketing",
            "produit_code_kli",
        ],
    )

    out = _build_codemarketing_df(df_ventes, df_articles, "RETROMOBILE 2027")

    assert list(out["nom_produit"]) == ["Produit Z"]
    assert out.loc[out["nom_produit"] == "Produit Z", "code_marketing"].iloc[0] == "CODEZ"


def test_build_catalogue_enrichment_falls_back_to_session_nom() -> None:
    # WORKAROUND(session_nom_gc-null): repli session_nom quand session_nom_gc est NULL.
    df_articles = pd.DataFrame(
        [(None, "RETROMOBILE 2027", "CODEZ", "P009", 7)],
        columns=[
            "session_nom_gc",
            "session_nom",
            "code_marketing",
            "produit_code_kli",
            "stock",
        ],
    )

    out = _build_catalogue_enrichment_df(df_articles, "RETROMOBILE 2027")

    assert list(out["produit_code_kli"]) == ["P009"]
    assert out.loc[out["produit_code_kli"] == "P009", "stock"].iloc[0] == 7


def test_provision_session_inputs_recreates_files(
    tmp_path, monkeypatch
) -> None:
    input_dir = tmp_path / "input"
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    input_dir.mkdir()

    df_ventes = pd.DataFrame(
        [("Trustech 2024", "Produit A", "CODEA")],
        columns=["SESSION", "Nom du produit", "Code marketing"],
    )
    df_articles = pd.DataFrame(
        [("Trustech 2026", "Produit C", "CODEC", "P003", 4)],
        columns=[
            "session_nom_gc",
            "article_nom",
            "code_marketing",
            "produit_code_kli",
            "stock",
        ],
    )

    class FakeConn:
        def close(self) -> None:
            return None

    def fake_connect(_cfg):
        return FakeConn()

    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.connect", fake_connect
    )
    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.fetch_ventes",
        lambda _conn, _cfg: df_ventes,
    )
    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.fetch_articles",
        lambda _conn, _cfg: df_articles,
    )
    monkeypatch.setenv("VAS_RECOMMENDER_DATA_DIR", str(data_dir))
    monkeypatch.setenv("VAS_RECOMMENDER_INPUT_DIR", str(input_dir))
    monkeypatch.setenv("DATALAKE_SQL_SERVER", "localhost")
    monkeypatch.setenv("DATALAKE_SQL_DATABASE", "db")
    monkeypatch.setenv("DATALAKE_SQL_USER", "u")
    monkeypatch.setenv("DATALAKE_SQL_PASSWORD", "p")

    recommender_dir = input_dir / "sessions" / "trustech-2026" / "recommender"
    existing = recommender_dir / CODEMARKETING_FILENAME
    recommender_dir.mkdir(parents=True)
    existing.write_text("manuel", encoding="utf-8")

    # Par défaut : un fichier déjà présent est conservé, seul le manquant est généré.
    result = provision_session_inputs(
        session="Trustech 2026",
        session_code_analytique="ATRUST26",
        session_slug="trustech-2026",
        salon_name="TRUSTECH",
    )

    codemarketing = recommender_dir / CODEMARKETING_FILENAME
    catalogue = recommender_dir / CATALOGUE_ENRICHISSEMENT_FILENAME

    assert codemarketing.read_text(encoding="utf-8") == "manuel"
    assert result["codemarketing_generated"] is False
    assert result["codemarketing_rows"] is None
    assert catalogue.exists()
    assert result["catalogue_generated"] is True
    assert result["catalogue_rows"] == 1


def test_provision_session_inputs_force_regenerates(tmp_path, monkeypatch) -> None:
    input_dir = tmp_path / "input"
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    input_dir.mkdir()

    df_ventes = pd.DataFrame(
        [("Trustech 2024", "Produit A", "CODEA")],
        columns=["SESSION", "Nom du produit", "Code marketing"],
    )
    df_articles = pd.DataFrame(
        [("Trustech 2026", "Produit C", "CODEC", "P003", 4)],
        columns=[
            "session_nom_gc",
            "article_nom",
            "code_marketing",
            "produit_code_kli",
            "stock",
        ],
    )

    class FakeConn:
        def close(self) -> None:
            return None

    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.connect", lambda _cfg: FakeConn()
    )
    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.fetch_ventes",
        lambda _conn, _cfg: df_ventes,
    )
    monkeypatch.setattr(
        "vas_recommender.session_provision.datalake.fetch_articles",
        lambda _conn, _cfg: df_articles,
    )
    monkeypatch.setenv("VAS_RECOMMENDER_DATA_DIR", str(data_dir))
    monkeypatch.setenv("VAS_RECOMMENDER_INPUT_DIR", str(input_dir))
    monkeypatch.setenv("DATALAKE_SQL_SERVER", "localhost")
    monkeypatch.setenv("DATALAKE_SQL_DATABASE", "db")
    monkeypatch.setenv("DATALAKE_SQL_USER", "u")
    monkeypatch.setenv("DATALAKE_SQL_PASSWORD", "p")

    recommender_dir = input_dir / "sessions" / "trustech-2026" / "recommender"
    recommender_dir.mkdir(parents=True)
    (recommender_dir / CODEMARKETING_FILENAME).write_text("manuel", encoding="utf-8")

    result = provision_session_inputs(
        session="Trustech 2026",
        session_slug="trustech-2026",
        salon_name="TRUSTECH",
        force=True,
    )

    codemarketing = recommender_dir / CODEMARKETING_FILENAME
    assert codemarketing.read_text(encoding="utf-8").startswith("nom_produit,")
    assert "manuel" not in codemarketing.read_text(encoding="utf-8")
    assert result["codemarketing_generated"] is True
    assert result["codemarketing_rows"] >= 1


def test_provision_session_inputs_requires_session() -> None:
    with pytest.raises(ValueError, match="session"):
        provision_session_inputs(session="  ")
