"""Port de ``datascience/src/modeling/recommendation.py``.

Produit, pour chaque exposant cible, trois logiques de recommandation (``achat_historique``,
``top_best_seller``, ``hors_salon``) et écrit ``recommendations.csv``. Logique reprise
**verbatim** ; seuls les chemins (via :class:`~vas_recommender.config.Config`) et la session
(``config.session_cible``) sont paramétrés.
"""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd

from .config import HALF_LIFE, Config, load_groups_config, parse_session_year
from .group_labels import group_name, load_group_labels

log = logging.getLogger(__name__)

OBJECTIFS_PARTICIPATION = ["Business", "Visibilité", "Expérience"]
TOP_N_PAR_OBJECTIF = 3

def run_recommendation(config: Config) -> None:
    config.ensure_dirs()
    session_cible = config.session_cible
    session_year = config.session_year
    groups_cfg = load_groups_config(config)
    nom_groupe_map = groups_cfg["nomGroupeMap"]
    hors_salon_familles = groups_cfg["horsSalonSousSousFamilles"]

    df_exposants_cible = pd.read_csv(config.interim_path("exposants_cible.csv"))
    df_historiques = pd.read_csv(config.interim_path("historiques_ventes_exposants_cible.csv"))
    df_catalogue_26 = pd.read_csv(config.interim_path("catalogue_vas_26.csv"))
    if "stock_disponible" in df_catalogue_26.columns:
        hors_stock = df_catalogue_26["stock_disponible"].notna() & (df_catalogue_26["stock_disponible"] <= 0)
        n_exclus = hors_stock.sum()
        if n_exclus:
            log.info("%d produit(s) exclus du catalogue %d (stock_disponible <= 0)", n_exclus, session_year)
        df_catalogue_26 = df_catalogue_26[~hors_stock]
    # Card name = generic product of the code marketing, never one of its formats (#47).
    group_labels = load_group_labels(config.code_marketing_labels_file)
    df_catalogue_26["nom_groupe"] = df_catalogue_26["code_marketing"].map(
        lambda code: group_name(code if isinstance(code, str) else "", nom_groupe_map, group_labels)
    )

    # hors_salon : codes dérivés du catalogue par sous-sous-famille (matching insensible à
    # la casse + trim, la casse étant incohérente dans la source).
    hors_salon_wanted = {f.strip().casefold() for f in hors_salon_familles}
    if hors_salon_wanted and "sous_sous_famille" in df_catalogue_26.columns:
        hors_salon_mask = (
            df_catalogue_26["sous_sous_famille"].astype(str).str.strip().str.casefold().isin(hors_salon_wanted)
        )
        hors_salon_codes = set(df_catalogue_26.loc[hors_salon_mask, "code_marketing"].dropna())
    else:
        hors_salon_codes = set()
    log.info(
        "hors_salon : %d code(s) dérivé(s) de %d sous-sous-famille(s)",
        len(hors_salon_codes),
        len(hors_salon_wanted),
    )

    # Produits achetés dans le passé (hors session en cours)
    df_historiques_passes = df_historiques[df_historiques["SESSION"] != session_cible].copy()

    produits_26 = set(
        df_historiques[df_historiques["SESSION"] == session_cible]["code_marketing_enriched"].dropna()
    )
    produits_catalogue_26 = set(df_catalogue_26["code_marketing"].dropna())

    # Agrégation par (Compte, code_marketing) : une ligne par famille produit
    df_historiques_passes["recence"] = (
        session_year - df_historiques_passes["SESSION"].map(parse_session_year).astype(float)
    ).astype("Int64")

    df_hist_agg = (
        df_historiques_passes.groupby(["Compte", "code_marketing_enriched"], dropna=True)
        .agg(frequence=("Quantité commandée", "sum"), recence=("recence", "min"))
        .reset_index()
    )
    df_hist_agg = df_hist_agg[df_hist_agg["code_marketing_enriched"].isin(produits_catalogue_26)]

    df_recommendations = df_exposants_cible[["Compte"]].merge(df_hist_agg, on="Compte", how="left")
    df_recommendations = df_recommendations[df_recommendations["code_marketing_enriched"].notna()]

    df_recommendations["Logique"] = "achat_historique"
    df_recommendations["achat_26"] = (
        df_recommendations["code_marketing_enriched"].isin(produits_26).astype(int)
    )

    # Top N best sellers par objectif de participation
    df_ventes = pd.read_csv(config.interim_path("ventes_interim.csv"))
    decay = np.log(2) / HALF_LIFE

    df_ventes_famille = df_ventes[
        df_ventes["code_marketing_enriched"].isin(produits_catalogue_26)
    ].merge(
        df_catalogue_26[["code_marketing", "sous_famille"]],
        left_on="code_marketing_enriched",
        right_on="code_marketing",
        how="left",
    )
    df_ventes_famille["recence"] = (
        session_year - df_ventes_famille["SESSION"].map(parse_session_year).astype(float)
    )
    df_ventes_famille["qty_weighted"] = df_ventes_famille["Quantité commandée"] * np.exp(
        -decay * df_ventes_famille["recence"]
    )

    top_par_objectif: dict[str, pd.DataFrame] = {}
    for obj in OBJECTIFS_PARTICIPATION:
        top_par_objectif[obj] = (
            df_ventes_famille[df_ventes_famille["sous_famille"] == obj]
            .groupby("code_marketing_enriched", dropna=True)["qty_weighted"]
            .sum()
            .reset_index()
            .rename(columns={"qty_weighted": "qty_globale"})
            .sort_values("qty_globale", ascending=False)
            .head(TOP_N_PAR_OBJECTIF)
        )

    produits_par_compte = (
        df_recommendations[df_recommendations["code_marketing_enriched"].notna()]
        .groupby("Compte")["code_marketing_enriched"]
        .apply(set)
    )

    rows_best_sellers = []
    for compte in df_exposants_cible["Compte"]:
        deja_recommandes = produits_par_compte.get(compte, set())
        deja_ajoutes: set = set()
        for _obj, top_obj in top_par_objectif.items():
            for _, row in top_obj.iterrows():
                code = row["code_marketing_enriched"]
                if code not in deja_recommandes and code not in deja_ajoutes:
                    rows_best_sellers.append(
                        {
                            "Compte": compte,
                            "code_marketing_enriched": code,
                            "Logique": "top_best_seller",
                            "achat_26": int(code in produits_26),
                            "recence": pd.NA,
                            "frequence": 0,
                            "qty_globale": row["qty_globale"],
                        }
                    )
                    deja_ajoutes.add(code)

    df_best_sellers = pd.DataFrame(rows_best_sellers)
    df_recommendations = pd.concat([df_recommendations, df_best_sellers], ignore_index=True)
    # Aucun best seller (ex. sous_famille de la session ≠ OBJECTIFS_PARTICIPATION) :
    # la colonne qty_globale n'existe alors pas, on la crée pour la suite du scoring.
    if "qty_globale" not in df_recommendations.columns:
        df_recommendations["qty_globale"] = pd.NA

    # hors_salon : produits de communication hors salon absents des deux logiques précédentes
    # (codes déjà dérivés du catalogue ci-dessus)
    produits_hors_salon = list(hors_salon_codes)
    produits_par_compte_all = (
        df_recommendations[df_recommendations["code_marketing_enriched"].notna()]
        .groupby("Compte")["code_marketing_enriched"]
        .apply(set)
    )
    rows_hors_salon = []
    for compte in df_exposants_cible["Compte"]:
        deja = produits_par_compte_all.get(compte, set())
        for code in produits_hors_salon:
            if code not in deja:
                rows_hors_salon.append(
                    {
                        "Compte": compte,
                        "code_marketing_enriched": code,
                        "Logique": "hors_salon",
                        "achat_26": int(code in produits_26),
                        "recence": pd.NA,
                        "frequence": 0,
                        "qty_globale": pd.NA,
                    }
                )
    df_hors_salon = pd.DataFrame(rows_hors_salon)
    df_recommendations = pd.concat([df_recommendations, df_hors_salon], ignore_index=True)

    # achat_historique : frequence * exp(-ln(2)/HALF_LIFE * recence), normalisé sur 10 par compte
    recence_num = pd.to_numeric(df_recommendations["recence"], errors="coerce")
    df_recommendations["score"] = df_recommendations["frequence"] * np.exp(-decay * recence_num)

    mask_hist = df_recommendations["Logique"] == "achat_historique"
    max_par_compte = df_recommendations.loc[mask_hist].groupby("Compte")["score"].transform("max")
    df_recommendations.loc[mask_hist, "score"] = (
        df_recommendations.loc[mask_hist, "score"] / max_par_compte * 10
    )

    # top_best_seller : score dans (-1, 0), en dessous des achat_historique
    mask_bs = df_recommendations["Logique"] == "top_best_seller"
    qty_bs = pd.to_numeric(df_recommendations.loc[mask_bs, "qty_globale"], errors="coerce")
    df_recommendations.loc[mask_bs, "score"] = qty_bs / qty_bs.max() - 1

    # hors_salon : score = -1, en dessous des top_best_seller
    df_recommendations.loc[df_recommendations["Logique"] == "hors_salon", "score"] = -1

    # Jointure finale avec le catalogue 2026 : une ligne par klipso ID
    cols_catalogue = [
        "code_marketing",
        "article_nom_kli",
        "produit_code_kli",
        "article_nom",
        "sous_famille",
        "sous_sous_famille",
        "nom_groupe",
        "tarif_base_produit",
    ]
    if "stock_disponible" in df_catalogue_26.columns:
        cols_catalogue.append("stock_disponible")
    df_recommendations = df_recommendations.merge(
        df_catalogue_26[cols_catalogue],
        left_on="code_marketing_enriched",
        right_on="code_marketing",
        how="left",
    ).drop(columns="code_marketing")

    if "stock_disponible" in df_recommendations.columns:
        hors_stock = df_recommendations["stock_disponible"].notna() & (df_recommendations["stock_disponible"] <= 0)
        n_exclus = hors_stock.sum()
        if n_exclus:
            log.info("%d variante(s) exclue(s) des recommandations (stock_disponible <= 0)", n_exclus)
        df_recommendations = df_recommendations[~hors_stock].drop(columns="stock_disponible")

    df_recommendations["vas_hors_salon"] = (
        df_recommendations["code_marketing_enriched"].isin(hors_salon_codes).astype(int)
    )

    # À score égal (variantes du même code_marketing), trier par prix croissant
    df_recommendations = df_recommendations.sort_values(
        ["Compte", "score", "tarif_base_produit"],
        ascending=[True, False, True],
    ).reset_index(drop=True)

    out = config.processed_path("recommendations.csv")
    df_recommendations.to_csv(out, index=False)
    n_avec = df_recommendations[df_recommendations["code_marketing_enriched"].notna()]["Compte"].nunique()
    log.info(
        "%d lignes → %s (%d/%d exposants avec recommandations ; %d best sellers ; %d hors salon)",
        df_recommendations.shape[0],
        out,
        n_avec,
        df_exposants_cible["Compte"].nunique(),
        df_best_sellers.shape[0],
        df_hors_salon.shape[0],
    )
