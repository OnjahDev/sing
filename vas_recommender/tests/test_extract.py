"""Tests unitaires extraction — exclusion des comptes/contacts SF « à supprimer »."""

from __future__ import annotations

import pandas as pd

from vas_recommender.extract import _not_marked_for_deletion, deleted_sf_account_ids


def test_not_marked_for_deletion_excludes_deleted_account():
    df = pd.DataFrame(
        {
            "Compte": ["A", "B"],
            "Compte a supprimer": [True, False],
            "Contact a supprimer": [False, False],
        }
    )
    assert list(_not_marked_for_deletion(df)) == [False, True]


def test_not_marked_for_deletion_excludes_deleted_contact():
    df = pd.DataFrame(
        {
            "Compte": ["ESSILOR", "ESSILOR"],
            "Compte a supprimer": [False, False],
            "Contact a supprimer": [True, False],
        }
    )
    assert list(_not_marked_for_deletion(df)) == [False, True]


def test_not_marked_for_deletion_treats_null_flag_as_not_deleted():
    df = pd.DataFrame(
        {
            "Compte a supprimer": [None],
            "Contact a supprimer": [None],
        }
    )
    assert list(_not_marked_for_deletion(df)) == [True]


def test_not_marked_for_deletion_degrades_gracefully_when_columns_absent():
    df = pd.DataFrame({"Compte": ["A", "B"]})
    assert list(_not_marked_for_deletion(df)) == [True, True]


def test_deleted_sf_account_ids_collects_flagged_accounts_for_session():
    df = pd.DataFrame(
        {
            "Session": ["SILMO PARIS 2026", "SILMO PARIS 2026", "SILMO PARIS 2026", "SILMO PARIS 2025"],
            "ID SF compte": ["001A", "001B", "001A", "001C"],
            "Compte a supprimer": [False, False, False, True],
            "Contact a supprimer": [True, False, True, False],
        }
    )
    assert deleted_sf_account_ids(df, "SILMO PARIS 2026") == ["001A"]


def test_deleted_sf_account_ids_empty_when_nothing_flagged():
    df = pd.DataFrame(
        {
            "Session": ["SILMO PARIS 2026"],
            "ID SF compte": ["001A"],
            "Compte a supprimer": [False],
            "Contact a supprimer": [False],
        }
    )
    assert deleted_sf_account_ids(df, "SILMO PARIS 2026") == []


def test_deleted_sf_account_ids_degrades_gracefully_when_columns_absent():
    assert deleted_sf_account_ids(pd.DataFrame({"Compte": ["A"]}), "SILMO PARIS 2026") == []
