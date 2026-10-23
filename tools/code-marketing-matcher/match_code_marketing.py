#!/usr/bin/env python3
"""Propose des `code_marketing` pour des produits sans classification VAS, en les
rapprochant de la nomenclature VAS de référence via l'API Mistral (modèle large).

Contexte : `code_marketing` classe chaque ligne de vente en VAS / hors-VAS. Quand le
référentiel produit d'un salon (`dwh.mvp_ai_vas_produit`) n'a jamais ce champ rempli
(ex. Wine Paris, toutes éditions), ni le catalogue ni le CA VAS historique ne peuvent
se calculer. Voir `knowledge/marketing-code-predictions.md` pour le pipeline existant
(CSV `prediction_codemarketing.csv` + `enrich_code_marketing()`), qui ne couvre QUE la
classification CA historique, jamais la construction du catalogue lui-même
(`select_catalogue_edition()` dans `vas_recommender/extract.py` ignore ce mapping par
design). Cet outil sert à produire une proposition humainement relisable, pas à écrire
quoi que ce soit en base.

Deux sources de produits possibles :
  --input   un ou plusieurs CSV bruts (le format `raw/articles.csv` que
            `vas_recommender` écrit pour chaque génération — colonnes attendues :
            article_nom_kli / article_nom, session_nom_gc / session_nom,
            code_marketing, et si présentes article_custom_categorie /
            famille_analytique_libelle, utilisées comme indice supplémentaire).
  --datalake interroge directement `dwh.mvp_ai_vas_produit` (nécessite les
            variables DATALAKE_SQL_* — seulement disponibles là où le moteur reco
            tourne, ex. la VM, pas forcément en poste local).

Le filtre de marque (`--brand`) reproduit `salon_label_like()` du moteur reco : LIKE
large sur le premier mot du salon, insensible accents/casse. Comme documenté dans
l'audit Wine Paris, ce filtre large peut capturer des salons homonymes sans rapport
(WBWE, GOURMET FOOD & WINE SELECTION pour "wine") : `--exclude-editions` permet de les
retirer par regex sur le libellé de session, à vérifier au cas par cas plutôt que de
supposer un défaut universel.

Usage :
    python match_code_marketing.py \\
        --input /path/to/articles.csv \\
        --brand wine \\
        --exclude-editions "WBWE|GOURMET FOOD" \\
        --limit 20 \\
        --output preview.csv

Puis, une fois validé sur un échantillon (`--limit`), relancer sans limite pour le run
complet. Le résultat est un CSV/XLSX à relire humainement (ou via marketing_review_app)
avant toute utilisation en aval — ce script ne fait AUCUNE écriture Salesforce, base ou
datalake, et ne modifie aucun fichier du dépôt.
"""

from __future__ import annotations

import argparse
import collections
import concurrent.futures
import glob
import json
import logging
import os
import re
import shutil
import sys
import threading
import time
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd
import requests

try:
    from dotenv import dotenv_values
except ImportError:  # pragma: no cover - dotenv listed in requirements.txt
    dotenv_values = None

log = logging.getLogger("match_code_marketing")

HERE = Path(__file__).resolve().parent
DEFAULT_NOMENCLATURE = HERE / "nomenclature_vas.csv"
DEFAULT_ENV_FILE = HERE.parents[1] / "back" / ".env"
DEFAULT_MODEL = "mistral-large-latest"
DEFAULT_API_BASE_URL = "https://api.mistral.ai/v1"
ODBC_DRIVER = "ODBC Driver 18 for SQL Server"

CONFIDENCE_LEVELS = {"haute", "moyenne", "basse", "non-vas"}

# Limites requêtes/seconde du compte Mistral (console, onglet limites). C'est le
# plafond REQUÊTES qui mord, pas les tokens : à 0.08 req/s zai-glm-5-2 n'accepte que
# 4.8 appels/min, soit ~10 400 tokens par appel de budget. D'où l'intérêt de gros lots
# (--batch-size) plutôt que de nombreux petits appels.
MODEL_RPS = {
    "zai-glm-5-2": 0.08,
}
DEFAULT_RPS = 0.25  # mistral-large-2512 et consorts

# Taille de lot par modèle : elle ne se règle pas au débit mais à la capacité du modèle
# à rendre un JSON complet. mistral-large s'arrête parfois en cours de liste en croyant
# avoir fini (finish_reason=stop, JSON tronqué) sur des lots de 50 ; le lot est alors
# découpé, ce qui coûte un appel perdu plus deux de rattrapage, cher pour un modèle
# limité en requêtes. Les autres tiennent 50 sans broncher.
MODEL_BATCH_SIZE = {
    "mistral-large-latest": 25,
}
DEFAULT_BATCH_SIZE = 50


def batch_size_for(model: str, override: int | None) -> int:
    if override:
        return override
    return MODEL_BATCH_SIZE.get(model, DEFAULT_BATCH_SIZE)


# Concurrence par modèle. Sur un modèle très bridé, lancer 8 requêtes d'un coup ne sert
# à rien (le régulateur les met de toute façon en file) mais déclenche des blocages en
# rafale : mesuré sur un arbitrage de 235 conflits, 2 lots perdus et 15 minutes au lieu
# d'une. Une seule requête en vol suffit quand le rythme autorisé est d'une toutes les
# 15 secondes.
MODEL_CONCURRENCY = {
    "zai-glm-5-2": 1,
}


def concurrency_for(model: str, override: int) -> int:
    return min(override, MODEL_CONCURRENCY.get(model, override))

# Viser pile la limite annoncée produit quand même des 429 (fenêtre glissante côté
# serveur, et une fois bloqué les retries entretiennent le blocage). On se cale un cran
# en dessous : le débit perdu est négligeable devant une rafale de retries à 32s.
RPS_SAFETY = 0.85


# --- Normalisation ------------------------------------------------------------------


def strip_accents(s: str) -> str:
    normalized = unicodedata.normalize("NFD", s)
    return "".join(c for c in normalized if unicodedata.category(c) != "Mn")


def session_key_series(df: pd.DataFrame) -> pd.Series:
    """Réplique le repli `session_nom_gc` -> `session_nom` de `extract.py`
    (WORKAROUND session_nom_gc-null, cf. knowledge/TODO_FIX_NO_SESSION_NOM_GC.md)."""
    gc = df.get("session_nom_gc")
    nom = df.get("session_nom")
    if gc is None:
        return nom if nom is not None else pd.Series([None] * len(df))
    gc = gc.replace("", None)
    if nom is not None:
        return gc.fillna(nom)
    return gc


# --- Chargement des produits ---------------------------------------------------------


def load_from_csv(paths: list[str]) -> pd.DataFrame:
    frames = []
    for pattern in paths:
        matched = glob.glob(pattern)
        if not matched:
            raise FileNotFoundError(f"Aucun fichier ne correspond à : {pattern}")
        for path in matched:
            frames.append(pd.read_csv(path))
    if not frames:
        raise FileNotFoundError("Aucun CSV d'entrée trouvé.")
    return pd.concat(frames, ignore_index=True)


