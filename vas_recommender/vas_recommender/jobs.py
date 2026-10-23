"""File d'attente de jobs de calcul + worker unique + statut persisté.

Un seul worker (le pipeline est lourd : datalake + pandas) consomme une file FIFO ; le
statut de chaque job (états + progression par phases) est persisté en JSON pour survivre
à un redémarrage. À la fin d'un job, un **webhook** best-effort est posté vers le
``callback_url`` fourni (le back, qui importera alors les CSV).

Sorties **versionnées par run** : chaque job écrit dans ``data/recommender/<slug>/generated/<job_id>/``
(pipeline complet : ``raw/``, ``interim/``, ``processed/``). L'id de job est horodaté
(cf. :mod:`vas_recommender.generations`) et la rétention élague les plus anciennes.
"""

from __future__ import annotations

import dataclasses
import json
import logging
import queue
import threading
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from .config import Config, build_config
from .generations import generation_dir, new_generation_id, prune_generations
from .pipeline import run_pipeline

log = logging.getLogger(__name__)

PENDING = "PENDING"
RUNNING = "RUNNING"
DONE = "DONE"
ERROR = "ERROR"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@dataclass
class Job:
    id: str
    status: str = PENDING
    ref: Optional[str] = None
    callback_url: Optional[str] = None
    session: Optional[str] = None
    session_code_analytique: Optional[str] = None
    session_slug: Optional[str] = None
    salon_name: Optional[str] = None
    phase: Optional[str] = None
    percent: int = 0
    message: Optional[str] = None
    error: Optional[str] = None
    recommendations_path: Optional[str] = None
    priorisation_path: Optional[str] = None
    catalogue_path: Optional[str] = None
    created_at: str = field(default_factory=_now)
    started_at: Optional[str] = None
    finished_at: Optional[str] = None

    def to_dict(self) -> dict:
        return asdict(self)


