"""Tests du repli CA/surface demandés dans le calcul de potentiel_vas (priorisation)."""

from __future__ import annotations

import numpy as np
import pandas as pd

from vas_recommender.priorisation import CAP_HISTORIQUE, _composantes_potentiel_vas, _with_fallback


def test_with_fallback_keeps_positive_reel() -> None:
    reel = pd.Series([100.0])
    repli = pd.Series([9999.0])
    assert _with_fallback(reel, repli).tolist() == [100.0]


def test_with_fallback_uses_repli_when_reel_is_zero() -> None:
    reel = pd.Series([0.0])
    repli = pd.Series([500.0])
    assert _with_fallback(reel, repli).tolist() == [500.0]


def test_with_fallback_nan_repli_stays_nan_no_crash() -> None:
    reel = pd.Series([0.0])
    repli = pd.Series([np.nan])
    result = _with_fallback(reel, repli)
    assert result.isna().all()


def _row(**kwargs: float | None) -> pd.DataFrame:
    base = {
        "ca_hors_vas": 0.0,
        "ca_vas": 0.0,
        "surface_stand_nu": 0.0,
        "surface_stand_nu_prec": np.nan,
        "ca_vas_prec": 0.0,
        "ca_demandee": np.nan,
        "surface_demandee": np.nan,
    }
    base.update(kwargs)
    return pd.DataFrame([base])


def test_potentiel_vas_unchanged_when_reel_connu() -> None:
    # Compte "Inscrit enregistré" standard : aucun correctif ne doit s'activer.
    df = _row(ca_hors_vas=6000.0, ca_vas=200.0, surface_stand_nu=30.0, surface_stand_nu_prec=20.0, ca_vas_prec=100.0)
    mediane, historique, actuelle = _composantes_potentiel_vas(df, mediane_ratio_vas=0.10)
    assert mediane.iloc[0] == 6000.0 * 0.10
    surface_ratio = min(max(30.0 / 20.0, 1), 10)
    assert historique.iloc[0] == min(100.0 * surface_ratio, 6000.0 * CAP_HISTORIQUE)
    assert actuelle.iloc[0] == 200.0


def test_ca_inconnu_mais_surface_demandee_et_historique_connus() -> None:
    df = _row(surface_demandee=15.0, surface_stand_nu_prec=18.0, ca_vas_prec=800.0)
    mediane, historique, actuelle = _composantes_potentiel_vas(df, mediane_ratio_vas=0.15)
    assert mediane.isna().iloc[0]
    # Pas de plafond (CA effectif inconnu) : surface_ratio = clip(15/18, 1, 10) = 1.0
    assert historique.iloc[0] == 800.0
    potentiel = pd.concat([mediane, historique, actuelle], axis=1).max(axis=1).iloc[0]
    assert potentiel == 800.0


def test_ca_et_surface_totalement_inconnus_mais_historique_vas_connu() -> None:
    df = _row(surface_stand_nu_prec=18.0, ca_vas_prec=800.0)
    mediane, historique, actuelle = _composantes_potentiel_vas(df, mediane_ratio_vas=0.15)
    assert mediane.isna().iloc[0]
    # Surface totalement inconnue + historique connu → ratio neutre = 1.0, pas de plafond.
    assert historique.iloc[0] == 800.0
    potentiel = pd.concat([mediane, historique, actuelle], axis=1).max(axis=1).iloc[0]
    assert potentiel == 800.0


def test_aucune_info_nulle_part_potentiel_reste_zero() -> None:
    df = _row()  # ni réel, ni demandé, ni historique
    mediane, historique, actuelle = _composantes_potentiel_vas(df, mediane_ratio_vas=0.15)
    potentiel = pd.concat([mediane, historique, actuelle], axis=1).max(axis=1).iloc[0]
    assert potentiel == 0.0
