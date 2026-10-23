"""Provisionnement des entrées recommender per-session.

Génère les CSV manquants sous ``data/input/sessions/<slug>/recommender/`` à partir du
datalake. Appelé par ``POST /sessions`` (création ou réactivation de session). Par
défaut un fichier déjà présent (y compris déposé manuellement) est conservé ;
``force=True`` régénère inconditionnellement.
"""

from __future__ import annotations

import logging
from typing import Optional

import pandas as pd

from . import datalake
from .config import (
    CATALOGUE_ENRICHISSEMENT_FILENAME,
    build_config,
)

log = logging.getLogger(__name__)

CODEMARKETING_FILENAME = "prediction_codemarketing.csv"
CODEMARKETING_COLUMNS = ["nom_produit", "code_marketing", "methode", "vote"]
CATALOGUE_COLUMNS = [
    "produit_code_kli",
    "tarif",
    "marge",
    "stock",
    "commentaire_stock",
    "objectif_ventes",
    "vendu_a_date",
    "objectif_ca",
    "taux_effort_production",
]


def _find_column(df: pd.DataFrame, name: str) -> str | None:
    target = name.casefold()
    for col in df.columns:
        if str(col).casefold() == target:
            return col
    return None


# Valeurs « vides » une fois passées par astype(str) : la chaîne vide mais aussi les
# littéraux issus de None / NaN / NaT que pandas convertit en texte (« None », « nan »…).
_NULLISH_STRINGS = {"", "none", "nan", "nat", "null", "<na>"}


def _clean_str_series(series: pd.Series) -> pd.Series:
    """Normalise une série en texte, en mappant les valeurs vides/nullish vers pd.NA."""
    cleaned = series.astype(str).str.strip()
    return cleaned.mask(cleaned.str.casefold().isin(_NULLISH_STRINGS), pd.NA)


def _non_empty_series(df: pd.DataFrame, column: str) -> pd.Series:
    col = _find_column(df, column)
    if col is None:
        return pd.Series(dtype=object)
    return _clean_str_series(df[col])


def _build_codemarketing_df(
    df_ventes: pd.DataFrame,
    df_articles: pd.DataFrame,
    session_cible: str,
) -> pd.DataFrame:
    """Mapping nom produit → code marketing (ventes historiques + catalogue session)."""
    rows: list[dict[str, str]] = []
    seen: set[str] = set()

    def add_pair(nom: str, code: str, methode: str) -> None:
        nom = nom.strip()
        code = code.strip()
        if not nom or not code or code.casefold() in _NULLISH_STRINGS:
            return
        key = nom.casefold()
        if key in seen:
            return
        seen.add(key)
        rows.append(
            {
                "nom_produit": nom,
                "code_marketing": code,
                "methode": methode,
                "vote": "auto",
            }
        )

    if not df_ventes.empty:
        nom_col = _find_column(df_ventes, "Nom du produit")
        code_col = _find_column(df_ventes, "Code marketing")
        if nom_col and code_col:
            subset = df_ventes[[nom_col, code_col]].copy()
            subset[code_col] = _clean_str_series(subset[code_col])
            subset = subset.dropna(subset=[code_col])
            for _, row in subset.drop_duplicates(nom_col).iterrows():
                add_pair(str(row[nom_col]), str(row[code_col]), "datalake_ventes")

    if not df_articles.empty:
        session_col = _find_column(df_articles, "session_nom_gc")
        code_col = _find_column(df_articles, "code_marketing")
        name_col = _find_column(df_articles, "article_nom") or _find_column(
            df_articles, "article_nom_kli"
        )
        if session_col and code_col and name_col:
            # WORKAROUND(session_nom_gc-null): repli session_nom quand session_nom_gc vide
            # (ex. RETROMOBILE 2027). ROLLBACK : retirer le fillna(session_nom) ci-dessous.
            # Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
            session_key = _non_empty_series(df_articles, "session_nom_gc")
            if _find_column(df_articles, "session_nom"):
                session_key = session_key.fillna(
                    _non_empty_series(df_articles, "session_nom")
                )
            session_match = (
                (session_key == session_cible.strip()).fillna(False).astype(bool)
            )
            current = df_articles[session_match]
            codes = _non_empty_series(current, "code_marketing")
            current = current[codes.notna()]
            for _, row in current.drop_duplicates(name_col).iterrows():
                add_pair(str(row[name_col]), str(row[code_col]), "datalake_catalogue")

    return pd.DataFrame(rows, columns=CODEMARKETING_COLUMNS)


