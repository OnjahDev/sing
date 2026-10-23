"""Tests du chargement groups-config.json (source unique back + moteur)."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from vas_recommender.config import (
    DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES,
    Config,
    build_config,
    load_groups_config,
)


def _config_with_input(tmp_path: Path, session: str = "SILMO PARIS 2026") -> Config:
    input_dir = tmp_path / "input"
    input_dir.mkdir(parents=True)
    return Config(
        data_dir=tmp_path,
        input_dir=input_dir,
        work_dir=tmp_path / "work",
        codemarketing_csv=input_dir / "prediction_codemarketing.csv",
        catalogue_enrichissement_csv=input_dir / "catalogue.csv",
        session_cible=session,
    )


def test_load_groups_config_missing_returns_defaults(tmp_path: Path) -> None:
    cfg = _config_with_input(tmp_path)
    loaded = load_groups_config(cfg)
    assert loaded["nomGroupeMap"] == {}
    # Fichier absent → libellés vides mais hors salon = défauts (cf. historyExcludePatterns).
    assert loaded["horsSalonSousSousFamilles"] == DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES


def test_load_groups_config_reads_silmo_fixture(tmp_path: Path) -> None:
    cfg = _config_with_input(tmp_path)
    session_dir = cfg.input_dir / "sessions" / cfg.session_slug
    session_dir.mkdir(parents=True)
    payload = {
        "nomGroupeMap": {"VOBGV02": "Guide de visite", "EEVPR02": "Evénement"},
        "horsSalonSousSousFamilles": ["Catalogue digital"],
    }
    (session_dir / "groups-config.json").write_text(
        json.dumps(payload), encoding="utf-8"
    )
    loaded = load_groups_config(cfg)
    assert loaded["nomGroupeMap"]["VOBGV02"] == "Guide de visite"
    assert loaded["horsSalonSousSousFamilles"] == ["Catalogue digital"]


def test_session_recommender_paths_from_slug(tmp_path: Path) -> None:
    cfg = build_config(
        data_dir=str(tmp_path),
        session_cible="SILMO PARIS 2026",
    )
    assert cfg.session_slug == "silmo-paris-2026"
    assert cfg.session_recommender_dir == (
        cfg.input_dir / "sessions" / "silmo-paris-2026" / "recommender"
    )
    assert cfg.codemarketing_csv == (
        cfg.input_dir / "prediction_codemarketing.csv"
    )
    assert cfg.catalogue_enrichissement_csv == (
        cfg.session_recommender_dir / "input_catalogue_vas.csv"
    )


def test_nom_groupe_mapping_matches_legacy(tmp_path: Path) -> None:
    """nom_groupe identique à l'ancien NOM_GROUPE_MAP pour SILMO."""
    fixture = Path(__file__).resolve().parents[2] / "data" / "input" / "sessions" / "silmo-paris-2026" / "groups-config.json"
    if not fixture.is_file():
        pytest.skip("fixture groups-config SILMO absente du workspace")

    input_dir = fixture.parents[2]  # data/input
    cfg = build_config(data_dir=str(tmp_path), input_dir=str(input_dir))
    loaded = load_groups_config(cfg)
    assert loaded["nomGroupeMap"]["BSGKK01"] == "Kakémono au dessus du stand"
    assert set(loaded["horsSalonSousSousFamilles"]) == {
        "Campagnes Digitales de Contenu",
        "Catalogue digital",
        "Campagnes digitales de Display",
    }
