"""Accès en lecture seule au datalake Azure (ODBC).

Isole la connexion + les extractions utilisées par ``extract`` : ventes,
prospection Salesforce, référentiel produits VAS (``dwh.mvp_ai_vas_produit``)
et dossiers Calypso (``dwh.fact_ca_commande_kli``).
Les requêtes ventes/prospection reprennent ``datascience/src/dataset.py`` ;
le mot de passe en dur de l'original est remplacé par les credentials de
l'environnement (voir ``config``).
"""

from __future__ import annotations

import json
import logging

import pandas as pd

from .config import Config

log = logging.getLogger(__name__)

# Requêtes paramétrées : le filtre de session (salon) n'est plus en dur mais lié à
# l'exécution (cf. Config). Ventes/prospection/articles filtrent sur les libellés de
# session du salon (référentiel ``dwh.dim_salon_v2``, cf. « Salon scope » plus bas)
# pour ramener toutes les éditions du salon et seulement elles ; le catalogue interim est ensuite restreint à
# ``session_cible`` dans ``extract``. Calypso reste sur le préfixe analytique
# (``ASILMO%`` → ``config.session_analytique_prefix``). Le placeholder ``?`` évite
# toute injection.
#
# Articles : aligné sur le back (``catalogue-groups-by-session.query.ts``) qui filtre
# ``session_nom_gc``, pas ``session_code_analytique``. Un code analytique mal saisi
# (ex. ``ATRUST26`` vs ``ATRUSTECH26`` dans le lake) ne doit pas vider la table.
#
# COLLATE Latin1_General_CI_AI (au lieu de LOWER(...) sur la collation par défaut du
# lake, SQL_Latin1_General_CP1_CI_AS = insensible à la casse mais SENSIBLE aux accents) :
# le libellé de session dérive dans le temps, y compris sur l'accentuation (ex.
# ``RETROMOBILE 2020`` → ``Rétromobile 2023``). Avec la collation par défaut,
# ``LOWER('Rétromobile 2024') LIKE '%retromobile%'`` est FAUX (é ≠ e), donc des
# éditions entières disparaissaient silencieusement de tout l'historique du moteur
# reco (achat_historique, fidélité, CA/surface édition précédente). Vérifié sur le
# lake : 3 éditions Rétromobile (2023/2024/2025, 11 871 lignes) invisibles avant fix.
#
# Salon scope: the sessions of the salon come from the lake salon referential
# ``dwh.dim_salon_v2`` (analytic code of the target session -> ``salon_nom`` -> every
# session label: ``session_nom`` / ``_gc`` / ``_sf``). Grouped by ``salon_nom`` because
# ``salon_id_gc`` is NULL outside GC. Unlike a brand ``LIKE`` it keeps sister events
# out (INTERMAT ASEAN, SIAL CHINA, SILMO ISTANBUL…), keeps label drift in (``CSF 2019``,
# ``Wine Paris & Vinexpo Paris 23``) and does not match a brand inside another word
# (``%one%`` matched « Rhône »). The view ``v_dim_salon_v2`` is broken, hence the table.
#
# A session created ahead of time (e.g. ``ASIAL28``) is in the referential with its code
# and label, but ``salon_nom`` stays NULL until the session exists in GC or Salesforce:
# the salon is then taken from the most recent session sharing the code prefix followed
# by exactly two digits (``ASIAL28`` -> ``ASIAL26`` -> SIAL; ``ASIALINDIA19`` does not
# match). The target session label is always added, so a salon unknown to the
# referential only sees its own edition. Same SQL as the back
# (``salon-session-labels.service.ts``).
QUERY_SALON_SESSION_LABELS = """
WITH p AS (
    SELECT CAST(? AS NVARCHAR(50)) AS code
),
target AS (
    SELECT TOP (1) s.salon_nom
    FROM [dwh].[dim_salon_v2] AS s
    CROSS JOIN p
    WHERE s.salon_nom IS NOT NULL
      AND (
        LTRIM(RTRIM(s.session_code_analytique)) = p.code
        OR (
          LEN(p.code) > 2
          AND p.code LIKE N'%[0-9][0-9]'
          AND LTRIM(RTRIM(s.session_code_analytique)) LIKE LEFT(p.code, LEN(p.code) - 2) + N'[0-9][0-9]'
        )
      )
    ORDER BY
      CASE WHEN LTRIM(RTRIM(s.session_code_analytique)) = p.code THEN 0 ELSE 1 END,
      s.session_code_analytique DESC
)
SELECT DISTINCT LTRIM(RTRIM(x.label)) AS label
FROM [dwh].[dim_salon_v2] AS d
JOIN target AS t ON t.salon_nom = d.salon_nom
CROSS APPLY (VALUES (d.session_nom), (d.session_nom_gc), (d.session_nom_sf)) AS x(label)
WHERE NULLIF(LTRIM(RTRIM(x.label)), N'') IS NOT NULL
"""
# Session labels bound as a JSON array (one ``?``), compared accent/case insensitive.
_IN_SALON_SESSIONS = (
    "IN (SELECT j.label COLLATE Latin1_General_CI_AI "
    "FROM OPENJSON(?) WITH (label NVARCHAR(400) '$') AS j)"
)
QUERY_VENTES = (
    "SELECT * FROM [dwh].[mvp_ai_vas_ventes] "
    "WHERE LTRIM(RTRIM(SESSION)) COLLATE Latin1_General_CI_AI " + _IN_SALON_SESSIONS
)
QUERY_PROSPECTION = (
    "SELECT * FROM [dwh].[mvp_ai_vas_prospection] "
    "WHERE LTRIM(RTRIM(Session)) COLLATE Latin1_General_CI_AI " + _IN_SALON_SESSIONS
)
# WORKAROUND(session_nom_gc-null): le lake laisse session_nom_gc NULL pour certaines
# éditions récentes (ex. RETROMOBILE 2027) alors que session_nom est rempli → repli sur
# session_nom via COALESCE (chaîne vide traitée comme manquante). ROLLBACK dès que
# dwh.mvp_ai_vas_produit est propre : revenir à `WHERE session_nom_gc COLLATE ... LIKE ?`.
# Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
#
# Ticket #46: each product row carries ``klipso_retire`` (1 = flagged invisible front AND
# back in ``klipso.produit``, i.e. withdrawn from sale). The rows are NOT filtered here:
# the referential also classifies the sales history (``enrich_code_marketing``), and a
# product withdrawn after its edition keeps its past sales. Only the target-edition
# catalogue drops them (``split_catalogue_edition``). "Invisible front only" and
# "invisible back only" stay ``klipso_retire = 0``.
_ARTICLES_SELECT = (
    "SELECT v.*, CASE WHEN ISNULL(kp.x_Invisible_Front, 0) = 1 "
    "AND ISNULL(kp.x_Invisible_Back, 0) = 1 THEN 1 ELSE 0 END AS klipso_retire "
    "FROM dwh.mvp_ai_vas_produit AS v "
    "LEFT JOIN klipso.produit AS kp ON kp.Id = v.produit_id_kli "
)
QUERY_ARTICLES = (
    _ARTICLES_SELECT
    + "WHERE LTRIM(RTRIM(COALESCE(NULLIF(LTRIM(RTRIM(v.session_nom_gc)), ''), v.session_nom))) "
    "COLLATE Latin1_General_CI_AI " + _IN_SALON_SESSIONS
)
QUERY_ARTICLES_BY_ANALYTIQUE = (
    _ARTICLES_SELECT + "WHERE v.session_code_analytique LIKE ?"
)
QUERY_CALYPSO = """
SELECT
    LTRIM(RTRIM(k.[compte_inscription_id_sf])) AS compte_inscription_id_sf,
    LTRIM(RTRIM(k.[dossier_id_kli])) AS dossier_id_kli,
    LTRIM(RTRIM(k.[session_code_analytique])) AS session_code_analytique,
    k.[date_commande] AS date_commande,
    k.[date_inscription] AS date_inscription
FROM [dwh].[fact_ca_commande_kli] AS k
WHERE NULLIF(LTRIM(RTRIM(k.[compte_inscription_id_sf])), N'') IS NOT NULL
  AND NULLIF(LTRIM(RTRIM(k.[dossier_id_kli])), N'') IS NOT NULL
  AND LTRIM(RTRIM(k.[session_code_analytique])) LIKE ?
"""

