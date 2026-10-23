"""Gestion des générations : un run = un dossier ``data/recommender/<slug>/generated/<id>`` autonome.

L'identifiant est **horodaté** (UTC) puis suffixé d'un court aléatoire :
``YYYYMMDDTHHMMSSZ-<6 hex>``. Le préfixe rend le **tri lexical == tri chronologique**,
de sorte que lister/élaguer les générations ne demande aucune lecture de métadonnées.

La rétention (``prune_generations``) ne conserve que les ``keep`` générations les plus
récentes ; la génération courante est toujours protégée.
"""

from __future__ import annotations

import logging
import re
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path

log = logging.getLogger(__name__)

#: ``20260529T143052Z-ab12cd`` — horodatage UTC compact + suffixe anti-collision.
_TIMESTAMP_FMT = "%Y%m%dT%H%M%SZ"
GENERATION_ID_RE = re.compile(r"^\d{8}T\d{6}Z-[0-9a-f]{6}$")


def new_generation_id() -> str:
    """Renvoie un id de génération horodaté UTC, triable lexicalement."""
    stamp = datetime.now(timezone.utc).strftime(_TIMESTAMP_FMT)
    return f"{stamp}-{uuid.uuid4().hex[:6]}"


def generation_dir(generated_root: Path, gen_id: str) -> Path:
    """Dossier d'une génération : ``<generated_root>/<gen_id>``."""
    return generated_root / gen_id


def list_generations(generated_root: Path) -> list[str]:
    """Ids de génération présents, triés du plus récent au plus ancien.

    Ignore les entrées dont le nom ne suit pas le format horodaté (dossiers
    étrangers, anciens uuid bruts) pour ne jamais les élaguer par erreur.
    """
    if not generated_root.is_dir():
        return []
    ids = [
        p.name
        for p in generated_root.iterdir()
        if p.is_dir() and GENERATION_ID_RE.match(p.name)
    ]
    return sorted(ids, reverse=True)


def prune_generations(
    generated_root: Path, keep: int, protect: str | None = None
) -> list[str]:
    """Supprime les générations au-delà des ``keep`` plus récentes.

    ``protect`` (typiquement la génération qui vient d'être produite) n'est jamais
    supprimée, même si elle dépasserait la fenêtre. Renvoie les ids supprimés.
    """
    if keep < 0:
        return []
    ids = list_generations(generated_root)
    survivors = set(ids[:keep])
    if protect is not None:
        survivors.add(protect)
    removed: list[str] = []
    for gen_id in ids:
        if gen_id in survivors:
            continue
        target = generation_dir(generated_root, gen_id)
        try:
            shutil.rmtree(target)
            removed.append(gen_id)
        except OSError as exc:  # noqa: PERF203 — best-effort, on log et on continue
            log.warning("Rétention : échec suppression %s (%s)", target, exc)
    if removed:
        log.info(
            "Rétention : %d génération(s) supprimée(s), %d conservée(s).",
            len(removed),
            len(ids) - len(removed),
        )
    return removed
