"""Tests des générations : format/tri des ids et rétention."""

from __future__ import annotations

from pathlib import Path

from vas_recommender.config import DEFAULT_KEEP_GENERATIONS
from vas_recommender.generations import (
    GENERATION_ID_RE,
    list_generations,
    new_generation_id,
    prune_generations,
)


def test_new_generation_id_format():
    gen_id = new_generation_id()
    assert GENERATION_ID_RE.match(gen_id), gen_id


def _make(generated: Path, names: list[str]) -> None:
    for name in names:
        (generated / name / "interim").mkdir(parents=True, exist_ok=True)


def test_list_generations_sorted_desc_and_filters_strangers(tmp_path):
    generated = tmp_path / "generated"
    _make(
        generated,
        [
            "20260101T000000Z-aaaaaa",
            "20260301T120000Z-cccccc",
            "20260201T090000Z-bbbbbb",
        ],
    )
    # Entrées étrangères (ancien uuid brut, dossier hors-format) : ignorées.
    (generated / "deadbeefdeadbeef").mkdir(parents=True, exist_ok=True)
    (generated / "scratch").mkdir(parents=True, exist_ok=True)

    ids = list_generations(generated)
    assert ids == [
        "20260301T120000Z-cccccc",
        "20260201T090000Z-bbbbbb",
        "20260101T000000Z-aaaaaa",
    ]


def test_prune_keeps_n_most_recent(tmp_path):
    generated = tmp_path / "generated"
    names = [f"202601{day:02d}T000000Z-{day:02d}{day:02d}{day:02d}" for day in range(1, 13)]
    _make(generated, names)

    removed = prune_generations(generated, keep=10)

    remaining = list_generations(generated)
    assert len(remaining) == 10
    assert len(removed) == 2
    # Les 2 supprimées sont les plus anciennes (jours 01 et 02).
    assert set(removed) == {names[0], names[1]}


def test_default_retention_keeps_three_generations(tmp_path):
    # Ticket #56 : 10 générations par salon saturaient le disque (16 Go pour SIAL).
    assert DEFAULT_KEEP_GENERATIONS == 3
    generated = tmp_path / "generated"
    names = [f"202601{day:02d}T000000Z-{day:02d}{day:02d}{day:02d}" for day in range(1, 6)]
    _make(generated, names)

    removed = prune_generations(generated, keep=DEFAULT_KEEP_GENERATIONS)

    assert list_generations(generated) == list(reversed(names[2:]))
    assert set(removed) == {names[0], names[1]}


def test_prune_protects_current_even_if_outside_window(tmp_path):
    generated = tmp_path / "generated"
    names = [f"202601{day:02d}T000000Z-{day:02d}{day:02d}{day:02d}" for day in range(1, 13)]
    _make(generated, names)

    # keep=1 mais on protège la plus ancienne : elle survit.
    oldest = names[0]
    removed = prune_generations(generated, keep=1, protect=oldest)

    remaining = set(list_generations(generated))
    assert oldest in remaining
    assert oldest not in removed
    # La plus récente (jour 12) survit aussi via la fenêtre keep=1.
    assert names[-1] in remaining


if __name__ == "__main__":
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        test_list_generations_sorted_desc_and_filters_strangers(Path(tmp) / "a")
    print("✅ generations OK")