QUERY_DOSSIER_EXP_KLIPSO = """
SELECT
    LTRIM(RTRIM(d.[Id])) AS dossier_id,
    LTRIM(RTRIM(d.[IdSociete])) AS id_societe_kli,
    LTRIM(RTRIM(d.[IdContactParticipation])) AS id_contact_participation_kli
FROM [klipso].[dossier_exp] AS d
WHERE d.[Id] IN ({placeholders})
"""

_DOSSIER_EXP_COLUMNS = (
    "dossier_id",
    "id_societe_kli",
    "id_contact_participation_kli",
)


def connect(config: Config):
    """Ouvre une connexion ODBC au datalake. ``pyodbc`` est importé paresseusement
    pour que les imports du package n'exigent pas le driver ODBC (tests, lint)."""
    import pyodbc

    creds = config.require_datalake()
    return pyodbc.connect(creds.connection_string())


def fetch_salon_session_labels(conn, config: Config) -> list[str]:
    """Every session label of the target salon (``dwh.dim_salon_v2``, prefix fallback
    included), ``[]`` if no salon matches the analytic code."""
    code = (config.session_code_analytique or "").strip()
    if not code:
        return []
    df = pd.read_sql(QUERY_SALON_SESSION_LABELS, conn, params=[code])
    if df.empty or "label" not in df.columns:
        return []
    return [str(label) for label in df["label"].dropna()]