def load_from_datalake(brand: str | None, session_code_prefix: str | None = None) -> pd.DataFrame:
    """Requête directe `dwh.mvp_ai_vas_produit`, alignée sur
    `vas_recommender/vas_recommender/datalake.py::fetch_articles` (même filtre LIKE,
    même collation insensible aux accents)."""
    import pyodbc  # import paresseux : pas requis si --input est utilisé

    server = os.environ.get("DATALAKE_SQL_SERVER")
    database = os.environ.get("DATALAKE_SQL_DATABASE")
    user = os.environ.get("DATALAKE_SQL_USER")
    password = os.environ.get("DATALAKE_SQL_PASSWORD")
    if not all([server, database, user, password]):
        raise SystemExit(
            "DATALAKE_SQL_SERVER/DATABASE/USER/PASSWORD requis pour --datalake "
            "(absents en local d'après back/.env — ce mode est prévu pour tourner "
            "là où le moteur reco tourne, ex. la VM)."
        )
    def to_odbc_bool(value: str) -> str:
        """ODBC Driver 18 attend yes/no, pas true/false (accepté ailleurs dans le
        projet, ex. python-dotenv côté Node/Prisma)."""
        return "yes" if str(value).strip().lower() in ("true", "yes", "1") else "no"

    encrypt = to_odbc_bool(os.environ.get("DATALAKE_SQL_ENCRYPT", "true"))
    trust = to_odbc_bool(os.environ.get("DATALAKE_SQL_TRUST_SERVER_CERTIFICATE", "false"))
    conn_str = (
        f"DRIVER={{{ODBC_DRIVER}}};SERVER={server};DATABASE={database};"
        f"UID={user};PWD={password};Encrypt={encrypt};"
        f"TrustServerCertificate={trust};"
    )
    conn = pyodbc.connect(conn_str)
    if session_code_prefix:
        # Filtrer par code analytique plutôt que par libellé : un salon peut changer de
        # nom en cours de route (CARTES & IT SECURITY -> TRUSTECH, EMBALLAGE -> ALLforPACK),
        # et aucun mot-clé de libellé ne couvre alors tout son historique.
        query = (
            "SELECT * FROM dwh.mvp_ai_vas_produit WHERE session_code_analytique LIKE ?"
        )
        param = f"{session_code_prefix}%"
    else:
        query = (
            "SELECT * FROM dwh.mvp_ai_vas_produit "
            "WHERE COALESCE(NULLIF(LTRIM(RTRIM(session_nom_gc)), ''), session_nom) "
            "COLLATE Latin1_General_CI_AI LIKE ?"
        )
        param = f"%{brand}%"
    return pd.read_sql(query, conn, params=[param])


# Analytical families (datalake `famille_analytique_libelle`) that never hold a
# communication tool: floor space, visitor ticketing, mandatory fees, cancellation fees.
# Measured on dwh.mvp_ai_vas_produit: 0 to 11 coded lines each. "Aménagements refacturés"
# is NOT listed: it mixes stand fitting with real VAS (coffee machine, parking passes,
# "Drop sur devis") that the business review validated, so the Klipso family filter
# below does that sorting instead. The NULL family is never excluded.
DEFAULT_EXCLUDED_FAMILIES = (
    "CA des surfaces",
    "CA Entrées visiteurs",
    "Inscriptions - Charges obligatoires et assurances",
    "Indemnités d'annulation",
    "CA Catalogue - Vente au détail",
    "Subventions",
    "Honoraires d'organisation de salons",
    "fs bcaires",
)

# Klipso catalogue families (datalake `famille`) with no VAS at all: 0 coded line in the
# lake and no VAS verdict in the business review (Oct 2026). The other Klipso families
# are kept on purpose: Badges, Invitations, Parkings, Inscriptions (packs), Aménagements
# and Mobilier all hold products that the VAS nomenclature codes. The NULL family is kept.
DEFAULT_EXCLUDED_KLIPSO_FAMILIES = (
    "Eau, Electricité, Air",
    "Images, son, téléphonie, internet",
    "Supports et Elingues",
    "Décoration florale",
    "Matériel et accessoires de dégustation",
)


def drop_families(
    df: pd.DataFrame, column: str, families: tuple[str, ...], name_col: str, what: str,
) -> pd.DataFrame:
    """Drop the lines whose `column` is one of `families` (accent, case and padding
    insensitive). Works line by line: a label also sold under another family keeps
    its other lines."""
    if not families:
        return df
    if column not in df.columns:
        log.warning(
            "Exclusion par %s ignorée : colonne %s absente de l'entrée (présente en "
            "--datalake, pas forcément dans un export CSV).", what, column,
        )
        return df
    excluded_norm = {strip_accents(f).lower().strip() for f in families}
    fam_norm = df[column].fillna("").apply(lambda v: strip_accents(str(v)).lower().strip())
    drop = fam_norm.isin(excluded_norm)
    removed = df.loc[drop, column].value_counts()
    labels_before = df[name_col].nunique()
    df = df[~drop]
    log.info(
        "Exclusion par %s : %d libellé(s) retiré(s) (%d -> %d)",
        what, labels_before - df[name_col].nunique(), labels_before, df[name_col].nunique(),
    )
    for fam, n in removed.items():
        log.info("  '%s' : %d ligne(s) écartée(s)", str(fam).strip(), n)
    return df


# J2C (catalogue advertising agency) lines whose label only states the billing zone or
# VAT regime ("Prestations J2C France", "J2C - Ventes UE (exo TVA)") say nothing about
# the product sold, so no code_marketing can be assigned (business decision, Oct 2026).
# A J2C label is dropped when nothing is left once these generic words are removed;
# "J2C - Pub dans Catalogues France" or "J2C - Produits Internet Export" are kept.
J2C_GENERIC_WORDS = frozenset({
    "j2c", "prestation", "prestations", "vente", "ventes", "avoir", "retrocession",
    "communication", "france", "export", "monde", "etr", "ue", "cee", "europe", "hors",
    "exo", "avec", "sans", "soumis", "a", "tva", "ht",
})


def is_unidentified_j2c(label: str) -> bool:
    words = re.findall(r"[a-z0-9]+", strip_accents(str(label)).lower())
    return "j2c" in words and all(w in J2C_GENERIC_WORDS for w in words)


