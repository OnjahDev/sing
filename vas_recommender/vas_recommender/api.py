"""API HTTP du moteur (FastAPI). Réseau interne uniquement — auth déférée (cf. plan).

Endpoints :
- ``POST /jobs``      enfile un calcul, renvoie le job (id + statut).
- ``GET  /jobs/{id}`` statut + progression d'un job.
- ``GET  /jobs``      liste des jobs.
- ``POST /sessions``  provisionne (ou reprovisionne) les entrées recommender per-session.
- ``GET  /health``    sonde de liveness.
"""

from __future__ import annotations

from typing import Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .config import build_config
from .jobs import JobManager
from .session_hooks import on_session_created


class JobRequest(BaseModel):
    callback_url: Optional[str] = None
    ref: Optional[str] = None
    session: Optional[str] = None
    session_code_analytique: Optional[str] = None
    session_slug: Optional[str] = None
    salon_name: Optional[str] = None


class SessionCreatedRequest(BaseModel):
    session: Optional[str] = None
    session_code_analytique: Optional[str] = None
    session_slug: Optional[str] = None
    salon_name: Optional[str] = None
    # Par défaut on ne régénère que les CSV absents (fichiers manuels conservés).
    force: bool = False


def create_app(manager: Optional[JobManager] = None) -> FastAPI:
    app = FastAPI(title="vas_recommender", version="0.1.0")
    if manager is None:
        config = build_config()
        manager = JobManager(config)
    app.state.manager = manager

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok"}

    @app.post("/jobs")
    def create_job(req: JobRequest) -> dict:
        job = app.state.manager.submit(
            ref=req.ref,
            callback_url=req.callback_url,
            session=req.session,
            session_code_analytique=req.session_code_analytique,
            session_slug=req.session_slug,
            salon_name=req.salon_name,
        )
        return job.to_dict()

    @app.get("/jobs/{job_id}")
    def get_job(job_id: str) -> dict:
        job = app.state.manager.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="job inconnu")
        return job.to_dict()

    @app.get("/jobs")
    def list_jobs() -> list[dict]:
        return [job.to_dict() for job in app.state.manager.list()]

    @app.post("/sessions")
    def session_created(req: SessionCreatedRequest) -> dict:
        try:
            result = on_session_created(
                session=req.session,
                session_code_analytique=req.session_code_analytique,
                session_slug=req.session_slug,
                salon_name=req.salon_name,
                force=req.force,
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=str(exc)) from exc
        return {"status": "ok", **result}

    return app


# Cible uvicorn : `uvicorn vas_recommender.api:app`
app = create_app()