def _build_catalogue_enrichment_df(
    df_articles: pd.DataFrame,
    session_cible: str,
) -> pd.DataFrame:
    """CSV métier minimal : produits VAS de la session + stock datalake."""
    if df_articles.empty:
        return pd.DataFrame(columns=CATALOGUE_COLUMNS)

    session_col = _find_column(df_articles, "session_nom_gc")
    code_col = _find_column(df_articles, "code_marketing")
    produit_col = _find_column(df_articles, "produit_code_kli")
    if not session_col or not code_col or not produit_col:
        return pd.DataFrame(columns=CATALOGUE_COLUMNS)

    # WORKAROUND(session_nom_gc-null): repli session_nom quand session_nom_gc vide
    # (ex. RETROMOBILE 2027). ROLLBACK : retirer le fillna(session_nom) ci-dessous.
    # Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
    session_key = _non_empty_series(df_articles, "session_nom_gc")
    if _find_column(df_articles, "session_nom"):
        session_key = session_key.fillna(_non_empty_series(df_articles, "session_nom"))
    session_match = (session_key == session_cible.strip()).fillna(False).astype(bool)
    current = df_articles[
        session_match
        & _non_empty_series(df_articles, "code_marketing").notna()
        & _non_empty_series(df_articles, "produit_code_kli").notna()
    ].copy()
    if current.empty:
        return pd.DataFrame(columns=CATALOGUE_COLUMNS)

    produit_col_name = produit_col
    stock_col = _find_column(current, "stock")
    out = pd.DataFrame(
        {
            "produit_code_kli": _non_empty_series(current, produit_col_name),
            "stock": pd.to_numeric(current[stock_col], errors="coerce")
            if stock_col
            else pd.NA,
        }
    )
    for col in CATALOGUE_COLUMNS:
        if col not in out.columns:
            out[col] = pd.NA
    out = out.drop_duplicates("produit_code_kli")
    return out[CATALOGUE_COLUMNS]


def provision_session_inputs(
    session: Optional[str] = None,
    session_code_analytique: Optional[str] = None,
    session_slug: Optional[str] = None,
    salon_name: Optional[str] = None,
    force: bool = False,
) -> dict:
    """Crée le répertoire recommender et génère les CSV d'entrée manquants.

    Par défaut, un fichier déjà présent n'est PAS écrasé : on autorise ainsi des
    CSV déposés manuellement au bon endroit. Passer ``force=True`` pour régénérer
    inconditionnellement depuis le datalake. Le datalake n'est interrogé que si au
    moins un fichier doit être (re)généré.
    """
    if not session or not str(session).strip():
        raise ValueError("session (libellé datalake) requis pour le provisionnement.")

    cfg = build_config(
        session_cible=session.strip(),
        session_code_analytique=session_code_analytique,
        salon_name=salon_name,
    )
    recommender_dir = (
        cfg.input_dir / "sessions" / (session_slug or cfg.session_slug) / "recommender"
    )
    recommender_dir.mkdir(parents=True, exist_ok=True)

    codemarketing_path = recommender_dir / CODEMARKETING_FILENAME
    catalogue_path = recommender_dir / CATALOGUE_ENRICHISSEMENT_FILENAME

    need_codemarketing = force or not codemarketing_path.exists()
    need_catalogue = force or not catalogue_path.exists()

    codemarketing_rows: Optional[int] = None
    catalogue_rows: Optional[int] = None

    if need_codemarketing or need_catalogue:
        conn = datalake.connect(cfg)
        try:
            df_ventes = datalake.fetch_ventes(conn, cfg)
            df_articles = datalake.fetch_articles(conn, cfg)
        finally:
            conn.close()

        if need_codemarketing:
            df_codemarketing = _build_codemarketing_df(
                df_ventes, df_articles, cfg.session_cible
            )
            df_codemarketing.to_csv(codemarketing_path, index=False)
            codemarketing_rows = len(df_codemarketing)

        if need_catalogue:
            df_catalogue = _build_catalogue_enrichment_df(df_articles, cfg.session_cible)
            df_catalogue.to_csv(catalogue_path, index=False, encoding="utf-8-sig")
            catalogue_rows = len(df_catalogue)

    log.info(
        "Session provisionnée : slug=%s codemarketing=%s catalogue=%s (force=%s) → %s",
        session_slug or cfg.session_slug,
        f"{codemarketing_rows} ligne(s)" if need_codemarketing else "conservé",
        f"{catalogue_rows} produit(s)" if need_catalogue else "conservé",
        force,
        recommender_dir,
    )

    return {
        "session_slug": session_slug or cfg.session_slug,
        "recommender_dir": str(recommender_dir),
        "codemarketing_path": str(codemarketing_path),
        "catalogue_path": str(catalogue_path),
        "codemarketing_generated": need_codemarketing,
        "catalogue_generated": need_catalogue,
        "codemarketing_rows": codemarketing_rows,
        "catalogue_rows": catalogue_rows,
    }