def select_products_to_treat(
    df: pd.DataFrame,
    brand: str,
    exclude_editions: str | None,
    limit: int | None,
    session: str | None = None,
    session_code_prefix: str | None = None,
    exclude_families: tuple[str, ...] = DEFAULT_EXCLUDED_FAMILIES,
    exclude_klipso_families: tuple[str, ...] = DEFAULT_EXCLUDED_KLIPSO_FAMILIES,
    exclude_unidentified_j2c: bool = True,
) -> pd.DataFrame:
    df = df.copy()
    df["session_key"] = session_key_series(df)

    key_norm = df["session_key"].fillna("").apply(lambda s: strip_accents(str(s)).lower())
    if brand:
        brand_pat = strip_accents(brand).lower()
        df = df[key_norm.str.contains(re.escape(brand_pat), na=False)]

    if session_code_prefix:
        code_col = "session_code_analytique"
        if code_col not in df.columns:
            raise SystemExit(
                f"--session-code-prefix demande la colonne '{code_col}', absente de "
                "l'entrée (présente en --datalake, pas forcément dans un export CSV)."
            )
        prefix_norm = strip_accents(session_code_prefix).lower().strip()
        code_norm = df[code_col].fillna("").apply(lambda s: strip_accents(str(s)).lower())
        before = df["session_key"].nunique()
        df = df[code_norm.str.startswith(prefix_norm)]
        after = df["session_key"].nunique()
        log.info(
            "Filtre --session-code-prefix '%s' : %d édition(s) -> %d (%d lignes)",
            session_code_prefix, before, after, len(df),
        )

    if session:
        session_pat = strip_accents(session).lower().strip()
        before = df["session_key"].nunique()
        df = df[key_norm[df.index] == session_pat]
        log.info(
            "Filtre --session '%s' : %d édition(s) -> 1 (%d lignes)",
            session, before, len(df),
        )

    if exclude_editions:
        pattern = re.compile(exclude_editions, re.IGNORECASE)
        before = df["session_key"].nunique()
        df = df[~df["session_key"].fillna("").apply(lambda s: bool(pattern.search(str(s))))]
        after = df["session_key"].nunique()
        log.info(
            "Exclusion '%s' : %d édition(s) retirée(s) (%d -> %d)",
            exclude_editions, before - after, before, after,
        )

    name_col = "produit_nom"
    kli = df.get("article_nom_kli")
    nom = df.get("article_nom")
    if kli is None and nom is None:
        raise SystemExit("Colonne produit introuvable (attendu article_nom_kli ou article_nom).")
    if kli is None:
        df[name_col] = nom
    elif nom is None:
        df[name_col] = kli
    else:
        # Repli ligne à ligne, et pas un choix de colonne : 34 % des lignes du lake ont
        # article_nom_kli vide mais article_nom rempli (vieilles éditions jamais reprises
        # dans Klipso). Sans ce repli, la moitié des produits d'un salon à long historique
        # est silencieusement ignorée.
        df[name_col] = kli.where(kli.notna() & (kli.astype(str).str.strip() != ""), nom)
    df = df[df[name_col].notna() & (df[name_col].astype(str).str.strip() != "")]

    has_code = df.groupby(name_col)["code_marketing"].apply(
        lambda s: s.replace("", None).notna().any()
    )
    never_coded = has_code[~has_code].index

    to_treat = df[df[name_col].isin(never_coded)].copy()

    # Applied AFTER the "already coded" test: a label coded on any line stays out, and a
    # label sitting in an excluded family on some lines but in another family elsewhere
    # is kept for its remaining lines.
    to_treat = drop_families(
        to_treat, "famille_analytique_libelle", exclude_families, name_col, "famille analytique",
    )
    to_treat = drop_families(
        to_treat, "famille", exclude_klipso_families, name_col, "famille Klipso",
    )

    if exclude_unidentified_j2c:
        drop = to_treat[name_col].apply(is_unidentified_j2c)
        dropped = sorted(to_treat.loc[drop, name_col].unique())
        to_treat = to_treat[~drop]
        log.info("Exclusion J2C sans produit identifiable : %d libellé(s) retiré(s)", len(dropped))
        for label in dropped:
            log.info("  '%s'", label)

    def pick_mode(s: pd.Series) -> str | None:
        s = s.dropna()
        s = s[s.astype(str).str.strip() != ""]
        if s.empty:
            return None
        return s.mode().iloc[0]

    def annee(label: str) -> int:
        trouve = re.findall(r"(19|20)(\d{2})", str(label))
        return int(trouve[-1][0] + trouve[-1][1]) if trouve else 0

    def derniere_edition(s: pd.Series) -> str | None:
        editions = sorted({str(v) for v in s.dropna() if str(v).strip()}, key=annee)
        return editions[-1] if editions else None

    def liste_salons(s: pd.Series) -> str | None:
        """Un produit dédupliqué par nom peut venir de plusieurs sous-salons (les 20
        secteurs de Foire de Paris, le congrès de Trustech). Sans cette colonne, le
        lecteur métier voit un libellé de salon qui ne ressemble pas au salon demandé."""
        noms = sorted({str(v) for v in s.dropna() if str(v).strip()})
        return ", ".join(noms) if noms else None

    agg: dict[str, Any] = {}
    if "article_custom_categorie" in to_treat.columns:
        agg["article_custom_categorie"] = pick_mode
    if "famille_analytique_libelle" in to_treat.columns:
        agg["famille_analytique_libelle"] = pick_mode
    if "salon_nom" in to_treat.columns:
        agg["salon_nom"] = liste_salons
    if "session_key" in to_treat.columns:
        agg["session_key"] = derniere_edition
    grouped = to_treat.groupby(name_col).agg(agg).reset_index() if agg else (
        to_treat[[name_col]].drop_duplicates().reset_index(drop=True)
    )
    grouped = grouped.rename(columns={name_col: "produit", "session_key": "derniere_edition"})
    if "session_key" in to_treat.columns:
        nb = to_treat.groupby(name_col)["session_key"].nunique().rename("nb_editions")
        grouped = grouped.merge(nb, left_on="produit", right_index=True, how="left")
    grouped = grouped.sort_values("produit").reset_index(drop=True)

    log.info(
        "%d libellés produits distincts (périmètre '%s'), dont %d jamais codés sur "
        "aucune édition -> à traiter.",
        df[name_col].nunique(), brand or session_code_prefix or 'tout', len(grouped),
    )

    if limit:
        grouped = grouped.head(limit)
    return grouped


# --- Nomenclature ---------------------------------------------------------------------


def load_nomenclature(path: Path) -> pd.DataFrame:
    nomen = pd.read_csv(path)
    nomen.columns = [c.strip() for c in nomen.columns]
    return nomen


def nomenclature_reference_text(nomen: pd.DataFrame) -> str:
    """Table compacte code -> intitulé complet, injectée dans chaque appel LLM.
    131 lignes tiennent largement dans un seul prompt : pas besoin d'un pré-filtre
    par embeddings ici (contrairement au pipeline historique, où c'est le corpus des
    VENTES codées qui est grand, pas la nomenclature elle-même)."""
    lines = []
    for _, row in nomen.iterrows():
        parts = [
            str(row.get(c, "")).strip()
            for c in ["SOUS-FAMILLE", "SOUS-SOUS FAMILLE", "TYPE DE PRODUIT", "PRODUIT", "DECLINAISON PRODUIT"]
            if pd.notna(row.get(c)) and str(row.get(c)).strip()
        ]
        code = row["CODE MARKETING PRODUIT"]
        lines.append(f"{code} :: {' > '.join(parts)}")
    return "\n".join(lines)


# --- Appel Mistral ----------------------------------------------------------------------

SYSTEM_PROMPT = """Tu es un expert produit VAS (Value Added Services) pour des salons \
professionnels B2B (Comexposium). On te donne une nomenclature VAS de référence (liste \
fermée de codes) et une liste de libellés de produits vendus sur un salon, sans code \
VAS assigné. Pour CHAQUE produit, tu dois dire s'il correspond à une ligne de la \
nomenclature et, si oui, laquelle.

Nomenclature de référence (format "CODE :: chemin hiérarchique") :
{nomenclature}

Règles impératives, tirées de vrais incidents de classification :
1. Les produits de construction/aménagement de stand (équipement de stand, surface \
nue, mezzanine, pavillon, comptoir, verrerie/mobilier loué, eau, assurance, forfaits \
d'inscription exposant/co-exposant) ne sont JAMAIS des produits VAS, même si un mot \
du libellé ressemble à un mot de la nomenclature (ex. "Pack exposant" n'est PAS \
PACKAGE ; "Location de verres" n'est PAS "Location d'espace"). En cas de doute sur ce \
type de produit, réponds non-vas.
2. Un match par simple mot commun ne suffit pas : juge le SENS métier, pas la \
coïncidence lexicale (ex. "Prise de parole" = un créneau de conférence, pas une "Prise \
de rdv business").
3. À l'inverse, un vrai match sémantique sans aucun mot commun est valide si le sens \
métier est clairement le même (ex. "Masterclasse" correspond à un atelier/talk même \
si le mot n'apparaît pas dans la nomenclature) — dans ce cas indique confiance \
"basse" ou "moyenne" plutôt que "haute", faute de preuve textuelle.
4. N'invente jamais un code qui n'est pas dans la liste ci-dessus.
5. Remise/rétrocession commerciale : seule une ligne explicitement de type remise/\
rétrocession VAS correspond (codes REMISE / RETROCE) ; une remise générale sur le \
stand n'est pas VAS.

Réponds UNIQUEMENT avec un objet JSON de la forme :
{{"results": [{{"id": <numéro du produit>, "code_marketing": "<code ou null>", \
"confiance": "haute|moyenne|basse|non-vas", "justification": "<une phrase courte>"}}, ...]}}
Un élément par produit reçu. "id" est le numéro entier qui précède le libellé dans la \
liste, recopié tel quel : c'est lui qui rattache ta réponse au bon produit."""