class JobManager:
    """File FIFO + worker unique, statut persisté dans ``state_path`` (JSON)."""

    def __init__(self, base_config: Config, state_path: Optional[Path] = None) -> None:
        self.base_config = base_config
        self.state_path = state_path or (base_config.data_dir / "jobs.json")
        self._jobs: dict[str, Job] = {}
        self._order: list[str] = []
        self._lock = threading.Lock()
        self._queue: "queue.Queue[str]" = queue.Queue()
        self._load()
        self._worker = threading.Thread(target=self._run_worker, name="vasreco-worker", daemon=True)
        self._worker.start()

    # --- persistance ---
    def _load(self) -> None:
        if not self.state_path.exists():
            return
        try:
            raw = json.loads(self.state_path.read_text("utf-8"))
        except (json.JSONDecodeError, OSError) as exc:
            log.warning("Statut jobs illisible (%s) — on repart à vide.", exc)
            return
        for d in raw.get("jobs", []):
            job = Job(**{k: d.get(k) for k in (f.name for f in dataclasses.fields(Job))})
            # Un job interrompu (process tué en cours) ne peut pas reprendre proprement.
            if job.status == RUNNING:
                job.status = ERROR
                job.error = "Interrompu (redémarrage du service)"
                job.finished_at = _now()
            self._jobs[job.id] = job
            self._order.append(job.id)
            if job.status == PENDING:
                self._queue.put(job.id)

    def _persist(self) -> None:
        """Sauvegarde best-effort, à appeler sous ``self._lock``.

        Disque plein (19-oct) : un échec d'écriture du statut ne doit jamais faire
        tomber le worker ni refuser un job. Le statut reste à jour en mémoire
        (GET /jobs) et sera réécrit à la prochaine sauvegarde réussie."""
        try:
            self._save()
        except OSError as exc:
            log.warning("Statut jobs non persisté (%s) — conservé en mémoire.", exc)

    def _save(self) -> None:
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.state_path.with_suffix(".tmp")
        payload = {"jobs": [self._jobs[i].to_dict() for i in self._order]}
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), "utf-8")
        tmp.replace(self.state_path)

    # --- API publique ---
    def submit(
        self,
        ref: Optional[str] = None,
        callback_url: Optional[str] = None,
        session: Optional[str] = None,
        session_code_analytique: Optional[str] = None,
        session_slug: Optional[str] = None,
        salon_name: Optional[str] = None,
    ) -> Job:
        job = Job(
            id=new_generation_id(),
            ref=ref,
            callback_url=callback_url,
            session=session,
            session_code_analytique=session_code_analytique,
            session_slug=session_slug,
            salon_name=salon_name,
        )
        with self._lock:
            self._jobs[job.id] = job
            self._order.append(job.id)
            self._persist()
        self._queue.put(job.id)
        log.info("Job %s enfilé (ref=%s, session=%s)", job.id, ref, session)
        return job

    def get(self, job_id: str) -> Optional[Job]:
        with self._lock:
            return self._jobs.get(job_id)

    def list(self) -> list[Job]:
        with self._lock:
            return [self._jobs[i] for i in self._order]

    # --- worker ---
    def _update(self, job: Job, **changes) -> None:
        with self._lock:
            for k, v in changes.items():
                setattr(job, k, v)
            self._persist()

    def _run_worker(self) -> None:
        # Worker unique : une exception qui s'échappe d'un job le tuerait et bloquerait
        # tous les jobs suivants en PENDING (incident du 19-oct). On isole chaque job.
        while True:
            job_id = self._queue.get()
            try:
                job = self.get(job_id)
                if job is None or job.status != PENDING:
                    continue
                self._process(job)
            except Exception:  # noqa: BLE001 — le worker doit survivre à tout job
                log.exception("Job %s : erreur inattendue hors pipeline, file poursuivie", job_id)
                job = self.get(job_id)
                if job is not None and job.status in (PENDING, RUNNING):
                    self._update(job, status=ERROR, error="Erreur interne du worker",
                                 finished_at=_now())
            finally:
                self._queue.task_done()

    def _job_config(self, job: Job) -> Config:
        """Config par job, scopée sur la session du job.

        Les racines I/O (``data_dir`` / ``input_dir``) et la rétention sont héritées
        du ``base_config`` (réglages d'environnement, stables). En revanche les CSV
        d'entrée per-session (``catalogue_enrichissement_csv``) et le mapping
        codemarketing global (``codemarketing_csv`` sous ``input_dir/``) sont
        re-dérivés par ``build_config`` à partir de la session du job."""
        return build_config(
            data_dir=str(self.base_config.data_dir),
            input_dir=str(self.base_config.input_dir),
            keep_generations=self.base_config.keep_generations,
            session_cible=job.session,
            session_code_analytique=job.session_code_analytique,
            salon_name=job.salon_name,
        )

    def _process(self, job: Job) -> None:
        self._update(job, status=RUNNING, started_at=_now(), phase="queued", percent=0,
                     message="Démarrage")
        # Pipeline complet isolé dans data/recommender/<slug>/generated/<job.id> (raw/interim/processed).
        job_cfg = self._job_config(job)
        out_dir = generation_dir(job_cfg.generated_dir, job.id)
        cfg = dataclasses.replace(job_cfg, work_dir=out_dir)

        def on_progress(phase: str, percent: int, message: str) -> None:
            self._update(job, phase=phase, percent=percent, message=message)

        try:
            run_pipeline(cfg, on_progress=on_progress)
            self._update(
                job,
                status=DONE,
                phase="done",
                percent=100,
                message="Terminé",
                recommendations_path=str(cfg.processed_path("recommendations.csv")),
                priorisation_path=str(cfg.processed_path("priorisation.csv")),
                catalogue_path=str(cfg.interim_path("catalogue_vas_26.csv")),
                finished_at=_now(),
            )
            log.info("Job %s terminé (DONE) → %s", job.id, out_dir)
        except Exception as exc:  # noqa: BLE001 — on remonte toute erreur dans le statut
            self._update(job, status=ERROR, error=str(exc), finished_at=_now())
            log.exception("Job %s en erreur", job.id)
        # Rétention : ne garder que les N dernières générations (protège la courante).
        # Best-effort : un échec ici ne doit pas empêcher de prévenir le back.
        try:
            prune_generations(
                job_cfg.generated_dir,
                job_cfg.keep_generations,
                protect=job.id,
            )
        except OSError as exc:
            log.warning("Job %s : rétention des générations ignorée (%s)", job.id, exc)
        self._notify(job, cfg)

    def _notify(self, job: Job, cfg: Config) -> None:
        if not job.callback_url:
            return
        try:
            import httpx

            payload = {
                "job_id": job.id,
                "ref": job.ref,
                "status": job.status,
                "session": cfg.session_cible,
                "session_slug": job.session_slug or cfg.session_slug,
                "output": {
                    "recommendations": job.recommendations_path,
                    "priorisation": job.priorisation_path,
                    "catalogue": job.catalogue_path,
                },
                "error": job.error,
            }
            resp = httpx.post(job.callback_url, json=payload, timeout=15.0)
            log.info("Webhook %s → %s (HTTP %s)", job.id, job.callback_url, resp.status_code)
        except Exception as exc:  # noqa: BLE001 — best-effort ; le back a un filet (reconcile poll)
            log.warning("Webhook %s échoué (%s) — le back rattrapera par polling.", job.id, exc)
