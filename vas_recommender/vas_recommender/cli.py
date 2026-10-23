"""Interface en ligne de commande de ``vas_recommender``.

Sous-commande ``run`` : exécute le pipeline (one-shot). La sous-commande ``serve``
(service API) sera ajoutée en Phase 2. Sans sous-commande, ``run`` est exécuté avec
les valeurs par défaut (env vars / défauts de :func:`~vas_recommender.config.build_config`).
"""

from __future__ import annotations

import argparse
import dataclasses
import logging
import shutil
import sys
from collections.abc import Sequence

from .config import ConfigError, build_config
from .generations import generation_dir, new_generation_id, prune_generations
from .pipeline import run_pipeline


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="vas_recommender",
        description="Moteur de recommandation Comexposium VAS",
    )
    sub = parser.add_subparsers(dest="command")

    run_p = sub.add_parser("run", help="Exécute le pipeline (extract → recommendation → priorisation)")
    run_p.add_argument("--data-dir", help="Racine data/ (env VAS_RECOMMENDER_DATA_DIR) ; les générations vont sous <data-dir>/generated/")
    run_p.add_argument("--input-dir", help="Racine input (env VAS_RECOMMENDER_INPUT_DIR ; défaut <data-dir>/input ; fichiers sous sessions/<slug>/recommender/)")
    run_p.add_argument("--codemarketing-csv", help="Mapping nom_produit→code_marketing (env VAS_RECOMMENDER_CODEMARKETING_CSV)")
    run_p.add_argument("--session", help="Session cible (env VAS_RECOMMENDER_SESSION ; ex. « SILMO PARIS 2026 »)")
    run_p.add_argument("--session-code-analytique", help="Code analytique de la session (env VAS_RECOMMENDER_SESSION_CODE_ANALYTIQUE ; ex. ASILMO26)")
    run_p.add_argument("--salon-name", help="Marque du salon pour le filtre datalake — seul le 1er mot est utilisé (env VAS_RECOMMENDER_SALON_NAME ; ex. SILMO ; défaut = 1er mot de --session)")
    run_p.add_argument(
        "--steps",
        help="Sous-ensemble d'étapes séparées par des virgules (défaut : extract,recommendation,priorisation)",
    )
    run_p.add_argument(
        "--from",
        dest="from_id",
        metavar="GENERATION_ID",
        help="Rejoue sur l'interim d'une génération existante (copié dans une nouvelle génération) ; implique --steps recommendation,priorisation et interdit l'étape extract.",
    )
    run_p.add_argument("-v", "--verbose", action="store_true", help="Logs DEBUG")

    serve_p = sub.add_parser("serve", help="Démarre le service HTTP (FastAPI/uvicorn)")
    serve_p.add_argument("--host", default="127.0.0.1", help="Hôte d'écoute (défaut 127.0.0.1)")
    serve_p.add_argument("--port", type=int, default=8000, help="Port d'écoute (défaut 8000)")
    serve_p.add_argument("--reload", action="store_true", help="Rechargement auto (dev)")
    return parser


def _run(args: argparse.Namespace) -> int:
    logging.basicConfig(
        level=logging.DEBUG if getattr(args, "verbose", False) else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    log = logging.getLogger("vas_recommender")
    base = build_config(
        data_dir=getattr(args, "data_dir", None),
        input_dir=getattr(args, "input_dir", None),
        codemarketing_csv=getattr(args, "codemarketing_csv", None),
        session_cible=getattr(args, "session", None),
        session_code_analytique=getattr(args, "session_code_analytique", None),
        salon_name=getattr(args, "salon_name", None),
    )

    steps_arg = getattr(args, "steps", None)
    steps = [s.strip() for s in steps_arg.split(",") if s.strip()] if steps_arg else None
    from_id = getattr(args, "from_id", None)

    # Chaque run écrit dans sa propre génération data/recommender/<slug>/generated/<id>.
    gen_id = new_generation_id()
    config = dataclasses.replace(
        base, work_dir=generation_dir(base.generated_dir, gen_id)
    )
    # Pas de ensure_dirs() ici : chaque étape du pipeline (et le copytree --from)
    # crée ses dossiers — on évite ainsi de laisser une génération vide si --from échoue.

    try:
        if from_id:
            # Rejeu : on repart de l'interim d'une génération existante (pas de datalake).
            if steps is None:
                steps = ["recommendation", "priorisation"]
            if "extract" in steps:
                raise ConfigError("--from est incompatible avec l'étape 'extract'.")
            src_interim = generation_dir(base.generated_dir, from_id) / "interim"
            if not src_interim.is_dir():
                raise ConfigError(
                    f"Génération source introuvable ou sans interim : {src_interim}"
                )
            shutil.copytree(src_interim, config.interim_dir, dirs_exist_ok=True)
            log.info("Rejeu depuis la génération %s (interim copié).", from_id)

        run_pipeline(config, steps)
    except ConfigError as exc:
        log.error("%s", exc)
        return 2

    prune_generations(base.generated_dir, base.keep_generations, protect=gen_id)
    log.info("Génération %s → %s", gen_id, config.work_dir)
    return 0


def _serve(args: argparse.Namespace) -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    import uvicorn

    uvicorn.run(
        "vas_recommender.api:app",
        host=args.host,
        port=args.port,
        reload=args.reload,
        log_level="info",
    )
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    parser = _build_parser()
    args = parser.parse_args(argv)
    if args.command == "serve":
        return _serve(args)
    if args.command in (None, "run"):
        return _run(args)
    parser.error(f"Commande inconnue : {args.command}")
    return 2  # inatteignable (parser.error exit), pour le typage
