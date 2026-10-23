"""Tests de la médiane pondérée par récence (priorisation)."""

from __future__ import annotations

import numpy as np

from vas_recommender.priorisation import _weighted_median


def test_equal_weights_matches_plain_median() -> None:
    vals = [1.0, 2.0, 3.0, 4.0]
    w = [1.0, 1.0, 1.0, 1.0]
    assert _weighted_median(np.array(vals), np.array(w)) == np.median(vals)


def test_odd_count_equal_weights() -> None:
    vals = [1.0, 5.0, 9.0]
    assert _weighted_median(np.array(vals), np.ones(3)) == 5.0


def test_recency_weight_shifts_toward_heavier_values() -> None:
    # Deux éditions : ancienne ratio bas (poids faible), récente ratio haut (poids fort).
    vals = np.array([0.10, 0.50])
    poids_recents = np.array([0.1, 1.0])  # la valeur 0.50 domine
    assert _weighted_median(vals, poids_recents) == 0.50
    poids_anciens = np.array([1.0, 0.1])  # la valeur 0.10 domine
    assert _weighted_median(vals, poids_anciens) == 0.10


def test_ignores_nan_and_nonpositive_weights() -> None:
    vals = np.array([1.0, np.nan, 3.0, 7.0])
    w = np.array([1.0, 5.0, 0.0, 1.0])  # nan + poids 0 ignorés → reste {1.0, 7.0}
    assert _weighted_median(vals, w) == np.median([1.0, 7.0])


def test_empty_returns_nan() -> None:
    assert np.isnan(_weighted_median(np.array([]), np.array([])))
    assert np.isnan(_weighted_median(np.array([1.0, 2.0]), np.array([0.0, 0.0])))