class TruncatedResponse(RuntimeError):
    """Réponse coupée par le plafond de tokens : le JSON est incomplet et illisible.
    Réessayer le même lot donnerait le même résultat, il faut le découper."""


class RateLimiter:
    """Espace les départs de requêtes pour tenir la limite req/s du compte.

    Sans ça, la concurrence tire des requêtes en rafale, prend des 429, et les
    retries consomment à leur tour le quota : débit mesuré 0,5 produit/s contre
    1,2 théorique sur zai-glm-5-2. Le sleep se fait volontairement sous le verrou,
    c'est ce qui sérialise les threads en file d'attente.
    """

    def __init__(self, rps: float) -> None:
        self.min_interval = 1.0 / rps if rps > 0 else 0.0
        self._lock = threading.Lock()
        self._next_at = 0.0

    def acquire(self) -> None:
        if self.min_interval <= 0:
            return
        with self._lock:
            wait = self._next_at - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self._next_at = time.monotonic() + self.min_interval


@dataclass
class MistralClient:
    api_key: str
    model: str
    base_url: str = DEFAULT_API_BASE_URL
    timeout: int = 60
    # Budget de reprise en secondes plutôt qu'un nombre d'essais : un blocage de quota
    # finit toujours par se lever, et abandonner au bout de 62s (5 essais) faisait perdre
    # des lots entiers en faux "non-VAS".
    retry_budget: float = 900.0
    # Plafond, pas une réservation : on paie les tokens réellement générés, donc viser
    # large ne coûte rien. Un lot de 50 demande ~3 000 tokens, on laisse 5 fois la marge
    # pour absorber des justifications bavardes ou un lot plus gros.
    max_tokens: int = 16000
    limiter: "RateLimiter | None" = None

    def chat_json(self, system: str, user: str) -> dict:
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            # Sans plafond explicite on subit le défaut du modèle : mesuré à ~1 500 tokens
            # sur mistral-large, soit une coupure vers le 47e produit d'un lot de 50. Le
            # JSON arrive alors tronqué donc illisible, et comme l'API n'annonce pas
            # finish_reason=length, rien ne le signalait.
            "max_tokens": self.max_tokens,
        }
        deadline = time.monotonic() + self.retry_budget
        delay = 2.0
        attempt = 0
        echecs_json = 0
        while True:
            attempt += 1
            if self.limiter is not None:
                self.limiter.acquire()
            cause = None
            try:
                resp = requests.post(url, headers=headers, json=payload, timeout=self.timeout)
            except requests.RequestException as exc:
                # Une coupure réseau n'était pas attrapée : elle tuait le lot entier.
                cause, resp = f"réseau ({exc.__class__.__name__})", None

            if resp is not None and resp.status_code == 200:
                choice = resp.json()["choices"][0]
                content = choice["message"]["content"]
                if choice.get("finish_reason") == "length":
                    # JSON coupé par le plafond de tokens : réessayer à l'identique
                    # retronquerait. C'est au lot d'être découpé (cf. process_batch).
                    raise TruncatedResponse(
                        f"{self.model} : réponse tronquée (finish_reason=length), lot trop gros"
                    )
                try:
                    return json.loads(content)
                except json.JSONDecodeError as exc:
                    echecs_json += 1
                    # Deux JSON illisibles d'affilée sur un prompt identique : ce n'est pas
                    # un aléa, c'est une coupure de sortie que la relance reproduira à
                    # l'identique. On rend la main pour que le lot soit découpé, au lieu de
                    # brûler tout le budget de reprise sur un échec certain.
                    if echecs_json >= 2:
                        raise TruncatedResponse(
                            f"{self.model} : JSON illisible {echecs_json} fois de suite "
                            f"({len(content)} caractères), lot trop gros"
                        ) from exc
                    cause = f"JSON invalide ({exc})"
            elif resp is not None and resp.status_code in (429, 500, 502, 503, 504):
                cause = f"HTTP {resp.status_code}"
                # L'API dit elle-même quand revenir : l'ignorer, c'est réessayer trop tôt
                # et entretenir le blocage.
                retry_after = resp.headers.get("Retry-After")
                if retry_after:
                    try:
                        delay = max(delay, float(retry_after))
                    except ValueError:
                        pass
            elif resp is not None:
                raise RuntimeError(f"Mistral API error {resp.status_code}: {resp.text[:500]}")

            restant = deadline - time.monotonic()
            if restant <= 0:
                raise RuntimeError(
                    f"{self.model} : abandon après {attempt} tentatives et "
                    f"{self.retry_budget:.0f}s ({cause})"
                )
            pause = min(delay, restant)
            log.warning(
                "%s : %s (tentative %d), pause %.0fs, budget restant %.0fs",
                self.model, cause, attempt, pause, restant,
            )
            time.sleep(pause)
            delay = min(delay * 2, 60)


def _context_value(row: pd.Series, col: str) -> str | None:
    """Valeur d'indice exploitable, ou None. `if row.get(col)` ne suffit pas : un NaN
    pandas est vrai en Python, et on envoyait donc « catégorie comptable: nan » au
    modèle comme s'il s'agissait d'une vraie catégorie."""
    value = row.get(col)
    if value is None or pd.isna(value):
        return None
    text = str(value).strip()
    return text if text and text.lower() != "nan" else None


def build_user_prompt(batch: pd.DataFrame) -> str:
    lines = []
    for idx, (_, row) in enumerate(batch.iterrows(), start=1):
        ctx = []
        categorie = _context_value(row, "article_custom_categorie")
        if categorie:
            ctx.append(f"catégorie comptable: {categorie}")
        famille = _context_value(row, "famille_analytique_libelle")
        if famille:
            ctx.append(f"famille analytique: {famille}")
        ctx_str = f" [{'; '.join(ctx)}]" if ctx else ""
        lines.append(f"{idx}. {row['produit']}{ctx_str}")
    return "Produits à classer :\n" + "\n".join(lines)


def process_batch(
    client: MistralClient, nomen_text: str, batch: pd.DataFrame
) -> list[dict]:
    system = SYSTEM_PROMPT.format(nomenclature=nomen_text)
    user = build_user_prompt(batch)
    try:
        data = client.chat_json(system, user)
    except TruncatedResponse:
        if len(batch) == 1:
            log.error("[%s] Réponse tronquée sur un seul produit : abandon.", client.model)
            return [{}]
        moitie = len(batch) // 2
        log.warning(
            "[%s] Réponse tronquée sur %d produits : découpage en %d + %d.",
            client.model, len(batch), moitie, len(batch) - moitie,
        )
        return process_batch(client, nomen_text, batch.iloc[:moitie]) + process_batch(
            client, nomen_text, batch.iloc[moitie:]
        )
    results = data.get("results", [])

    # Rattachement par "id" (1..N) et non par position : un produit oublié par le modèle
    # décalait silencieusement tous les suivants sur le code du voisin, d'autant plus
    # probable que le lot est gros.
    by_index: list[dict] = [{} for _ in range(len(batch))]
    unplaced = []
    for r in results:
        try:
            pos = int(r.get("id")) - 1
        except (TypeError, ValueError):
            unplaced.append(r)
            continue
        if 0 <= pos < len(batch) and not by_index[pos]:
            by_index[pos] = r
        else:
            unplaced.append(r)

    holes = [i for i, r in enumerate(by_index) if not r]
    if unplaced or holes:
        # Repli positionnel UNIQUEMENT quand il est non ambigu : soit le modèle a ignoré
        # le contrat d'id de bout en bout (aucun placé, on retombe sur l'ordre d'envoi),
        # soit il reste exactement un trou pour une réponse orpheline. Combler un trou
        # arbitraire avec une réponse dont l'id est invalide ou dupliqué reviendrait à
        # recoller un verdict sur le mauvais produit, c'est-à-dire le bug d'appariement
        # positionnel qu'on vient de supprimer.
        if len(unplaced) == len(batch) and len(holes) == len(batch):
            by_index = [r if isinstance(r, dict) else {} for r in unplaced]
        elif len(unplaced) == 1 and len(holes) == 1:
            by_index[holes[0]] = unplaced[0]
        still_missing = sum(1 for r in by_index if not r)
        log.warning(
            "Réponse %s : %d résultats pour %d produits, %d sans id exploitable, "
            "%d produit(s) restés sans verdict.",
            client.model, len(results), len(batch), len(unplaced), still_missing,
        )
    return by_index


