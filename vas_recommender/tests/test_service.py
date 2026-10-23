"""Tests de la couche service (jobs + API) sans datalake.

On remplace ``run_pipeline`` par un stub qui écrit deux CSV factices et émet de la
progression, pour valider la file/worker, la persistance du statut et les endpoints.
Exécutable via ``pytest`` ou directement : ``python tests/test_service.py``.
"""

from __future__ import annotations

import time
from pathlib import Path

import pandas as pd

import vas_recommender.jobs as jobs_mod
from vas_recommender.config import build_config
from vas_recommender.jobs import DONE, JobManager


def _stub_pipeline(cfg, steps=None, on_progress=None) -> None:
    cfg.ensure_dirs()
    if on_progress:
        on_progress("extract", 10, "extract")
        on_progress("priorisation", 85, "prio")
        on_progress("done", 100, "ok")
    pd.DataFrame({"Compte": ["A"], "score": [1.0]}).to_csv(
        cfg.processed_path("recommendations.csv"), index=False
    )
    pd.DataFrame({"Compte": ["A"], "segment_vas": ["acheteur_vas"]}).to_csv(
        cfg.processed_path("priorisation.csv"), index=False
    )


def _wait(mgr: JobManager, job_id: str, timeout: float = 10.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        job = mgr.get(job_id)
        if job and job.status in (DONE, "ERROR"):
            return job
        time.sleep(0.05)
    raise TimeoutError(f"job {job_id} non terminé en {timeout}s")


def _manager(tmp: Path) -> JobManager:
    cfg = build_config(data_dir=str(tmp))
    return JobManager(cfg, tmp / "jobs.json")


def test_job_runs_to_done(tmp_path, monkeypatch):
    monkeypatch.setattr(jobs_mod, "run_pipeline", _stub_pipeline)
    mgr = _manager(tmp_path)
    job = mgr.submit(ref="test")
    done = _wait(mgr, job.id)
    assert done.status == DONE
    assert done.percent == 100
    assert Path(done.recommendations_path).exists()
    assert Path(done.priorisation_path).exists()
    # statut persisté
    assert (tmp_path / "jobs.json").exists()


def test_worker_survives_unwritable_state_and_runs_next_job(tmp_path, monkeypatch):
    """Disque plein : le job en erreur ne doit pas bloquer la file (incident 19-oct)."""

    def failing_pipeline(cfg, steps=None, on_progress=None) -> None:
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(jobs_mod, "run_pipeline", failing_pipeline)
    mgr = _manager(tmp_path)

    def failing_save() -> None:
        raise OSError(28, "No space left on device")

    monkeypatch.setattr(mgr, "_save", failing_save)
    first = mgr.submit(ref="first")
    failed = _wait(mgr, first.id)
    assert failed.status == "ERROR"
    assert "No space left" in failed.error

    # Le disque est libéré : le job suivant de la file doit tourner normalement.
    monkeypatch.undo()
    monkeypatch.setattr(jobs_mod, "run_pipeline", _stub_pipeline)
    second = mgr.submit(ref="second")
    assert _wait(mgr, second.id).status == DONE


def test_worker_survives_unexpected_error(tmp_path, monkeypatch):
    monkeypatch.setattr(jobs_mod, "run_pipeline", _stub_pipeline)
    mgr = _manager(tmp_path)
    original_process = mgr._process
    calls = {"n": 0}

    def flaky_process(job) -> None:
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("boom")
        original_process(job)

    monkeypatch.setattr(mgr, "_process", flaky_process)
    first = mgr.submit(ref="first")
    failed = _wait(mgr, first.id)
    assert failed.status == "ERROR"
    second = mgr.submit(ref="second")
    assert _wait(mgr, second.id).status == DONE


def test_api_health_and_submit(tmp_path, monkeypatch):
    monkeypatch.setattr(jobs_mod, "run_pipeline", _stub_pipeline)
    from fastapi.testclient import TestClient

    from vas_recommender.api import create_app

    mgr = _manager(tmp_path)
    client = TestClient(create_app(manager=mgr))
    assert client.get("/health").json()["status"] == "ok"
    resp = client.post("/jobs", json={"ref": "via-api"})
    job_id = resp.json()["id"]
    done = _wait(mgr, job_id)
    assert done.status == DONE
    assert client.get(f"/jobs/{job_id}").json()["status"] == "DONE"
    assert client.get("/jobs/inconnu").status_code == 404


if __name__ == "__main__":
    import tempfile

    jobs_mod.run_pipeline = _stub_pipeline
    with tempfile.TemporaryDirectory() as tmp:
        mgr = _manager(Path(tmp))
        job = mgr.submit(ref="cli")
        done = _wait(mgr, job.id)
        assert done.status == DONE, done
        print("✅ service jobs OK :", done.status, done.percent, done.recommendations_path)
