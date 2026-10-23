"""Tests du scoping multi-session : dérivations de filtres datalake (année, préfixe
analytique), câblage des requêtes paramétrées, et exclusions d'historique
configurables. Aucun datalake réel (``pd.read_sql`` est monkeypatché)."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest

import vas_recommender.datalake as dl
from vas_recommender.config import (
    DEFAULT_HISTORY_EXCLUDE_PATTERNS,
    DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES,
    analytique_prefix,
    build_config,
    history_exclude_regex,
    load_groups_config,
)


# --- dérivations pures -------------------------------------------------------

def test_analytique_prefix_strips_year() -> None:
    assert analytique_prefix("ASILMO26") == "ASILMO%"
    assert analytique_prefix("AEXPO2030") == "AEXPO%"
    assert analytique_prefix("") == "%"


def test_config_session_year_extracted_from_label(tmp_path: Path) -> None:
    cfg = build_config(data_dir=str(tmp_path), session_cible="EXPO LYON 2030")
    assert cfg.session_year == 2030


def test_config_session_year_reads_two_digit_label(tmp_path: Path) -> None:
    cfg = build_config(data_dir=str(tmp_path), session_cible="Wine Paris & Vinexpo Paris 27")
    assert cfg.session_year == 2027


def test_config_session_year_raises_without_year(tmp_path: Path) -> None:
    from vas_recommender.config import ConfigError

    cfg = build_config(data_dir=str(tmp_path), session_cible="SALON SANS ANNEE")
    with pytest.raises(ConfigError):
        _ = cfg.session_year


def test_config_scoping_for_non_silmo_session(tmp_path: Path) -> None:
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="EXPO LYON 2030",
        session_code_analytique="AEXPO30",
        salon_name="EXPO",
    )
    assert cfg.session_year == 2030
    assert cfg.session_analytique_prefix == "AEXPO%"
    assert cfg.session_slug == "expo-lyon-2030"


def test_salon_name_from_env(tmp_path: Path) -> None:
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="SILMO PARIS 2026",
        env={"VAS_RECOMMENDER_SALON_NAME": "SILMO"},
    )
    assert cfg.salon_name == "SILMO"


# --- câblage des requêtes datalake (paramétrées, sans DB) --------------------

def test_datalake_queries_have_no_hardcoded_salon() -> None:
    for query in (
        dl.QUERY_SALON_SESSION_LABELS,
        dl.QUERY_VENTES,
        dl.QUERY_PROSPECTION,
        dl.QUERY_ARTICLES,
        dl.QUERY_ARTICLES_BY_ANALYTIQUE,
        dl.QUERY_CALYPSO,
    ):
        lowered = query.lower()
        assert "silmo" not in lowered
        assert "?" in query  # placeholder paramétré


def _capture_read_sql(monkeypatch, salon_labels: list[str]) -> list[dict]:
    """Monkeypatch ``read_sql``: the salon referential returns ``salon_labels``."""
    captured: list[dict] = []

    def fake_read_sql(sql, conn, params=None):
        captured.append({"sql": sql, "params": params})
        if sql == dl.QUERY_SALON_SESSION_LABELS:
            return pd.DataFrame({"label": salon_labels})
        return pd.DataFrame()

    monkeypatch.setattr(dl.pd, "read_sql", fake_read_sql)
    return captured


def test_fetch_functions_scope_on_salon_referential(tmp_path: Path, monkeypatch) -> None:
    captured = _capture_read_sql(monkeypatch, ["SILMO 2019", "SILMO PARIS 2025"])
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="SILMO PARIS 2026",
        session_code_analytique="ASILMO26",
        salon_name="SILMO",
    )
    conn = object()  # jamais utilisé (read_sql monkeypatché)
    dl.fetch_ventes(conn, cfg)
    dl.fetch_prospection(conn, cfg)
    dl.fetch_articles(conn, cfg)
    dl.fetch_calypso(conn, cfg)

    labels_json = json.dumps(["SILMO 2019", "SILMO PARIS 2025", "SILMO PARIS 2026"])
    queries = [c for c in captured if c["sql"] != dl.QUERY_SALON_SESSION_LABELS]
    lookups = [c for c in captured if c["sql"] == dl.QUERY_SALON_SESSION_LABELS]
    assert all(c["params"] == ["ASILMO26"] for c in lookups)
    assert queries[0] == {"sql": dl.QUERY_VENTES, "params": [labels_json]}
    assert queries[1] == {"sql": dl.QUERY_PROSPECTION, "params": [labels_json]}
    assert queries[2] == {"sql": dl.QUERY_ARTICLES, "params": [labels_json]}
    assert queries[3]["params"] == ["ASILMO%"]  # calypso


def test_fetch_functions_keep_target_session_when_code_unknown(
    tmp_path: Path, monkeypatch
) -> None:
    captured = _capture_read_sql(monkeypatch, [])
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="NOUVEAU SALON 2027",
        session_code_analytique="ANOUV27",
        salon_name="NOUVEAU",
    )
    conn = object()
    dl.fetch_ventes(conn, cfg)
    dl.fetch_prospection(conn, cfg)

    only_target = json.dumps(["NOUVEAU SALON 2027"])
    queries = [c for c in captured if c["sql"] != dl.QUERY_SALON_SESSION_LABELS]
    assert queries[0] == {"sql": dl.QUERY_VENTES, "params": [only_target]}
    assert queries[1] == {"sql": dl.QUERY_PROSPECTION, "params": [only_target]}


def test_salon_labels_query_falls_back_on_code_prefix() -> None:
    """A session without ``salon_nom`` yet (ASIAL28) borrows the salon of its most
    recent sibling with the same prefix + exactly two digits (ASIAL26 -> SIAL)."""
    sql = dl.QUERY_SALON_SESSION_LABELS
    assert "LIKE LEFT(p.code, LEN(p.code) - 2) + N'[0-9][0-9]'" in sql
    assert "s.salon_nom IS NOT NULL" in sql
    assert "THEN 0 ELSE 1 END" in sql  # exact code wins over the prefix


def test_fetch_articles_falls_back_to_analytique_prefix(
    tmp_path: Path, monkeypatch
) -> None:
    calls: list[list[str | None]] = []

    def fake_read_sql(sql, conn, params=None):
        calls.append(list(params or []))
        if "session_nom_gc" in sql:
            return pd.DataFrame()
        return pd.DataFrame([{"session_nom_gc": "TRUSTECH 2026"}])

    monkeypatch.setattr(dl.pd, "read_sql", fake_read_sql)
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="TRUSTECH 2026",
        session_code_analytique="ATRUST26",
        salon_name="TRUSTECH",
    )
    result = dl.fetch_articles(object(), cfg)
    assert len(result) == 1
    assert calls[0] == ["ATRUST26"]  # salon referential: unknown code
    assert calls[1] == [json.dumps(["TRUSTECH 2026"])]  # target session only: empty
    assert calls[2] == ["ATRUST%"]  # analytic prefix fallback


# --- exclusions d'historique configurables -----------------------------------

def _config_with_groups(tmp_path: Path, payload: dict | None) -> "object":
    cfg = build_config(data_dir=str(tmp_path), session_cible="SILMO PARIS 2026")
    if payload is not None:
        session_dir = cfg.input_dir / "sessions" / cfg.session_slug
        session_dir.mkdir(parents=True, exist_ok=True)
        (session_dir / "groups-config.json").write_text(
            json.dumps(payload), encoding="utf-8"
        )
    return cfg


def test_history_exclude_default_when_no_config(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, None)
    loaded = load_groups_config(cfg)
    assert loaded["historyExcludePatterns"] == DEFAULT_HISTORY_EXCLUDE_PATTERNS
    assert history_exclude_regex(cfg) == "ISTANBUL|SINGAPORE"


def test_history_exclude_default_when_key_absent(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"nomGroupeMap": {}, "horsSalonSousSousFamilles": []})
    assert load_groups_config(cfg)["historyExcludePatterns"] == DEFAULT_HISTORY_EXCLUDE_PATTERNS


def test_history_exclude_override(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"historyExcludePatterns": ["BERLIN"]})
    assert load_groups_config(cfg)["historyExcludePatterns"] == ["BERLIN"]
    assert history_exclude_regex(cfg) == "BERLIN"


def test_history_exclude_empty_list_disables_filter(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"historyExcludePatterns": []})
    assert load_groups_config(cfg)["historyExcludePatterns"] == []
    assert history_exclude_regex(cfg) == ""


# --- sous-sous-familles hors salon configurables -----------------------------

def test_hors_salon_default_when_no_config(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, None)
    assert (
        load_groups_config(cfg)["horsSalonSousSousFamilles"]
        == DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES
    )


def test_hors_salon_default_when_key_absent(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"nomGroupeMap": {}})
    assert (
        load_groups_config(cfg)["horsSalonSousSousFamilles"]
        == DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES
    )


def test_hors_salon_override(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"horsSalonSousSousFamilles": ["Catalogue digital"]})
    assert load_groups_config(cfg)["horsSalonSousSousFamilles"] == ["Catalogue digital"]


def test_hors_salon_empty_list_disables(tmp_path: Path) -> None:
    cfg = _config_with_groups(tmp_path, {"horsSalonSousSousFamilles": []})
    assert load_groups_config(cfg)["horsSalonSousSousFamilles"] == []


# --- bout-en-bout : l'année de la session pilote la récence (salon non-SILMO) -

def test_recommendation_uses_session_year_for_non_silmo(tmp_path: Path) -> None:
    """Sur une session « EXPO LYON 2030 » avec un achat 2028, la récence doit valoir
    2030 - 2028 = 2 (preuve que l'année n'est plus codée en dur à 2026)."""
    from vas_recommender.recommendation import run_recommendation

    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="EXPO LYON 2030",
        session_code_analytique="AEXPO30",
        salon_name="EXPO",
    )
    cfg.ensure_dirs()
    interim = cfg.interim_dir

    pd.DataFrame({"Compte": ["A"]}).to_csv(interim / "exposants_cible.csv", index=False)
    pd.DataFrame(
        [("A", "EXPO LYON 2028", "BUS01", 2)],
        columns=["Compte", "SESSION", "code_marketing_enriched", "Quantité commandée"],
    ).to_csv(interim / "historiques_ventes_exposants_cible.csv", index=False)
    pd.DataFrame(
        [
            ("BUS01", "Business", "Sub B", "Business item", "PBUS01", "Business article", 100),
            ("VIS01", "Visibilité", "Sub V", "Visi item", "PVIS01", "Visi article", 200),
        ],
        columns=[
            "code_marketing", "sous_famille", "sous_sous_famille",
            "article_nom_kli", "produit_code_kli", "article_nom", "tarif_base_produit",
        ],
    ).to_csv(interim / "catalogue_vas_26.csv", index=False)
    # VIS01 alimente le chemin top_best_seller (produit non déjà recommandé à A).
    pd.DataFrame(
        [
            ("EXPO LYON 2028", "A", "BUS01", 1000, 2),
            ("EXPO LYON 2028", "B", "VIS01", 800, 1),
        ],
        columns=["SESSION", "Compte", "code_marketing_enriched", "CA commandé HT", "Quantité commandée"],
    ).to_csv(interim / "ventes_interim.csv", index=False)

    run_recommendation(cfg)

    reco = pd.read_csv(cfg.processed_path("recommendations.csv"))
    hist = reco[
        (reco["Compte"] == "A")
        & (reco["code_marketing_enriched"] == "BUS01")
        & (reco["Logique"] == "achat_historique")
    ]
    assert len(hist) == 1
    assert int(hist.iloc[0]["recence"]) == 2


# --- bout-en-bout : hors_salon dérivé du catalogue par sous-sous-famille -------

def _write_hors_salon_fixtures(cfg) -> None:
    """Catalogue minimal : DIG01 en « Catalogue digital » (hors salon), BUS01/VIS01 hors champ.
    VIS01 (vendu par B) alimente le chemin top_best_seller pour A, comme l'e2e existant."""
    interim = cfg.interim_dir
    pd.DataFrame({"Compte": ["A"]}).to_csv(interim / "exposants_cible.csv", index=False)
    pd.DataFrame(
        [("A", "SILMO PARIS 2024", "BUS01", 2)],
        columns=["Compte", "SESSION", "code_marketing_enriched", "Quantité commandée"],
    ).to_csv(interim / "historiques_ventes_exposants_cible.csv", index=False)
    pd.DataFrame(
        [
            ("BUS01", "Business", "Sub B", "Business item", "PBUS01", "Business article", 100),
            ("VIS01", "Visibilité", "Sub V", "Visi item", "PVIS01", "Visi article", 200),
            ("DIG01", "Visibilité", "Catalogue digital", "Cat digital", "PDIG01", "Catalogue digital article", 50),
        ],
        columns=[
            "code_marketing", "sous_famille", "sous_sous_famille",
            "article_nom_kli", "produit_code_kli", "article_nom", "tarif_base_produit",
        ],
    ).to_csv(interim / "catalogue_vas_26.csv", index=False)
    pd.DataFrame(
        [
            ("SILMO PARIS 2024", "A", "BUS01", 1000, 2),
            ("SILMO PARIS 2024", "B", "VIS01", 800, 1),
        ],
        columns=["SESSION", "Compte", "code_marketing_enriched", "CA commandé HT", "Quantité commandée"],
    ).to_csv(interim / "ventes_interim.csv", index=False)


