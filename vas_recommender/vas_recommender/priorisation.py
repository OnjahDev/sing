"""Port de ``datascience/src/modeling/priorisation.py``.

Construit le score de priorisation par compte (``potentiel_vas``, ``increment_vas``,
``segment_vas``) et les métriques portefeuille par segment. Logique reprise **verbatim** ;
chemins via :class:`~vas_recommender.config.Config`, session via ``config.session_cible``.
"""

from __future__ import annotations

import logging

import numpy as np
import pandas as pd

from .config import MEDIAN_HALF_LIFE, Config, history_exclude_regex, parse_session_year

log = logging.getLogger(__name__)

PROBA_ACHETEUR_VAS = 0.65
PROBA_NON_ACHETEUR_VAS = 0.10
CAP_HISTORIQUE = 0.20
# NB : l'objectif de CA par session n'est pas défini ici. Il est porté par le back
# (``SessionCommercialObjective.revenueTargetHt``, éditable au front, défaut 250 000 €)
# qui est la source de vérité ; le moteur n'a pas à le dupliquer.


def _weighted_median(values: np.ndarray, weights: np.ndarray) -> float:
    """Médiane pondérée : plus petite valeur dont le poids cumulé atteint la moitié du
    poids total (moyenne des deux valeurs si la coupure tombe pile sur une frontière).

    Se réduit à la médiane classique quand tous les poids sont égaux. Ignore les NaN
    et les poids <= 0. Retourne ``nan`` si aucune observation valide."""
    values = np.asarray(values, dtype=float)
    weights = np.asarray(weights, dtype=float)
    mask = ~np.isnan(values) & ~np.isnan(weights) & (weights > 0)
    values, weights = values[mask], weights[mask]
    if values.size == 0:
        return float("nan")
    order = np.argsort(values, kind="mergesort")
    values, weights = values[order], weights[order]
    cum = np.cumsum(weights)
    half = weights.sum() / 2.0
    idx = int(np.searchsorted(cum, half, side="left"))
    if idx + 1 < values.size and cum[idx] == half:
        return float((values[idx] + values[idx + 1]) / 2.0)
    return float(values[min(idx, values.size - 1)])


def _with_fallback(reel: pd.Series, repli: pd.Series | float) -> pd.Series:
    """Repli sur ``repli`` (CA/surface *demandés*, opportunité Salesforce) quand ``reel``
    (commande déjà enregistrée pour la session en cours) est nul ou absent."""
    return reel.where(reel.fillna(0) > 0, repli)


def _composantes_potentiel_vas(
    df_score: pd.DataFrame, mediane_ratio_vas: float
) -> tuple[pd.Series, pd.Series, pd.Series]:
    """Les 3 composantes du potentiel VAS (médiane, historique ajusté, actuel).

    ``ca_hors_vas``/``surface_stand_nu`` (commande déjà enregistrée pour la session en
    cours) sont complétés par ``ca_demandee``/``surface_demandee`` (CA/surface de stand
    demandés côté opportunité Salesforce) quand aucune commande n'existe encore, pour que
    les comptes pas encore inscrits gardent un potentiel estimable plutôt qu'un score nul.
    Si même ce repli est inconnu, la composante historique n'est pas plafonnée à 0 (cela
    écraserait un signal d'historique connu) ; si seule la surface de l'année en cours est
    inconnue (réelle et demandée) mais qu'un historique de surface existe, on suppose un
    ratio neutre de 1 plutôt que d'exclure la composante.
    """
    ca_hors_vas_effectif = _with_fallback(df_score["ca_hors_vas"], df_score.get("ca_demandee", np.nan))
    surface_stand_nu_effectif = _with_fallback(
        df_score["surface_stand_nu"], df_score.get("surface_demandee", np.nan)
    )
    surface_stand_nu_prec = df_score["surface_stand_nu_prec"].replace(0, float("nan"))

    surface_ratio = (surface_stand_nu_effectif / surface_stand_nu_prec).clip(lower=1, upper=10)
    surface_inconnue_avec_historique = (
        surface_stand_nu_effectif.isna() & surface_stand_nu_prec.notna()
    )
    surface_ratio = surface_ratio.where(~surface_inconnue_avec_historique, 1.0)

    composante_mediane = ca_hors_vas_effectif * mediane_ratio_vas
    cap_historique = (ca_hors_vas_effectif * CAP_HISTORIQUE).replace(0, float("nan"))
    composante_historique = (df_score["ca_vas_prec"] * surface_ratio).clip(upper=cap_historique)
    composante_actuelle = df_score["ca_vas"]  # jamais de repli : pas de "VAS demandé" côté SF

    return composante_mediane, composante_historique, composante_actuelle


