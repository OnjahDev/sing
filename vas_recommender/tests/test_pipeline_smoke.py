"""Smoke / régression du pipeline sur des fixtures interim synthétiques.

Ne touche PAS au datalake : on écrit nous-mêmes les CSV ``interim`` (comme le ferait
``extract``), puis on exécute ``recommendation`` et ``priorisation`` et on vérifie le
schéma des sorties + leur non-vacuité.

La parité *exacte* avec ``datascience/`` se vérifie séparément, en rejouant les deux
implémentations sur les mêmes interim réels et en diffant les CSV (cf. plan).

Exécutable via ``pytest`` ou directement : ``python tests/test_pipeline_smoke.py``.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from vas_recommender.config import build_config
from vas_recommender.priorisation import run_priorisation
from vas_recommender.recommendation import run_recommendation

SESSION = "SILMO PARIS 2026"


def _write_fixtures(interim: Path) -> None:
    interim.mkdir(parents=True, exist_ok=True)

    # ventes_interim : sessions passées (ratio + best sellers). NaN = ligne non-VAS.
    pd.DataFrame(
        [
            ("SILMO PARIS 2024", "A", "BUS01", 1000, 2),
            ("SILMO PARIS 2024", "A", None, 5000, 1),
            ("SILMO PARIS 2024", "A", "BCDIG01", 300, 1),
            ("SILMO PARIS 2024", "B", "VIS01", 800, 1),
            ("SILMO PARIS 2024", "B", None, 4000, 1),
            ("SILMO PARIS 2023", "A", "EXP01", 600, 1),
            ("SILMO PARIS 2023", "B", "BUS01", 500, 1),
        ],
        columns=["SESSION", "Compte", "code_marketing_enriched", "CA commandé HT", "Quantité commandée"],
    ).to_csv(interim / "ventes_interim.csv", index=False)

    pd.DataFrame(
        [
            ("BUS01", "Business", "Sub B", "Business item", "PBUS01", "Business article", 100),
            ("VIS01", "Visibilité", "Sub V", "Visi item", "PVIS01", "Visi article", 200),
            ("EXP01", "Expérience", "Sub E", "Exp item", "PEXP01", "Exp article", 300),
            ("BCDIG01", "Visibilité", "Catalogue digital", "Catalogue digital", "PBCDIG01", "Cat. digital", 50),
        ],
        columns=[
            "code_marketing", "sous_famille", "sous_sous_famille",
            "article_nom_kli", "produit_code_kli", "article_nom", "tarif_base_produit",
        ],
    ).to_csv(interim / "catalogue_vas_26.csv", index=False)

    pd.DataFrame(
        [
            ("A", 6000, 200, 30, 20, 5000, 100, 2024),
            ("B", 4000, 0, 18, 18, 4000, 0, 2024),
            # Compte "C" : pas encore de commande ni de CA/surface demandé (colonnes
            # ca_demandee/surface_demandee absentes de cette fixture — valide le filet de
            # sécurité côté priorisation.py), mais un historique VAS d'une édition
            # précédente → potentiel_vas doit rester > 0 grâce au repli historique seul
            # (ratio de surface neutre, pas de plafond à 0).
            ("C", 0, 0, 0, 10, 2000, 300, 2024),
        ],
        columns=[
            "Compte", "ca_hors_vas", "ca_vas", "surface_stand_nu", "surface_stand_nu_prec",
            "ca_hors_vas_prec", "ca_vas_prec", "annee_participation_prec",
        ],
    ).to_csv(interim / "exposants_cible.csv", index=False)

    pd.DataFrame(
        [
            ("A", "SILMO PARIS 2024", "BUS01", 2),
            ("A", "SILMO PARIS 2023", "EXP01", 1),
            ("B", "SILMO PARIS 2024", "VIS01", 1),
        ],
        columns=["Compte", "SESSION", "code_marketing_enriched", "Quantité commandée"],
    ).to_csv(interim / "historiques_ventes_exposants_cible.csv", index=False)


def _run_smoke(base: Path) -> None:
    # Pas de work_dir explicite → raw/interim/processed directement sous base (data_dir).
    config = build_config(data_dir=str(base), session_cible=SESSION)
    config.ensure_dirs()
    _write_fixtures(config.interim_dir)
    config.input_dir.mkdir(parents=True, exist_ok=True)
    config.code_marketing_labels_file.write_text(
        "code_marketing,label,label_from\nBCDIG01,Catalogue digital – Mise en avant X,BCDIG01\n",
        encoding="utf-8",
    )

    run_recommendation(config)
    run_priorisation(config)

    reco = pd.read_csv(config.processed_path("recommendations.csv"))
    assert len(reco) > 0
    for col in ["Compte", "Logique", "achat_26", "score", "produit_code_kli", "sous_famille", "vas_hors_salon"]:
        assert col in reco.columns, f"colonne reco manquante : {col}"
    assert set(reco["Logique"].unique()) <= {"achat_historique", "top_best_seller", "hors_salon"}
    # Card name (#47): nomenclature label, else the code marketing — never a format name.
    expected_names = {
        "BCDIG01": "Catalogue digital – Mise en avant X",
        "BUS01": "BUS01",
        "VIS01": "VIS01",
        "EXP01": "EXP01",
    }
    named = reco.dropna(subset=["code_marketing_enriched"])
    assert len(named) > 0
    for code, name in zip(named["code_marketing_enriched"], named["nom_groupe"]):
        assert name == expected_names[code], f"{code} → {name}"

    prio = pd.read_csv(config.processed_path("priorisation.csv"))
    expected = [
        "Compte", "segment_vas", "ca_hors_vas", "ca_vas", "surface_stand_nu",
        "surface_stand_nu_prec", "ca_hors_vas_prec", "ca_vas_prec",
        "annee_participation_prec", "ca_demandee", "surface_demandee",
        "potentiel_vas", "increment_vas",
    ]
    assert list(prio.columns) == expected, f"colonnes prio : {list(prio.columns)}"
    assert set(prio["segment_vas"].unique()) <= {"acheteur_vas", "non_acheteur_vas"}
    assert (prio["potentiel_vas"] >= prio["ca_vas"]).all()

    # Compte "C" : aucune commande ni CA/surface demandé pour la session en cours, mais un
    # historique VAS d'une édition précédente → potentiel_vas doit rester > 0 (repli
    # historique seul, ratio de surface neutre faute d'info sur la surface actuelle).
    potentiel_c = prio.loc[prio["Compte"] == "C", "potentiel_vas"].iloc[0]
    assert potentiel_c > 0, "potentiel_vas du compte C devrait être > 0 grâce au repli historique"

    metrics = pd.read_csv(config.processed_path("priorisation_metrics.csv"))
    assert "total" in set(metrics["segment_vas"])
    for col in ["nb_comptes", "potentiel_vas_brut", "total_estimated_ca_vas"]:
        assert col in metrics.columns, f"colonne metrics manquante : {col}"
    # L'objectif de CA n'est plus émis par le moteur (source de vérité = back).
    assert "total_target_ca_vas" not in metrics.columns


def test_pipeline_smoke(tmp_path):
    _run_smoke(tmp_path)


if __name__ == "__main__":
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        _run_smoke(Path(tmp))
    print("✅ smoke pipeline OK")