def test_hors_salon_derived_from_sous_sous_famille(tmp_path: Path) -> None:
    """La config nomme la catégorie en minuscules ; le matching doit la retrouver malgré
    la casse du catalogue, et poser ``vas_hors_salon = 1`` sur le code dérivé."""
    from vas_recommender.recommendation import run_recommendation

    cfg = _config_with_groups(tmp_path, {"horsSalonSousSousFamilles": ["catalogue digital"]})
    cfg.ensure_dirs()
    _write_hors_salon_fixtures(cfg)

    run_recommendation(cfg)

    reco = pd.read_csv(cfg.processed_path("recommendations.csv"))
    hs = reco[reco["Logique"] == "hors_salon"]
    assert set(hs["code_marketing_enriched"]) == {"DIG01"}
    assert (hs["vas_hors_salon"] == 1).all()
    # BUS01 (hors champ) ne doit jamais être marqué hors salon.
    assert (reco.loc[reco["code_marketing_enriched"] == "BUS01", "vas_hors_salon"] == 0).all()


def test_hors_salon_empty_list_produces_no_rows(tmp_path: Path) -> None:
    """``horsSalonSousSousFamilles: []`` désactive entièrement la logique hors salon."""
    from vas_recommender.recommendation import run_recommendation

    cfg = _config_with_groups(tmp_path, {"horsSalonSousSousFamilles": []})
    cfg.ensure_dirs()
    _write_hors_salon_fixtures(cfg)

    run_recommendation(cfg)

    reco = pd.read_csv(cfg.processed_path("recommendations.csv"))
    assert (reco["Logique"] != "hors_salon").all()
    assert (reco["vas_hors_salon"] == 0).all()