# --- Checkpoint / reprise -------------------------------------------------------------
#
# Chaque résultat de lot est écrit (append, JSON Lines) dans un fichier de checkpoint
# DÈS qu'il revient de l'API, pas seulement à la fin du run. Si le script est tué
# (Ctrl-C, coupure réseau, machine éteinte...), rien n'est reperdu : relancer la MÊME
# commande relit le checkpoint, saute les produits déjà traités et ne rappelle l'API
# que pour le reste. Un fichier par (nom de sortie, modèle) — supprimer le fichier pour
# forcer un run complètement frais sur ce modèle.
#
# Checkpoints live in a durable directory next to the script, NOT next to --output: the
# 18-sept-2026 runs wrote to /tmp/salons/ on the VM, which is wiped at every boot, and a
# reboot four days later destroyed the verdicts of 41k products. The output can go
# anywhere; the paid-for API verdicts stay put.

_checkpoint_lock = threading.Lock()

CHECKPOINT_DIR = Path(__file__).resolve().parent / "checkpoints"


def checkpoint_path_for(output: Path, model: str) -> Path:
    safe_model = re.sub(r"[^A-Za-z0-9_.-]+", "_", model)
    path = CHECKPOINT_DIR / f"{output.stem}.checkpoint.{safe_model}.jsonl"
    # Adopt a checkpoint written by an older version next to the output, so a resume
    # keeps working after the upgrade.
    legacy = output.parent / f".{output.stem}.checkpoint.{safe_model}.jsonl"
    if not path.exists() and legacy.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(legacy), str(path))
        log.info("Checkpoint déplacé vers le dossier durable : %s -> %s", legacy, path)
    return path


def load_checkpoint(path: Path) -> dict[str, dict]:
    if not path.is_file():
        return {}
    done: dict[str, dict] = {}
    with open(path, encoding="utf-8") as f:
        for line_num, line in enumerate(f, 1):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                # Dernière ligne tronquée par un kill en plein écrit -> ignorée, le
                # produit correspondant sera simplement retraité.
                log.warning("%s:%d ligne de checkpoint illisible, ignorée", path.name, line_num)
                continue
            done[row["produit"]] = row
    return done


def append_checkpoint(path: Path, rows: list[dict]) -> None:
    with _checkpoint_lock:
        with open(path, "a", encoding="utf-8") as f:
            for row in rows:
                f.write(json.dumps(row, ensure_ascii=False) + "\n")
                f.flush()


class ProgressTracker:
    """Suivi thread-safe de la progression d'un run, avec ETA basée sur le débit moyen
    observé depuis le début (pas de lissage compliqué : suffisant pour une estimation
    grossière sur un run de quelques minutes à quelques dizaines de minutes)."""

    def __init__(self, total: int, label: str) -> None:
        self.total = total
        self.label = label
        self.done = 0
        self.start = time.monotonic()
        self._lock = threading.Lock()

    @staticmethod
    def _fmt(seconds: float) -> str:
        seconds = max(0, int(seconds))
        h, rem = divmod(seconds, 3600)
        m, s = divmod(rem, 60)
        return f"{h:d}h{m:02d}m{s:02d}s" if h else f"{m:d}m{s:02d}s"

    def update(self, n: int) -> None:
        with self._lock:
            self.done += n
            done, total = self.done, self.total
        elapsed = time.monotonic() - self.start
        pct = 100 * done / total if total else 100
        rate = done / elapsed if elapsed > 0 else 0
        remaining = (total - done) / rate if rate > 0 else 0
        log.info(
            "[%s] %d/%d produits (%.0f%%) — écoulé %s — restant ~%s (%.1f produits/s)",
            self.label, done, total, pct, self._fmt(elapsed), self._fmt(remaining), rate,
        )


def run_matching(
    products: pd.DataFrame,
    nomen: pd.DataFrame,
    client: MistralClient,
    batch_size: int,
    concurrency: int,
    checkpoint_path: Path | None = None,
    label: str | None = None,
) -> pd.DataFrame:
    nomen_text = nomenclature_reference_text(nomen)
    valid_codes = set(nomen["CODE MARKETING PRODUIT"].astype(str))
    label = label or client.model

    already_done: dict[str, dict] = {}
    if checkpoint_path is not None:
        already_done = load_checkpoint(checkpoint_path)
        already_done = {k: v for k, v in already_done.items() if k in set(products["produit"])}

    todo = products[~products["produit"].isin(already_done.keys())].reset_index(drop=True)
    if already_done:
        log.info(
            "[%s] Reprise depuis %s : %d produit(s) déjà traités, %d restants",
            label, checkpoint_path.name if checkpoint_path else "?", len(already_done), len(todo),
        )

    batches = [todo.iloc[i : i + batch_size] for i in range(0, len(todo), batch_size)]
    log.info("[%s] %d produits -> %d lots de %d, concurrence=%d", label, len(todo), len(batches), batch_size, concurrency)
    progress = ProgressTracker(total=len(todo), label=label)

    fresh_results: list[dict] = [None] * len(todo)  # type: ignore[list-item]

    def handle(batch_idx: int, batch: pd.DataFrame) -> None:
        try:
            _handle(batch_idx, batch)
        except Exception:  # noqa: BLE001
            # Dernier rempart : une anomalie sur un lot (réponse mal formée, champ d'un
            # type inattendu...) ne doit jamais emporter le salon entier. Les produits
            # concernés ressortent sans verdict et seront rejoués à la relance.
            log.exception("[%s] Lot %d : anomalie inattendue, lot abandonné", label, batch_idx)
            offset = batch_idx * batch_size
            for i, row in enumerate(batch.itertuples()):
                fresh_results[offset + i] = {
                    "produit": getattr(row, "produit"),
                    "code_marketing_propose": None,
                    "confiance": None,
                    "justification": "",
                }
            progress.update(len(batch))

    def _handle(batch_idx: int, batch: pd.DataFrame) -> None:
        offset = batch_idx * batch_size
        try:
            results = process_batch(client, nomen_text, batch)
        except Exception as exc:  # noqa: BLE001 - on veut logguer et continuer les autres lots
            log.error("[%s] Lot %d échoué : %s", label, batch_idx, exc)
            results = []
        batch_rows = []
        for i, row in enumerate(batch.itertuples()):
            produit = getattr(row, "produit")
            r = results[i] if i < len(results) else {}
            if not r:
                # Aucun verdict du modèle (lot en échec définitif, ou produit oublié dans
                # la réponse). Surtout NE PAS écrire "non-vas" : ça se confondrait avec un
                # vrai verdict, ça fausserait le consensus, et le checkpoint le figerait
                # définitivement puisqu'une reprise saute les produits déjà enregistrés.
                fresh_results[offset + i] = {
                    "produit": produit,
                    "code_marketing_propose": None,
                    "confiance": None,
                    "justification": "",
                }
                continue
            code = r.get("code_marketing")
            if not isinstance(code, str):
                # Le modèle ne respecte pas toujours le contrat : vu une liste de deux
                # codes pour un seul produit. Tester l'appartenance d'une liste à un
                # ensemble lève une TypeError, qui tuait le salon entier.
                if code is not None:
                    log.warning(
                        "[%s] Champ code_marketing mal typé pour %r : %r (%s), ignoré",
                        label, produit, code, type(code).__name__,
                    )
                code = None
            elif not code.strip():
                code = None
            elif code not in valid_codes:
                log.warning("[%s] Code inventé rejeté pour %r: %r (hors nomenclature)", label, produit, code)
                code = None
            out = {
                "produit": produit,
                "code_marketing_propose": code,
                "confiance": r.get("confiance", "basse" if code else "non-vas"),
                "justification": r.get("justification", ""),
            }
            fresh_results[offset + i] = out
            batch_rows.append(out)
        if checkpoint_path is not None and batch_rows:
            append_checkpoint(checkpoint_path, batch_rows)
        progress.update(len(batch))

    if batches:
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
            futures = [pool.submit(handle, idx, batch) for idx, batch in enumerate(batches)]
            for f in concurrent.futures.as_completed(futures):
                f.result()  # relève les exceptions non attrapées dans handle()

    all_rows = list(already_done.values()) + [r for r in fresh_results if r is not None]
    results_df = pd.DataFrame(all_rows)
    merged = products.merge(results_df, on="produit", how="left")
    sans_verdict = int(merged["confiance"].isna().sum())
    if sans_verdict:
        log.error(
            "[%s] %d produit(s) SANS VERDICT (échec API ou oubli du modèle). Non écrits "
            "au checkpoint : relancer la même commande les retraitera.",
            label, sans_verdict,
        )
    return merged


