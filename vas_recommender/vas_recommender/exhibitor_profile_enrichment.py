"""Enrichissement profil exposant pour ``exposants_cible.csv``.

Calcule ``Nb éditions`` (historique ventes SILMO), ``Identifiant dossier Calypso``
(jointure ventes → ``fact_ca_commande_kli``, avec priorité ``session_code_analytique``
sur l'édition courante puis repli historique SILMO) et ``Fidélité`` (statut de
fidélité de l'édition courante, repris des ventes de la session cible).
"""

from __future__ import annotations

import pandas as pd

COL_NB_EDITIONS = "Nb éditions"
COL_CALYPSO = "Identifiant dossier Calypso"
COL_FIDELITE = "Fidélité"
COL_SOCIETE_KLIPSO = "Id société Klipso"
COL_CONTACT_KLIPSO = "Id contact participation Klipso"


def compute_nb_editions_by_compte(df_ventes: pd.DataFrame) -> pd.DataFrame:
    """Nombre de sessions SILMO distinctes par ``Compte`` (toutes ventes chargées)."""
    if df_ventes.empty or "Compte" not in df_ventes.columns or "SESSION" not in df_ventes.columns:
        return pd.DataFrame(columns=["Compte", COL_NB_EDITIONS])

    nb = (
        df_ventes.groupby("Compte", dropna=False)["SESSION"]
        .nunique()
        .rename(COL_NB_EDITIONS)
        .reset_index()
    )
    return nb


def pick_fidelity_by_compte(
    df_ventes: pd.DataFrame,
    session_cible: str,
) -> pd.DataFrame:
    """Statut ``Fidélité`` par ``Compte`` repris des ventes de l'édition courante.

    La fidélité est portée par chaque ligne de vente (``mvp_ai_vas_ventes``) ; pour la
    session cible elle est constante par compte. On retient la valeur la plus récente
    (par ``Date de commande``) afin d'être robuste si plusieurs lignes diffèrent.
    """
    required = {"Compte", "SESSION", COL_FIDELITE}
    if df_ventes.empty or not required.issubset(df_ventes.columns):
        return pd.DataFrame(columns=["Compte", COL_FIDELITE])

    df = df_ventes[df_ventes["SESSION"] == session_cible].copy()
    df[COL_FIDELITE] = df[COL_FIDELITE].astype(str).str.strip()
    df = df[df[COL_FIDELITE].ne("") & df[COL_FIDELITE].ne("nan")]
    if df.empty:
        return pd.DataFrame(columns=["Compte", COL_FIDELITE])

    if "Date de commande" in df.columns:
        df["_date_cmd"] = pd.to_datetime(df["Date de commande"], errors="coerce")
        df = df.sort_values(
            by=["Compte", "_date_cmd"],
            ascending=[True, False],
            na_position="last",
        )
    return df.drop_duplicates("Compte", keep="first")[["Compte", COL_FIDELITE]]


def pick_sf_account_id_by_compte(
    df_ventes: pd.DataFrame,
    session_cible: str,
) -> pd.DataFrame:
    """Id SF compte (001…) par ``Compte``, depuis les ventes de l'édition courante."""
    required = {"Compte", "SESSION", "Id SF du compte", "Date de commande"}
    if df_ventes.empty or not required.issubset(df_ventes.columns):
        return pd.DataFrame(columns=["Compte", "_sf_account_id"])

    df = df_ventes[df_ventes["SESSION"] == session_cible].copy()
    df["_sf_account_id"] = df["Id SF du compte"].astype(str).str.strip()
    df = df[df["_sf_account_id"].ne("") & df["_sf_account_id"].ne("nan")]
    if df.empty:
        return pd.DataFrame(columns=["Compte", "_sf_account_id"])

    df["_date_cmd"] = pd.to_datetime(df["Date de commande"], errors="coerce")
    df = df.sort_values(
        by=["Compte", "_date_cmd"],
        ascending=[True, False],
        na_position="last",
    )
    return df.drop_duplicates("Compte", keep="first")[["Compte", "_sf_account_id"]]


