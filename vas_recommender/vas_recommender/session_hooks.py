"""Hooks appelés par le back sur les événements de cycle de vie d'une session."""

from __future__ import annotations

import logging
from typing import Optional

from .session_provision import provision_session_inputs

log = logging.getLogger(__name__)


def on_session_created(
    session: Optional[str] = None,
    session_code_analytique: Optional[str] = None,
    session_slug: Optional[str] = None,
    salon_name: Optional[str] = None,
    force: bool = False,
) -> dict:
    """Provisionne les entrées recommender de la session.

    Par défaut, ne génère que les CSV manquants sous
    ``data/input/sessions/<slug>/recommender/`` : un fichier déjà présent (y compris
    déposé manuellement) est conservé. Passer ``force=True`` pour régénérer depuis
    le datalake.
    """
    result = provision_session_inputs(
        session=session,
        session_code_analytique=session_code_analytique,
        session_slug=session_slug,
        salon_name=salon_name,
        force=force,
    )
    log.info(
        "Hook session : provision terminée session=%s slug=%s (force=%s)",
        session,
        result.get("session_slug"),
        force,
    )
    return result