def enrich_with_nomenclature_labels(
    df: pd.DataFrame, nomen: pd.DataFrame, code_col: str = "code_marketing_propose"
) -> pd.DataFrame:
    lookup = nomen.set_index("CODE MARKETING PRODUIT")
    cols = ["SOUS-FAMILLE", "SOUS-SOUS FAMILLE", "TYPE DE PRODUIT", "PRODUIT", "DECLINAISON PRODUIT"]

    def field(code: Any, col: str) -> str:
        if not code or code not in lookup.index:
            return ""
        val = lookup.loc[code, col]
        if isinstance(val, pd.Series):
            val = val.iloc[0]
        return "" if pd.isna(val) else str(val).strip()

    out_cols = {
        "nomenclature_sous_famille": "SOUS-FAMILLE",
        "nomenclature_sous_sous_famille": "SOUS-SOUS FAMILLE",
        "nomenclature_type_produit": "TYPE DE PRODUIT",
        "nomenclature_produit": "PRODUIT",
        "nomenclature_declinaison": "DECLINAISON PRODUIT",
    }
    for out_col, src_col in out_cols.items():
        df[out_col] = df[code_col].apply(lambda c: field(c, src_col))

    def full_line(code: Any) -> str:
        parts = [field(code, c) for c in cols]
        parts = [p for p in parts if p]
        return " > ".join(parts)

    df["nomenclature_intitule_complet"] = df[code_col].apply(full_line)
    return df


def finalize_for_business(df: pd.DataFrame, code_col: str, confidence_col: str) -> pd.DataFrame:
    """Réordonne/renomme les colonnes pour une lecture directe par quelqu'un côté métier :
    produit -> VAS oui/non -> confiance -> nomenclature -> tout le détail technique
    (catégories source, détail par modèle) relégué à la fin plutôt qu'entremêlé."""
    df = df.copy()
    df.insert(1, "VAS ?", df[code_col].apply(lambda c: "Oui" if isinstance(c, str) and c.strip() else "Non"))

    front = ["produit", "VAS ?", confidence_col, code_col, "nomenclature_intitule_complet"]
    # Provenance : un produit dédupliqué peut venir de plusieurs sous-salons ou d'une
    # édition ancienne, le lecteur métier doit pouvoir situer la ligne.
    provenance = ["salon_nom", "derniere_edition", "nb_editions"]
    nomenclature_detail = [
        "nomenclature_sous_famille", "nomenclature_sous_sous_famille",
        "nomenclature_type_produit", "nomenclature_produit", "nomenclature_declinaison",
    ]
    known = set(front) | set(provenance) | set(nomenclature_detail) | {"verdict"}
    rest = [c for c in df.columns if c not in known]  # détail par modèle, catégories source, etc.

    ordered = [c for c in front if c in df.columns]
    if "verdict" in df.columns:
        ordered.append("verdict")
    ordered += [c for c in provenance if c in df.columns]
    ordered += [c for c in nomenclature_detail if c in df.columns]
    ordered += rest

    rename = {
        "produit": "Produit",
        confidence_col: "Confiance",
        code_col: "Code marketing",
        "nomenclature_intitule_complet": "Nomenclature (intitulé complet)",
        "verdict": "Détail du verdict",
        "salon_nom": "Salon d'origine",
        "derniere_edition": "Dernière édition",
        "nb_editions": "Nb d'éditions",
        "nomenclature_sous_famille": "Nomenclature - sous-famille",
        "nomenclature_sous_sous_famille": "Nomenclature - sous-sous-famille",
        "nomenclature_type_produit": "Nomenclature - type de produit",
        "nomenclature_produit": "Nomenclature - produit",
        "nomenclature_declinaison": "Nomenclature - déclinaison",
        "article_custom_categorie": "Catégorie comptable (source lake)",
        "famille_analytique_libelle": "Famille analytique (source lake)",
    }
    return df[ordered].rename(columns=rename)


# --- Mode multi-modèles : consensus --------------------------------------------------


def run_matching_multi(
    products: pd.DataFrame,
    nomen: pd.DataFrame,
    clients: dict[str, "MistralClient"],
    batch_size: int,
    concurrency: int,
    output: Path | None = None,
) -> pd.DataFrame:
    """Lance le matching une fois par modèle (en parallèle entre modèles, chacun déjà
    parallélisé en interne par lots) puis fusionne en un verdict de consensus.

    Règle de consensus (généralisée à N modèles, pensée pour 2) :
      - tous les modèles qui proposent un code proposent le MÊME code (au moins un en
        propose) -> confiance_finale = haute, c'est le code retenu ;
      - tous les modèles disent non-vas -> confiance_finale = non-vas (confirmé) ;
      - une partie propose un code (tous d'accord entre eux), l'autre partie dit
        non-vas -> confiance_finale = moyenne, signal partiel ;
      - au moins deux modèles proposent des codes DIFFÉRENTS -> confiance_finale =
        basse, désaccord réel, les deux codes sont listés pour arbitrage humain.
    """
    # Un modèle = un run déjà parallélisé en interne (ses propres lots, `concurrency`
    # requêtes à la fois). Les modèles eux-mêmes tournent aussi en parallèle entre eux
    # (thread pool imbriqué) : chaque modèle a son propre budget de connexions
    # concurrentes, donc lancer 2 modèles ne fait QUE doubler le total de requêtes
    # simultanées (2 x `concurrency`), pas les faire attendre l'un l'autre.
    per_model: dict[str, pd.DataFrame] = {}

    def run_one(name: str, client: "MistralClient") -> pd.DataFrame:
        log.info("=== Modèle %s (démarré) ===", name)
        ckpt = checkpoint_path_for(output, name) if output is not None else None
        taille = batch_size_for(name, batch_size)
        res = run_matching(
            products, nomen, client, taille, concurrency_for(name, concurrency),
            checkpoint_path=ckpt, label=name,
        )
        log.info("=== Modèle %s (terminé) ===", name)
        return res.set_index("produit")[["code_marketing_propose", "confiance", "justification"]]

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(clients)) as pool:
        futures = {pool.submit(run_one, name, client): name for name, client in clients.items()}
        for f in concurrent.futures.as_completed(futures):
            per_model[futures[f]] = f.result()

    model_names = list(clients.keys())
    merged = products.set_index("produit").copy()
    for name in model_names:
        for col in ["code_marketing_propose", "confiance", "justification"]:
            merged[f"{col}__{name}"] = per_model[name][col]
    merged = merged.reset_index()

    def consensus_row(row: pd.Series) -> pd.Series:
        codes = {}
        votants = []
        for name in model_names:
            # confiance vide = le modèle n'a jamais répondu (lot en échec, produit oublié).
            # C'est une abstention, pas un vote "non-vas" : sinon un incident réseau
            # dégrade un consensus complet en consensus partiel sans laisser de trace.
            if pd.isna(row.get(f"confiance__{name}")):
                continue
            votants.append(name)
            c = row.get(f"code_marketing_propose__{name}")
            if isinstance(c, str) and c.strip():
                codes[name] = c.strip()
        distinct = sorted(set(codes.values()))
        n_attendus = len(model_names)
        n_votants = len(votants)
        n_proposed = len(codes)
        # Un modèle absent ne peut pas confirmer : un avis unique reste un avis unique,
        # jamais un consensus, même s'il est le seul vote exprimé.
        incomplet = f" [SEUL {n_votants}/{n_attendus} modèle a répondu]" if n_votants < n_attendus else ""

        if n_votants == 0:
            return pd.Series({
                "code_marketing_final": None,
                "confiance_finale": "a_retraiter",
                "verdict": "aucun modèle n'a répondu (échec technique, à relancer)",
            })
        if n_proposed == 0:
            return pd.Series({
                "code_marketing_final": None,
                "confiance_finale": "non-vas",
                "verdict": f"consensus_non_vas ({n_votants}/{n_votants} modèles){incomplet}",
            })
        if len(distinct) == 1:
            if n_proposed == n_votants and not incomplet:
                verdict = f"consensus_complet ({n_proposed}/{n_attendus} modèles)"
                confiance = "haute"
            elif incomplet:
                verdict = f"avis unique, non confirmé{incomplet}"
                confiance = "moyenne"
            else:
                verdict = f"consensus_partiel ({n_proposed}/{n_votants} modèles proposent, reste non-vas)"
                confiance = "moyenne"
            return pd.Series({
                "code_marketing_final": distinct[0],
                "confiance_finale": confiance,
                "verdict": verdict,
            })
        return pd.Series({
            "code_marketing_final": None,
            "confiance_finale": "basse",
            "verdict": f"desaccord : {', '.join(f'{n}={c}' for n, c in codes.items())}{incomplet}",
        })

    consensus = merged.apply(consensus_row, axis=1)
    merged = pd.concat([merged, consensus], axis=1)
    merged.attrs["model_names"] = model_names
    return merged