def run_priorisation(config: Config) -> None:
    config.ensure_dirs()
    session_cible = config.session_cible

    df_score = pd.read_csv(config.interim_path("exposants_cible.csv"))
    df_ventes = pd.read_csv(config.interim_path("ventes_interim.csv"))

    # Médiane historique du ratio CA VAS / CA hors VAS (éditions hors session en cours
    # et hors éditions sœurs exclues, uniquement les (Compte × Session) avec achat VAS
    # et CA hors VAS > 0).
    exclude_regex = history_exclude_regex(config)
    not_edition_soeur = (
        ~df_ventes["SESSION"].str.contains(exclude_regex, case=False, na=False)
        if exclude_regex
        else pd.Series(True, index=df_ventes.index)
    )
    df_hist = df_ventes[
        (df_ventes["SESSION"] != session_cible) & not_edition_soeur
    ].copy()
    df_hist["_ca_hors_vas"] = df_hist["CA commandé HT"].where(
        df_hist["code_marketing_enriched"].isna(), 0
    )
    df_hist["_ca_vas"] = df_hist["CA commandé HT"].where(
        df_hist["code_marketing_enriched"].notna(), 0
    )
    ratios = (
        df_hist.groupby(["Compte", "SESSION"])
        .agg(ca_hors_vas_h=("_ca_hors_vas", "sum"), ca_vas_h=("_ca_vas", "sum"))
        .reset_index()
    )
    ratios = ratios[(ratios["ca_vas_h"] > 0) & (ratios["ca_hors_vas_h"] > 0)]
    ratios["ratio_vas"] = ratios["ca_vas_h"] / ratios["ca_hors_vas_h"]

    # Médiane pondérée par récence : une édition récente pèse davantage qu'une ancienne
    # (poids = exp(-ln(2)/MEDIAN_HALF_LIFE * (année cible - année édition))). Le poids ne
    # dépend que de l'édition, pas de l'exposant. Demi-vie dédiée (cf. config) : on vise
    # le régime récent sans se réduire à la dernière édition.
    annee_edition = ratios["SESSION"].map(parse_session_year).astype(float)
    decay = np.log(2) / MEDIAN_HALF_LIFE
    poids_recence = np.exp(-decay * (config.session_year - annee_edition))
    mediane_ratio_vas = _weighted_median(
        ratios["ratio_vas"].to_numpy(), poids_recence.to_numpy()
    )
    log.info(
        "Médiane (pondérée récence) ratio CA VAS / CA hors VAS : %.4f (%d couples Compte×édition)",
        mediane_ratio_vas,
        len(ratios),
    )

    # Potentiel VAS estimé = max(médiane, historique ajusté plafonné, actuel)
    composante_mediane, composante_historique, composante_actuelle = _composantes_potentiel_vas(
        df_score, mediane_ratio_vas
    )

    df_score["potentiel_vas"] = pd.concat(
        [composante_mediane, composante_historique, composante_actuelle], axis=1
    ).max(axis=1)

    df_score["increment_vas"] = df_score["potentiel_vas"] - df_score["ca_vas"]

    # Segmentation VAS
    non_acheteur = (df_score["ca_vas_prec"].fillna(0) == 0) & (df_score["ca_vas"] == 0)
    df_score["segment_vas"] = non_acheteur.map(
        {True: "non_acheteur_vas", False: "acheteur_vas"}
    )

    df_score = df_score.sort_values("potentiel_vas", ascending=False).reset_index(drop=True)

    for col in ("ca_demandee", "surface_demandee"):
        if col not in df_score.columns:
            df_score[col] = pd.NA

    cols_out = [
        "Compte",
        "segment_vas",
        "ca_hors_vas",
        "ca_vas",
        "surface_stand_nu",
        "surface_stand_nu_prec",
        "ca_hors_vas_prec",
        "ca_vas_prec",
        "annee_participation_prec",
        "ca_demandee",
        "surface_demandee",
        "potentiel_vas",
        "increment_vas",
    ]
    out_prio = config.processed_path("priorisation.csv")
    df_score[cols_out].to_csv(out_prio, index=False)

    # Métriques portefeuille avec proba par segment
    proba = df_score["segment_vas"].map(
        {"non_acheteur_vas": PROBA_NON_ACHETEUR_VAS, "acheteur_vas": PROBA_ACHETEUR_VAS}
    )
    df_score["total_estimated_ca_vas"] = df_score["potentiel_vas"] * proba
    metrics = (
        df_score.groupby("segment_vas")
        .agg(
            nb_comptes=("Compte", "count"),
            potentiel_vas_brut=("potentiel_vas", "sum"),
            total_estimated_ca_vas=("total_estimated_ca_vas", "sum"),
        )
        .reset_index()
    )
    metrics.loc["total"] = metrics.sum(numeric_only=True)
    metrics.loc["total", "segment_vas"] = "total"
    out_metrics = config.processed_path("priorisation_metrics.csv")
    metrics.to_csv(out_metrics, index=False)

    log.info("%d comptes → %s", len(df_score), out_prio)
    log.info("Métriques portefeuille → %s", out_metrics)