def pick_calypso_dossier_by_sf_account(
    df_calypso: pd.DataFrame,
    session_code_analytique: str,
) -> pd.Series:
    """``dossier_id_kli`` par ``compte_inscription_id_sf`` (priorité édition courante)."""
    if df_calypso.empty:
        return pd.Series(dtype=str)

    required = {
        "compte_inscription_id_sf",
        "dossier_id_kli",
        "session_code_analytique",
        "date_commande",
        "date_inscription",
    }
    if not required.issubset(df_calypso.columns):
        return pd.Series(dtype=str)

    df = df_calypso.copy()
    for col in ("compte_inscription_id_sf", "dossier_id_kli", "session_code_analytique"):
        df[col] = df[col].astype(str).str.strip()
    df = df[
        df["compte_inscription_id_sf"].ne("")
        & df["compte_inscription_id_sf"].ne("nan")
        & df["dossier_id_kli"].ne("")
        & df["dossier_id_kli"].ne("nan")
    ]
    if df.empty:
        return pd.Series(dtype=str)

    target = session_code_analytique.strip()
    df["_session_prio"] = (df["session_code_analytique"] == target).astype(int)
    df["_date_cmd"] = pd.to_datetime(df["date_commande"], errors="coerce")
    df["_date_inscr"] = pd.to_datetime(df["date_inscription"], errors="coerce")
    df = df.sort_values(
        by=[
            "compte_inscription_id_sf",
            "_session_prio",
            "_date_cmd",
            "_date_inscr",
            "dossier_id_kli",
        ],
        ascending=[True, False, False, False, False],
        na_position="last",
    )
    picked = df.drop_duplicates("compte_inscription_id_sf", keep="first")
    return picked.set_index("compte_inscription_id_sf")["dossier_id_kli"]


def enrich_klipso_guid_columns(
    df: pd.DataFrame,
    df_dossier_exp: pd.DataFrame,
    *,
    calypso_col: str = COL_CALYPSO,
) -> pd.DataFrame:
    """Mappe IdSociete / IdContactParticipation depuis klipso.dossier_exp."""
    out = df.copy()
    if calypso_col not in out.columns:
        out[COL_SOCIETE_KLIPSO] = ""
        out[COL_CONTACT_KLIPSO] = ""
        return out

    if df_dossier_exp.empty or "dossier_id" not in df_dossier_exp.columns:
        out[COL_SOCIETE_KLIPSO] = ""
        out[COL_CONTACT_KLIPSO] = ""
        return out

    lookup = df_dossier_exp.copy()
    lookup["dossier_id"] = lookup["dossier_id"].astype(str).str.strip()
    lookup = lookup[lookup["dossier_id"].ne("") & lookup["dossier_id"].ne("nan")]
    if lookup.empty:
        out[COL_SOCIETE_KLIPSO] = ""
        out[COL_CONTACT_KLIPSO] = ""
        return out

    for col in ("id_societe_kli", "id_contact_participation_kli"):
        if col in lookup.columns:
            lookup[col] = lookup[col].astype(str).str.strip().replace("nan", "")

    indexed = lookup.set_index("dossier_id")
    dossier_ids = out[calypso_col].astype(str).str.strip()
    societe = (
        indexed["id_societe_kli"]
        if "id_societe_kli" in indexed.columns
        else pd.Series(dtype=str)
    )
    contact = (
        indexed["id_contact_participation_kli"]
        if "id_contact_participation_kli" in indexed.columns
        else pd.Series(dtype=str)
    )
    out[COL_SOCIETE_KLIPSO] = dossier_ids.map(societe)
    out[COL_CONTACT_KLIPSO] = dossier_ids.map(contact)
    out[COL_SOCIETE_KLIPSO] = out[COL_SOCIETE_KLIPSO].fillna("").astype(str)
    out[COL_CONTACT_KLIPSO] = out[COL_CONTACT_KLIPSO].fillna("").astype(str)
    return out


def enrich_exposants_cible_profile_columns(
    df_exposants_cible: pd.DataFrame,
    *,
    df_ventes: pd.DataFrame,
    df_calypso: pd.DataFrame,
    df_dossier_exp: pd.DataFrame | None = None,
    session_cible: str,
    session_code_analytique: str,
) -> pd.DataFrame:
    """Ajoute profil exposant (Calypso, nb éditions, fidélité, GUID Klipso)."""
    out = df_exposants_cible.copy()

    nb_editions = compute_nb_editions_by_compte(df_ventes)
    out = out.merge(nb_editions, on="Compte", how="left")

    fidelity = pick_fidelity_by_compte(df_ventes, session_cible)
    if COL_FIDELITE in out.columns:
        out = out.drop(columns=[COL_FIDELITE])
    out = out.merge(fidelity, on="Compte", how="left")

    sf_by_compte = pick_sf_account_id_by_compte(df_ventes, session_cible)
    dossier_by_sf = pick_calypso_dossier_by_sf_account(df_calypso, session_code_analytique)
    if not sf_by_compte.empty:
        sf_by_compte[COL_CALYPSO] = sf_by_compte["_sf_account_id"].map(dossier_by_sf)
        out = out.merge(sf_by_compte[["Compte", COL_CALYPSO]], on="Compte", how="left")
    else:
        out[COL_CALYPSO] = ""

    out = enrich_klipso_guid_columns(
        out,
        df_dossier_exp if df_dossier_exp is not None else pd.DataFrame(),
    )

    out[COL_NB_EDITIONS] = out[COL_NB_EDITIONS].apply(
        lambda x: "" if pd.isna(x) else str(int(x))
    )
    out[COL_CALYPSO] = out[COL_CALYPSO].fillna("").astype(str)
    out[COL_FIDELITE] = out[COL_FIDELITE].fillna("").astype(str)

    return out
