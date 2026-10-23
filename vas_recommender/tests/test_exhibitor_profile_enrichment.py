"""Tests unitaires enrichissement profil exposant (Calypso + nb éditions + fidélité)."""

from __future__ import annotations

import pandas as pd

from vas_recommender.exhibitor_profile_enrichment import (
    COL_CALYPSO,
    COL_FIDELITE,
    COL_NB_EDITIONS,
    enrich_exposants_cible_profile_columns,
    pick_calypso_dossier_by_sf_account,
    pick_fidelity_by_compte,
    pick_sf_account_id_by_compte,
)

SESSION = "SILMO PARIS 2026"
SESSION_CODE = "ASILMO26"


def test_compute_nb_editions_by_compte():
    df_ventes = pd.DataFrame(
        [
            ("A", "SILMO PARIS 2024"),
            ("A", "SILMO PARIS 2026"),
            ("B", "SILMO PARIS 2026"),
        ],
        columns=["Compte", "SESSION"],
    )
    out = enrich_exposants_cible_profile_columns(
        pd.DataFrame({"Compte": ["A", "B", "C"]}),
        df_ventes=df_ventes,
        df_calypso=pd.DataFrame(),
        session_cible=SESSION,
        session_code_analytique=SESSION_CODE,
    )
    assert out.loc[out["Compte"] == "A", COL_NB_EDITIONS].iloc[0] == "2"
    assert out.loc[out["Compte"] == "B", COL_NB_EDITIONS].iloc[0] == "1"
    assert out.loc[out["Compte"] == "C", COL_NB_EDITIONS].iloc[0] == ""


def test_pick_sf_account_id_uses_latest_order_date():
    df_ventes = pd.DataFrame(
        [
            ("A", SESSION, "001OLD", "2025-01-01"),
            ("A", SESSION, "001NEW", "2026-06-01"),
        ],
        columns=["Compte", "SESSION", "Id SF du compte", "Date de commande"],
    )
    picked = pick_sf_account_id_by_compte(df_ventes, SESSION)
    assert picked.loc[picked["Compte"] == "A", "_sf_account_id"].iloc[0] == "001NEW"


def test_pick_calypso_prioritises_current_session_code():
    df_calypso = pd.DataFrame(
        [
            ("001A", "dossier-old", "ASILMO24", "2024-01-01", "2024-01-02"),
            ("001A", "dossier-new", SESSION_CODE, "2026-01-01", "2026-01-02"),
        ],
        columns=[
            "compte_inscription_id_sf",
            "dossier_id_kli",
            "session_code_analytique",
            "date_commande",
            "date_inscription",
        ],
    )
    picked = pick_calypso_dossier_by_sf_account(df_calypso, SESSION_CODE)
    assert picked["001A"] == "dossier-new"


def test_pick_fidelity_uses_current_session_latest_date():
    df_ventes = pd.DataFrame(
        [
            ("A", SESSION, "Fidèle (Ancien Exposant)", "2026-01-01"),
            ("A", SESSION, "Ultra fidèle", "2026-06-01"),
            ("A", "SILMO PARIS 2024", "Nouveau", "2024-01-01"),
            ("B", SESSION, "Nouveau", "2026-02-01"),
        ],
        columns=["Compte", "SESSION", COL_FIDELITE, "Date de commande"],
    )
    picked = pick_fidelity_by_compte(df_ventes, SESSION)
    assert picked.loc[picked["Compte"] == "A", COL_FIDELITE].iloc[0] == "Ultra fidèle"
    assert picked.loc[picked["Compte"] == "B", COL_FIDELITE].iloc[0] == "Nouveau"


def test_enrich_exposants_cible_adds_fidelity_with_blank_fallback():
    df_exposants = pd.DataFrame({"Compte": ["A", "B", "C"]})
    df_ventes = pd.DataFrame(
        [
            ("A", SESSION, "Ultra fidèle", "2026-01-01"),
            ("B", SESSION, "Abandonniste", "2026-01-01"),
        ],
        columns=["Compte", "SESSION", COL_FIDELITE, "Date de commande"],
    )
    out = enrich_exposants_cible_profile_columns(
        df_exposants,
        df_ventes=df_ventes,
        df_calypso=pd.DataFrame(),
        session_cible=SESSION,
        session_code_analytique=SESSION_CODE,
    )
    assert out.loc[out["Compte"] == "A", COL_FIDELITE].iloc[0] == "Ultra fidèle"
    assert out.loc[out["Compte"] == "B", COL_FIDELITE].iloc[0] == "Abandonniste"
    assert out.loc[out["Compte"] == "C", COL_FIDELITE].iloc[0] == ""


def test_enrich_exposants_cible_merges_klipso_guids_from_dossier_exp():
    df_exposants = pd.DataFrame({"Compte": ["A", "B"]})
    df_ventes = pd.DataFrame(
        [
            ("A", SESSION, "001A", "2026-01-01"),
            ("B", SESSION, "001B", "2026-01-01"),
        ],
        columns=["Compte", "SESSION", "Id SF du compte", "Date de commande"],
    )
    df_calypso = pd.DataFrame(
        [
            ("001A", "DOSSIER-A", SESSION_CODE, "2026-01-01", "2026-01-02"),
        ],
        columns=[
            "compte_inscription_id_sf",
            "dossier_id_kli",
            "session_code_analytique",
            "date_commande",
            "date_inscription",
        ],
    )
    df_dossier_exp = pd.DataFrame(
        [
            ("DOSSIER-A", "SOC-A", "IND-A"),
        ],
        columns=["dossier_id", "id_societe_kli", "id_contact_participation_kli"],
    )
    out = enrich_exposants_cible_profile_columns(
        df_exposants,
        df_ventes=df_ventes,
        df_calypso=df_calypso,
        df_dossier_exp=df_dossier_exp,
        session_cible=SESSION,
        session_code_analytique=SESSION_CODE,
    )
    assert out.loc[out["Compte"] == "A", "Id société Klipso"].iloc[0] == "SOC-A"
    assert out.loc[out["Compte"] == "A", "Id contact participation Klipso"].iloc[0] == "IND-A"
    assert out.loc[out["Compte"] == "B", "Id société Klipso"].iloc[0] == ""
    assert out.loc[out["Compte"] == "B", "Id contact participation Klipso"].iloc[0] == ""


def test_enrich_exposants_cible_merges_calypso_on_sf_account():
    df_exposants = pd.DataFrame({"Compte": ["A", "B"]})
    df_ventes = pd.DataFrame(
        [
            ("A", SESSION, "001A", "2026-01-01"),
            ("B", SESSION, "001B", "2026-01-01"),
        ],
        columns=["Compte", "SESSION", "Id SF du compte", "Date de commande"],
    )
    df_calypso = pd.DataFrame(
        [
            ("001A", "CALYPSO-A", SESSION_CODE, "2026-01-01", "2026-01-02"),
        ],
        columns=[
            "compte_inscription_id_sf",
            "dossier_id_kli",
            "session_code_analytique",
            "date_commande",
            "date_inscription",
        ],
    )
    out = enrich_exposants_cible_profile_columns(
        df_exposants,
        df_ventes=df_ventes,
        df_calypso=df_calypso,
        session_cible=SESSION,
        session_code_analytique=SESSION_CODE,
    )
    assert out.loc[out["Compte"] == "A", COL_CALYPSO].iloc[0] == "CALYPSO-A"
    assert out.loc[out["Compte"] == "B", COL_CALYPSO].iloc[0] == ""