def _salon_sessions_json(conn, config: Config) -> str:
    """JSON array of the salon session labels, target session always included."""
    labels = fetch_salon_session_labels(conn, config)
    if not labels:
        log.warning(
            "Code analytique %r rattaché à aucun salon dans dwh.dim_salon_v2 (ni par "
            "préfixe) : historique limité à la session %r",
            config.session_code_analytique,
            config.session_cible,
        )
    if config.session_cible not in labels:
        labels.append(config.session_cible)
    return json.dumps(labels)


def fetch_ventes(conn, config: Config) -> pd.DataFrame:
    return pd.read_sql(QUERY_VENTES, conn, params=[_salon_sessions_json(conn, config)])


def fetch_prospection(conn, config: Config) -> pd.DataFrame:
    return pd.read_sql(
        QUERY_PROSPECTION, conn, params=[_salon_sessions_json(conn, config)]
    )


def fetch_articles(conn, config: Config) -> pd.DataFrame:
    """Référentiel produits VAS du salon (repli analytique si vide)."""
    df = pd.read_sql(
        QUERY_ARTICLES, conn, params=[_salon_sessions_json(conn, config)]
    )
    if df.empty:
        df = pd.read_sql(
            QUERY_ARTICLES_BY_ANALYTIQUE,
            conn,
            params=[config.session_analytique_prefix],
        )
    return df


def fetch_calypso(conn, config: Config) -> pd.DataFrame:
    return pd.read_sql(QUERY_CALYPSO, conn, params=[config.session_analytique_prefix])


def _normalize_dossier_ids(dossier_ids: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for raw in dossier_ids:
        value = str(raw).strip()
        if not value or value.casefold() == "nan" or value in seen:
            continue
        seen.add(value)
        out.append(value)
    return out


def fetch_dossier_exp_klipso(
    conn,
    dossier_ids: list[str],
    *,
    chunk_size: int = 500,
) -> pd.DataFrame:
    """GUID Klipso (société + contact participation) par dossier Calypso."""
    normalized = _normalize_dossier_ids(dossier_ids)
    if not normalized:
        return pd.DataFrame(columns=list(_DOSSIER_EXP_COLUMNS))

    frames: list[pd.DataFrame] = []
    for start in range(0, len(normalized), chunk_size):
        chunk = normalized[start : start + chunk_size]
        placeholders = ", ".join("?" for _ in chunk)
        query = QUERY_DOSSIER_EXP_KLIPSO.format(placeholders=placeholders)
        frames.append(pd.read_sql(query, conn, params=chunk))

    if not frames:
        return pd.DataFrame(columns=list(_DOSSIER_EXP_COLUMNS))
    return pd.concat(frames, ignore_index=True).drop_duplicates("dossier_id", keep="first")
