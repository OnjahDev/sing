"""Orchestration du pipeline : extract → recommendation → priorisation."""

from __future__ import annotations

import logging
from collections.abc import Callable, Iterable

from .config import Config
from .extract import run_extract
from .priorisation import run_priorisation
from .recommendation import run_recommendation

log = logging.getLogger(__name__)

STEPS: tuple[str, ...] = ("extract", "recommendation", "priorisation")


#: Signature du callback de progression : (phase, percent, message).
ProgressHook = Callable[[str, int, str], None]


def run_pipeline(
    config: Config,
    steps: Iterable[str] | None = None,
    on_progress: ProgressHook | None = None,
) -> None:
    selected = tuple(steps) if steps else STEPS
    unknown = [s for s in selected if s not in STEPS]
    if unknown:
        raise ValueError(f"Étapes inconnues : {unknown}. Valeurs valides : {list(STEPS)}.")

    def progress(phase: str, percent: int, message: str) -> None:
        if on_progress is not None:
            on_progress(phase, percent, message)

    if "extract" in selected:
        progress("extract", 10, "Extraction datalake")
        log.info("→ extract (datalake → interim)")
        run_extract(config)
    if "recommendation" in selected:
        progress("recommendation", 55, "Calcul des recommandations")
        log.info("→ recommendation (interim → recommendations.csv)")
        run_recommendation(config)
    if "priorisation" in selected:
        progress("priorisation", 85, "Priorisation des comptes")
        log.info("→ priorisation (interim → priorisation.csv)")
        run_priorisation(config)
    progress("done", 100, "Terminé")
    log.info("Pipeline terminé.")