def arbitrate(
    merged: pd.DataFrame,
    nomen: pd.DataFrame,
    client: "MistralClient",
    batch_size: int,
    concurrency: int,
    output: Path | None = None,
) -> pd.DataFrame:
    """Troisième avis, uniquement sur les produits où les deux premiers modèles divergent.

    L'arbitrage est GROUPÉ : on attend d'avoir la liste complète des conflits, puis on
    l'envoie en lots pleins. Arbitrer au fil de l'eau enverrait des lots d'un seul produit,
    or un appel coûte pareil qu'il porte 1 ou 50 produits, et l'arbitre est justement le
    modèle le plus bridé (4 appels/minute).
    """
    model_names = merged.attrs.get("model_names", [])
    a_trancher = merged["confiance_finale"].isin(["moyenne", "basse"])
    n = int(a_trancher.sum())
    if not n:
        log.info("Arbitrage : aucun conflit à trancher.")
        return merged

    log.info(
        "=== Arbitrage par %s : %d conflit(s) sur %d produits, en %d lot(s) ===",
        client.model, n, len(merged), -(-n // batch_size_for(client.model, batch_size)),
    )
    sujets = merged.loc[a_trancher, [c for c in ("produit", "article_custom_categorie",
                                                 "famille_analytique_libelle")
                                     if c in merged.columns]].reset_index(drop=True)
    ckpt = checkpoint_path_for(output, f"arbitre-{client.model}") if output is not None else None
    verdicts = run_matching(
        sujets, nomen, client, batch_size_for(client.model, batch_size),
        concurrency_for(client.model, concurrency),
        checkpoint_path=ckpt, label=f"arbitre:{client.model}",
    ).set_index("produit")

    col_code = f"code_marketing_propose__{client.model}"
    col_conf = f"confiance__{client.model}"
    merged[col_code] = merged["produit"].map(verdicts["code_marketing_propose"])
    merged[col_conf] = merged["produit"].map(verdicts["confiance"])
    merged[f"justification__{client.model}"] = merged["produit"].map(verdicts["justification"])

    def tranche(row: pd.Series) -> pd.Series:
        if row["confiance_finale"] not in ("moyenne", "basse"):
            return pd.Series({
                "code_marketing_final": row["code_marketing_final"],
                "confiance_finale": row["confiance_finale"],
                "verdict": row["verdict"],
            })
        votes = []
        for name in [*model_names, client.model]:
            c = row.get(f"code_marketing_propose__{name}")
            if pd.isna(row.get(f"confiance__{name}")):
                continue  # abstention : le modèle n'a pas répondu
            votes.append(c.strip() if isinstance(c, str) and c.strip() else None)
        if not votes:
            return pd.Series({
                "code_marketing_final": None,
                "confiance_finale": "a_retraiter",
                "verdict": "aucun modèle n'a répondu (échec technique, à relancer)",
            })
        compte = collections.Counter(votes)
        gagnant, n_voix = compte.most_common(1)[0]
        if n_voix < 2:
            return pd.Series({
                "code_marketing_final": None,
                "confiance_finale": "basse",
                "verdict": f"arbitrage non concluant : {len(compte)} avis distincts sur {len(votes)}",
            })
        if gagnant is None:
            return pd.Series({
                "code_marketing_final": None,
                "confiance_finale": "non-vas",
                "verdict": f"arbitré : majorité non-VAS ({n_voix}/{len(votes)})",
            })
        return pd.Series({
            "code_marketing_final": gagnant,
            "confiance_finale": "haute" if n_voix == len(votes) else "moyenne",
            "verdict": f"arbitré : majorité {n_voix}/{len(votes)} pour {gagnant}",
        })

    tranches = merged.apply(tranche, axis=1)
    for col in ("code_marketing_final", "confiance_finale", "verdict"):
        merged[col] = tranches[col]
    log.info("Après arbitrage : %s", merged["confiance_finale"].value_counts().to_dict())
    return merged


# --- CLI ---------------------------------------------------------------------------------


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = p.add_mutually_exclusive_group(required=True)
    src.add_argument("--input", nargs="+", help="CSV brut (ou plusieurs / glob), format raw/articles.csv")
    src.add_argument("--datalake", action="store_true", help="Requête directe dwh.mvp_ai_vas_produit (nécessite DATALAKE_SQL_*)")
    p.add_argument("--brand", default=None, help="Filtre marque, LIKE large sur le libellé de session. Facultatif si --session-code-prefix est fourni (qui est plus fiable : le libellé peut changer d'une édition à l'autre)")
    p.add_argument("--session", default=None, help="Restreindre à une seule édition exacte (ex. 'Wine Paris 2027'), au lieu de tout l'historique de la marque")
    p.add_argument(
        "--exclude-families", default=None,
        help="Familles analytiques à exclure, séparées par « ; » (défaut : surfaces, "
             "billetterie visiteur, charges obligatoires, indemnités, subventions). Chaîne "
             "vide = aucune exclusion.",
    )
    p.add_argument(
        "--exclude-klipso-families", default=None,
        help="Familles Klipso (colonne famille) à exclure, séparées par « ; » (défaut : eau/"
             "électricité/air, image/son/téléphonie, supports et élingues, décoration "
             "florale, matériel de dégustation). Chaîne vide = aucune exclusion.",
    )
    p.add_argument(
        "--keep-unidentified-j2c", action="store_true",
        help="Garder les libellés J2C qui n'indiquent que la zone de facturation "
             "(« Prestations J2C France », « J2C - Ventes UE »), écartés par défaut.",
    )
    p.add_argument("--exclude-editions", default=None, help="Regex appliquée au libellé de session pour exclure des faux positifs (ex. 'WBWE|GOURMET FOOD')")
    p.add_argument("--session-code-prefix", default=None, help="Filtre sur le préfixe de session_code_analytique (ex. 'AECOONE'), plus fiable qu'un regex sur un libellé qui dérive dans le temps ; requiert --datalake")
    p.add_argument("--rps", type=float, default=None, help=f"Requêtes/seconde autorisées, tous modèles confondus (défaut: {DEFAULT_RPS}, sauf modèles connus de MODEL_RPS)")
    p.add_argument("--tiebreak-model", default=None, help="Modèle arbitre, interrogé UNIQUEMENT sur les produits où les modèles de --models divergent, et en lots groupés à la fin (ex. zai-glm-5-2)")
    p.add_argument("--nomenclature", type=Path, default=DEFAULT_NOMENCLATURE, help="CSV nomenclature VAS de référence")
    p.add_argument("--env-file", type=Path, default=DEFAULT_ENV_FILE, help="Fichier .env à charger pour MISTRAL_API_KEY (et DATALAKE_SQL_* si --datalake)")
    p.add_argument("--model", default=None, help="Modèle Mistral unique (défaut: MISTRAL_MODEL de l'env, sinon mistral-large-latest)")
    p.add_argument("--models", default=None, help="Mode consensus : liste de modèles séparés par des virgules (ex. 'mistral-large-latest,zai-glm-5-2'), prioritaire sur --model")
    p.add_argument("--batch-size", type=int, default=None, help=f"Produits par appel, tous modèles confondus. Par défaut {DEFAULT_BATCH_SIZE}, sauf modèles connus de MODEL_BATCH_SIZE (un modèle qui rend un JSON incomplet sur de gros lots a besoin de lots plus petits)")
    p.add_argument("--concurrency", type=int, default=3, help="Appels Mistral en parallèle (défaut 3)")
    p.add_argument("--limit", type=int, default=None, help="Ne traiter que les N premiers produits (test avant run complet)")
    p.add_argument("--output", type=Path, default=Path("code_marketing_predictions.csv"), help="CSV de sortie")
    p.add_argument("--xlsx", action="store_true", help="Exporter aussi un .xlsx à côté du CSV")
    p.add_argument(
        "--checkpoint-dir", type=Path, default=None,
        help=f"Dossier des checkpoints (défaut : {CHECKPOINT_DIR.name}/ à côté du script). "
             "Ne jamais le mettre dans /tmp : vidé au redémarrage de la VM.",
    )
    p.add_argument("--fresh", action="store_true", help="Ignorer et supprimer tout checkpoint existant pour ce --output (repart de zéro au lieu de reprendre)")
    p.add_argument("-v", "--verbose", action="store_true")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    logging.basicConfig(level=logging.DEBUG if args.verbose else logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    env = {}
    if args.env_file.is_file() and dotenv_values is not None:
        env = dotenv_values(args.env_file)
        for k, v in env.items():
            os.environ.setdefault(k, v or "")
    elif not args.env_file.is_file():
        log.warning("Fichier env introuvable : %s (les variables doivent déjà être dans l'environnement)", args.env_file)

    api_key = os.environ.get("MISTRAL_API_KEY")
    if not api_key:
        raise SystemExit("MISTRAL_API_KEY manquant (ni dans l'environnement, ni dans --env-file).")
    base_url = os.environ.get("MISTRAL_API_BASE_URL", DEFAULT_API_BASE_URL)

    if args.datalake:
        raw = load_from_datalake(args.brand, args.session_code_prefix)
    else:
        raw = load_from_csv(args.input)

    products = select_products_to_treat(
        raw, args.brand, args.exclude_editions, args.limit, args.session, args.session_code_prefix,
        exclude_families=(
            DEFAULT_EXCLUDED_FAMILIES if args.exclude_families is None
            else tuple(f.strip() for f in args.exclude_families.split(";") if f.strip())
        ),
        exclude_klipso_families=(
            DEFAULT_EXCLUDED_KLIPSO_FAMILIES if args.exclude_klipso_families is None
            else tuple(f.strip() for f in args.exclude_klipso_families.split(";") if f.strip())
        ),
        exclude_unidentified_j2c=not args.keep_unidentified_j2c,
    )
    if products.empty:
        log.info("Rien à traiter (tous les produits ont déjà un code_marketing, ou filtre trop restrictif).")
        return 0

    nomen = load_nomenclature(args.nomenclature)

    if args.models:
        model_names = [m.strip() for m in args.models.split(",") if m.strip()]
    else:
        model_names = [args.model or os.environ.get("MISTRAL_MODEL") or DEFAULT_MODEL]

    global CHECKPOINT_DIR
    if args.checkpoint_dir is not None:
        CHECKPOINT_DIR = args.checkpoint_dir.resolve()
    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
    for label, path in (("--output", args.output), ("dossier des checkpoints", CHECKPOINT_DIR)):
        if str(path.resolve()).startswith("/tmp/"):
            log.warning("%s sous /tmp (%s) : vidé au redémarrage de la machine.", label, path)
    log.info("Checkpoints : %s", CHECKPOINT_DIR)

    if args.fresh:
        for name in model_names:
            ckpt = checkpoint_path_for(args.output, name)
            if ckpt.is_file():
                ckpt.unlink()
                log.info("--fresh : checkpoint supprimé (%s)", ckpt.name)

    def make_client(name: str) -> MistralClient:
        nominal = args.rps if args.rps else MODEL_RPS.get(name, DEFAULT_RPS)
        rps = nominal * RPS_SAFETY
        log.info(
            "[%s] débit plafonné à %.3f req/s (%.1f appels/min, soit %.0f %% de la limite %.2f)",
            name, rps, rps * 60, RPS_SAFETY * 100, nominal,
        )
        return MistralClient(
            api_key=api_key, model=name, base_url=base_url, limiter=RateLimiter(rps)
        )

    if args.models:
        clients = {name: make_client(name) for name in model_names}
        log.info("Mode consensus : %s — %d produits à classer", ", ".join(model_names), len(products))
        result = run_matching_multi(products, nomen, clients, args.batch_size, args.concurrency, output=args.output)
        if args.tiebreak_model:
            result = arbitrate(
                result, nomen, make_client(args.tiebreak_model),
                args.batch_size, args.concurrency, output=args.output,
            )
        result = enrich_with_nomenclature_labels(result, nomen, code_col="code_marketing_final")
        counts = result["confiance_finale"].value_counts()
        result = finalize_for_business(result, code_col="code_marketing_final", confidence_col="confiance_finale")
    else:
        model = model_names[0]
        client = make_client(model)
        log.info("Modèle : %s — %d produits à classer", model, len(products))
        ckpt = checkpoint_path_for(args.output, model)
        result = run_matching(
            products, nomen, client, batch_size_for(model, args.batch_size),
            concurrency_for(model, args.concurrency), checkpoint_path=ckpt,
        )
        result = enrich_with_nomenclature_labels(result, nomen)
        counts = result["confiance"].fillna("non-vas").value_counts()
        result = finalize_for_business(result, code_col="code_marketing_propose", confidence_col="confiance")

    log.info("Répartition confiance : %s", counts.to_dict())

    result.to_csv(args.output, index=False)
    log.info("Écrit : %s", args.output)
    if args.xlsx:
        xlsx_path = args.output.with_suffix(".xlsx")
        result.to_excel(xlsx_path, index=False, sheet_name="code_marketing")
        log.info("Écrit : %s", xlsx_path)

    return 0


if __name__ == "__main__":
    sys.exit(main())
