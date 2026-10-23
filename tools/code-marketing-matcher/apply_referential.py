"""Re-anchor already-produced code_marketing proposals on the datalake referential.

The 3-model pipeline infers a code from the VAS nomenclature alone. The datalake also
holds ~2400 product labels that Comexposium itself has coded since 2024: that is ground
truth, not an inference, and it disagrees with the pipeline on roughly a third of the
labels it covers.

This script is a POST-PROCESSING pass over existing result files. It never re-runs the
3-model pipeline, so regenerating every salon costs no large/medium/GLM call at all.

Two layers:
  1. Lexical (free, deterministic). rapidfuzz against the coded dictionary. An identical
     label mapping to a single code is authoritative and overrides the pipeline.
  2. Semantic (cheap). A small model matches the remaining VAS labels against the whole
     dictionary, catching rewordings no string distance can reach ("Additional exhibitor
     pass" -> "Badge exposant supplémentaire"). Its opinion never silently overrides a
     code the pipeline already produced: it either confirms it, fills a gap, or raises a
     disagreement for human review.

Blind spot, stated on purpose: a product the pipeline called non-VAS and that has no
lexical match is not sent to layer 2, because that would mean paying for the whole
catalogue to find a handful of products.
"""

from __future__ import annotations

import argparse
import glob as globlib
import json
import logging
import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from typing import Any

import pandas as pd
import requests
from rapidfuzz import fuzz, process

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from match_code_marketing import (  # noqa: E402
    DEFAULT_ENV_FILE,
    DEFAULT_NOMENCLATURE,
    ODBC_DRIVER,
    enrich_with_nomenclature_labels,
    load_nomenclature,
    strip_accents,
)

log = logging.getLogger("apply-referential")

SMALL_MODEL = "mistral-small-latest"
SEMANTIC_BATCH = 25

# An identical label is ground truth. A close label still needs the model to confirm the
# products are the same, because one token can change the offer ("Badges exposants" vs
# "Badges visiteurs").
EXACT_SCORE = 100
NEAR_SCORE = 90

# A referential label that is a strict prefix of the product label is the same product
# with a suffix bolted on ("Soirée de gala - Individuel" vs "Soirée de gala - Individuel
# - Lundi 18/09/2023"). Treated as data, like an identical label. The two guards keep it
# from swallowing a genuinely different product: the prefix must carry at least three
# tokens and account for most of the label.
PREFIX_MIN_TOKENS = 3
PREFIX_MIN_COVERAGE = 0.5


# --- Normalisation --------------------------------------------------------------------


def normalize(label: Any) -> str:
    """Same normalization on both sides: case, accents, punctuation, and the edition year
    that Comexposium appends to otherwise identical labels."""
    text = re.sub(r"[^a-z0-9]+", " ", strip_accents(str(label)).lower())
    text = re.sub(r"\b(19|20)\d{2}\b", " ", text)
    return re.sub(r"\s+", " ", text).strip()


# --- Dictionnaire des produits déjà codés ---------------------------------------------


def load_coded_dictionary(env_file: Path | None, cache: Path) -> pd.DataFrame:
    """Every label of `dwh.mvp_ai_vas_produit` that already carries a code_marketing."""
    if cache.exists():
        log.info("Dictionnaire codé lu depuis le cache %s", cache)
        return pd.read_csv(cache)

    import pyodbc  # lazy: only needed when the cache is cold

    if env_file:
        from dotenv import load_dotenv

        load_dotenv(env_file)

    def to_odbc_bool(value: str) -> str:
        return "yes" if str(value).strip().lower() in ("true", "yes", "1") else "no"

    missing = [
        k for k in ("DATALAKE_SQL_SERVER", "DATALAKE_SQL_DATABASE",
                    "DATALAKE_SQL_USER", "DATALAKE_SQL_PASSWORD")
        if not os.environ.get(k)
    ]
    if missing:
        raise SystemExit(f"Variables datalake manquantes : {', '.join(missing)}")

    conn = pyodbc.connect(
        f"DRIVER={{{ODBC_DRIVER}}};SERVER={os.environ['DATALAKE_SQL_SERVER']};"
        f"DATABASE={os.environ['DATALAKE_SQL_DATABASE']};UID={os.environ['DATALAKE_SQL_USER']};"
        f"PWD={os.environ['DATALAKE_SQL_PASSWORD']};"
        f"Encrypt={to_odbc_bool(os.environ.get('DATALAKE_SQL_ENCRYPT', 'true'))};"
        f"TrustServerCertificate="
        f"{to_odbc_bool(os.environ.get('DATALAKE_SQL_TRUST_SERVER_CERTIFICATE', 'false'))};"
    )
    df = pd.read_sql(
        "SELECT article_nom_kli, article_nom, code_marketing, salon_nom "
        "FROM dwh.mvp_ai_vas_produit "
        "WHERE code_marketing IS NOT NULL AND LTRIM(RTRIM(code_marketing)) <> ''",
        conn,
    )
    kli, nom = df["article_nom_kli"], df["article_nom"]
    df["libelle"] = kli.where(kli.notna() & (kli.astype(str).str.strip() != ""), nom)
    df = df[df["libelle"].notna()].copy()
    df["libelle"] = df["libelle"].astype(str).str.strip()
    out = (
        df.groupby(["libelle", "code_marketing"])
        .agg(salon=("salon_nom", lambda s: s.dropna().mode().iloc[0] if s.notna().any() else ""),
             occurrences=("libelle", "size"))
        .reset_index()
    )
    cache.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(cache, index=False)
    log.info("Dictionnaire codé : %d libellés, %d couples libellé/code (cache %s)",
             out["libelle"].nunique(), len(out), cache)
    return out


def merge_extra_referential(coded: pd.DataFrame, paths: list[Path]) -> pd.DataFrame:
    """Add business-validated label/code pairs (e.g. a salon's own coding table) on top
    of the lake dictionary. They win: any lake entry with the same normalized label is
    dropped, so a typo in Klipso cannot override what the business wrote."""
    if not paths:
        return coded
    extra = []
    for path in paths:
        df = pd.read_csv(path)
        missing = {"libelle", "code_marketing"} - set(df.columns)
        if missing:
            raise SystemExit(f"{path} : colonnes manquantes {sorted(missing)}")
        df = df[df["libelle"].notna() & df["code_marketing"].notna()].copy()
        df["libelle"] = df["libelle"].astype(str).str.strip()
        df["code_marketing"] = df["code_marketing"].astype(str).str.strip()
        if "salon" not in df.columns:
            df["salon"] = path.stem
        df["occurrences"] = 1
        extra.append(df[["libelle", "code_marketing", "salon", "occurrences"]])
        log.info("Référentiel prioritaire %s : %d libellés", path, len(df))
    extra_df = pd.concat(extra, ignore_index=True).drop_duplicates(["libelle", "code_marketing"])
    keys = set(extra_df["libelle"].map(normalize))
    overridden = coded["libelle"].map(normalize).isin(keys)
    log.info("Référentiel prioritaire : %d entrée(s) du lake remplacée(s)", int(overridden.sum()))
    return pd.concat([coded[~overridden], extra_df], ignore_index=True)


def build_index(
    coded: pd.DataFrame,
) -> tuple[dict[str, set[str]], dict[str, str], list[str], dict[str, str]]:
    """normalized label -> codes, normalized label -> readable label, pool, code -> label."""
    codes: dict[str, set[str]] = {}
    display: dict[str, str] = {}
    by_code: dict[str, str] = {}
    for label, code in zip(coded["libelle"], coded["code_marketing"]):
        key = normalize(label)
        if not key:
            continue
        code = str(code).strip()
        codes.setdefault(key, set()).add(code)
        display.setdefault(key, str(label))
        by_code.setdefault(code, str(label))
    return codes, display, list(codes), by_code


# --- Couche 1 : rapprochement lexical -------------------------------------------------


def longest_prefix_match(key: str, ref_set: set[str]) -> str | None:
    """Longest referential label that is a leading token sequence of `key`."""
    tokens = key.split()
    for size in range(len(tokens) - 1, PREFIX_MIN_TOKENS - 1, -1):
        if size / len(tokens) < PREFIX_MIN_COVERAGE:
            break
        candidate = " ".join(tokens[:size])
        if candidate in ref_set:
            return candidate
    return None


def lexical_match(labels: pd.Series, pool: list[str]) -> pd.DataFrame:
    """One fuzzy lookup per DISTINCT normalized label, then broadcast to the rows."""
    keys = labels.map(normalize)
    unique = [k for k in keys.unique() if k]
    log.info("Rapprochement lexical sur %d libellés distincts contre %d libellés codés",
             len(unique), len(pool))
    ref_set = set(pool)
    best: dict[str, tuple[str, float]] = {}
    prefixes = 0
    for key in unique:
        prefix = longest_prefix_match(key, ref_set)
        if prefix:
            best[key] = (prefix, float(EXACT_SCORE))
            prefixes += 1
            continue
        hit = process.extractOne(key, pool, scorer=fuzz.token_sort_ratio, score_cutoff=NEAR_SCORE)
        if hit:
            best[key] = (hit[0], hit[1])
    log.info("  %d correspondances dont %d par préfixe", len(best), prefixes)
    # Empty string rather than None for the misses: depending on the pandas version a
    # missing value in a string column is NaN or pd.NA, and neither is reliably falsy
    # (NaN is truthy, pd.NA raises). Testing emptiness on a real str removes the trap.
    return pd.DataFrame({
        "key": keys,
        "ref_key": [best.get(k, ("", 0.0))[0] for k in keys],
        "score": [float(best.get(k, ("", 0.0))[1]) for k in keys],
    }, index=labels.index)


# --- Couche 2 : rapprochement sémantique ----------------------------------------------

SEMANTIC_SYSTEM = """Tu reçois un CATALOGUE DE REFERENCE : des produits VAS réellement \
vendus par Comexposium, chacun avec son code marketing officiel. Puis une liste de \
libellés de produits ANCIENS, non codés, issus des mêmes salons sur des éditions \
antérieures.

Pour chaque libellé ancien, dis s'il désigne LE MEME produit commercial qu'une entrée du \
catalogue, même si le libellé a été reformulé, traduit, abrégé, ou complété avec une \
année ou une mention marketing. Ce n'est PAS un exercice de ressemblance de chaînes : \
juge le produit désigné.

Si aucune entrée du catalogue ne désigne le même produit, réponds null. Ne devine pas : \
mieux vaut null qu'un rapprochement approximatif.

CATALOGUE DE REFERENCE :
{dictionary}

Réponds UNIQUEMENT en JSON : {{"results":[{{"id":<int>,"code":"<code ou null>",\
"libelle_ref":"<libellé du catalogue ou null>","confiance":"haute|moyenne|basse"}}]}}"""


class SmallMatcher:
    """Thin client for the semantic layer. Sequential on purpose: a couple of hundred
    calls at most, and the shared dictionary prompt is what Mistral caches between them."""

    def __init__(self, api_key: str, base_url: str, model: str, dictionary_text: str,
                 valid_codes: set[str]) -> None:
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.system = SEMANTIC_SYSTEM.format(dictionary=dictionary_text)
        self.valid_codes = valid_codes
        self.calls = 0
        self.prompt_tokens = 0
        self.cached_tokens = 0
        self.completion_tokens = 0

    def match(self, items: list[tuple[int, str]]) -> dict[int, dict]:
        user = "\n".join(f"{i}. {label}" for i, label in items)
        payload = {
            "model": self.model,
            "temperature": 0,
            "max_tokens": 8000,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": self.system},
                {"role": "user", "content": user},
            ],
        }
        for attempt in range(5):
            try:
                resp = requests.post(f"{self.base_url}/chat/completions",
                                     headers={"Authorization": f"Bearer {self.api_key}"},
                                     json=payload, timeout=300)
            except requests.RequestException as exc:
                log.warning("Erreur réseau (%s), nouvelle tentative", exc)
                time.sleep(5 * (attempt + 1))
                continue
            if resp.status_code == 429:
                wait = float(resp.headers.get("Retry-After", 10 * (attempt + 1)))
                log.warning("429, attente %.0fs", wait)
                time.sleep(wait)
                continue
            if resp.status_code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            resp.raise_for_status()
            body = resp.json()
            usage = body.get("usage", {})
            self.calls += 1
            self.prompt_tokens += usage.get("prompt_tokens", 0) or 0
            self.completion_tokens += usage.get("completion_tokens", 0) or 0
            details = usage.get("prompt_tokens_details") or {}
            self.cached_tokens += details.get("cached_tokens", 0) or 0
            try:
                results = json.loads(body["choices"][0]["message"]["content"])["results"]
            except (KeyError, ValueError, TypeError) as exc:
                log.warning("Réponse illisible (%s), lot abandonné", exc)
                return {}
            out: dict[int, dict] = {}
            for item in results:
                if not isinstance(item, dict):
                    continue
                code = item.get("code")
                # The contract is a single string; a list or an unknown code is dropped
                # rather than propagated (this exact case once killed a whole salon).
                if not isinstance(code, str) or code not in self.valid_codes:
                    continue
                try:
                    idx = int(item.get("id"))
                except (TypeError, ValueError):
                    continue
                out[idx] = {"code": code,
                            "libelle_ref": item.get("libelle_ref"),
                            "confiance": item.get("confiance")}
            return out
        log.error("Lot abandonné après 5 tentatives")
        return {}


# --- Arbitrage ------------------------------------------------------------------------

ORIGIN_PIPE = "pipe 3 modèles"
ORIGIN_EXACT = "référentiel (libellé identique)"
ORIGIN_NEAR = "référentiel (libellé proche, confirmé)"
ORIGIN_SEMANTIC = "référentiel (rapprochement sémantique)"
ORIGIN_CONFIRMED = "pipe confirmé par le référentiel"
ORIGIN_CONFLICT = "désaccord avec le référentiel, à vérifier"
ORIGIN_UNCONFIRMED = "rapprochement non confirmé, à vérifier"

# Where the code comes from, spelled out for the business reader. A code taken from the
# referential is not "the models agreed", it is "Comexposium already sells this product
# under this code": a different kind of guarantee, so it gets its own level rather than
# being folded into "haute".
SOURCE_REF = "Référentiel Comexposium"
SOURCE_REF_AI = "Référentiel, rapproché par IA"
SOURCE_AI = "IA (consensus de modèles)"
SOURCE_AI_CONTESTED = "IA, contredite par le référentiel"

CONFIDENCE_CERTAIN = "certaine"
CONFIDENCE_REVIEW = "à vérifier"

# origin -> (source, confidence override or None to keep the pipeline's own)
SOURCE_BY_ORIGIN = {
    ORIGIN_EXACT: (SOURCE_REF, CONFIDENCE_CERTAIN),
    ORIGIN_CONFIRMED: (SOURCE_REF, CONFIDENCE_CERTAIN),
    ORIGIN_NEAR: (SOURCE_REF_AI, "haute"),
    ORIGIN_SEMANTIC: (SOURCE_REF_AI, "haute"),
    ORIGIN_CONFLICT: (SOURCE_AI_CONTESTED, CONFIDENCE_REVIEW),
    ORIGIN_UNCONFIRMED: (SOURCE_AI, None),
    ORIGIN_PIPE: (SOURCE_AI, None),
}


def arbitrate_row(pipe_code: str | None, ref_code: str | None, origin_kind: str,
                  ref_confidence: str | None) -> tuple[str | None, str, str]:
    """Returns (final code, confidence, origin).

    The referential wins outright only on an identical label, which is data rather than
    an opinion. Everywhere else it confirms, fills a gap, or flags a disagreement.
    """
    if not ref_code:
        return pipe_code, "", ORIGIN_PIPE

    if origin_kind == "near_unconfirmed":
        return pipe_code, "", ORIGIN_UNCONFIRMED

    if origin_kind == "exact":
        if pipe_code == ref_code:
            return ref_code, "haute", ORIGIN_CONFIRMED
        return ref_code, "haute", ORIGIN_EXACT

    if pipe_code == ref_code:
        return ref_code, "haute", ORIGIN_CONFIRMED

    if not pipe_code:
        # The pipeline found nothing; the referential proves the product is sold as VAS.
        origin = ORIGIN_NEAR if origin_kind == "near" else ORIGIN_SEMANTIC
        return ref_code, (ref_confidence or "moyenne"), origin

    # Both sides propose a code and they differ: keep the 3-model verdict, surface the
    # conflict. A single small model does not get to overturn a consensus silently.
    return pipe_code, "", ORIGIN_CONFLICT


# --- Pipeline principal ---------------------------------------------------------------


def process_file(path: Path, codes_index: dict[str, set[str]], display: dict[str, str],
                 pool: list[str], by_code: dict[str, str], matcher: SmallMatcher | None,
                 nomen: pd.DataFrame, out_dir: Path, write_xlsx: bool) -> dict[str, Any]:
    df = pd.read_csv(path)
    salon = path.stem
    before_code = df["Code marketing"].where(df["Code marketing"].notna(), None)
    lex = lexical_match(df["Produit"], pool)

    ref_code: list[str | None] = [None] * len(df)
    ref_label: list[str | None] = [None] * len(df)
    ref_score: list[Any] = [None] * len(df)
    kind: list[str] = [""] * len(df)
    ref_conf: list[str | None] = [None] * len(df)

    ambiguous = 0
    for pos, (_, row) in enumerate(lex.iterrows()):
        key = row["ref_key"]
        if not isinstance(key, str) or not key:
            continue
        candidates = codes_index.get(key, set())
        if len(candidates) != 1:
            # Several codes behind one label: no automatic decision.
            ambiguous += 1
            continue
        ref_code[pos] = next(iter(candidates))
        ref_label[pos] = display.get(key)
        ref_score[pos] = row["score"]
        kind[pos] = "exact" if row["score"] >= EXACT_SCORE else "near"

    # Layer 2 covers two populations:
    #   - every NEAR match (90..99), which must be confirmed before it can change a code;
    #   - VAS rows the lexical layer could not anchor at all.
    # Exact matches are data, not opinion, so they bypass the model entirely.
    is_vas = df["VAS ?"].astype(str).str.strip().str.lower() == "oui"
    to_confirm = [pos for pos in range(len(df)) if kind[pos] == "near"]
    to_anchor = [pos for pos in range(len(df)) if ref_code[pos] is None and is_vas.iloc[pos]]
    dropped_near = 0

    if matcher is None:
        # Without the model, an unconfirmed near match stays informational only.
        for pos in to_confirm:
            kind[pos] = "near_unconfirmed"
    elif to_confirm or to_anchor:
        targets = sorted(set(to_confirm) | set(to_anchor))
        labels = [(pos, str(df["Produit"].iloc[pos])) for pos in targets]
        log.info("[%s] couche sémantique : %d libellés (%d à confirmer, %d à ancrer), "
                 "%d appels", salon, len(labels), len(to_confirm), len(to_anchor),
                 (len(labels) + SEMANTIC_BATCH - 1) // SEMANTIC_BATCH)
        for start in range(0, len(labels), SEMANTIC_BATCH):
            chunk = labels[start:start + SEMANTIC_BATCH]
            answers = matcher.match(chunk)
            for pos, _ in chunk:
                got = answers.get(pos)
                if kind[pos] == "near":
                    # Confirmed only if the model lands on the same code as the lexical hit.
                    if got and got["code"] == ref_code[pos]:
                        ref_conf[pos] = got.get("confiance")
                        continue
                    dropped_near += 1
                    ref_code[pos] = ref_label[pos] = ref_score[pos] = None
                    kind[pos] = ""
                    if not got:
                        continue
                if not got:
                    continue
                ref_code[pos] = got["code"]
                # The model echoes a label freely, sometimes a paraphrase. Show the real
                # dictionary label for the code it picked, so the reader can check it.
                ref_label[pos] = by_code.get(got["code"], got.get("libelle_ref"))
                ref_score[pos] = "sémantique"
                ref_conf[pos] = got.get("confiance")
                kind[pos] = "semantic"

    finals, confidences, origins = [], [], []
    for pos in range(len(df)):
        pipe_code = before_code.iloc[pos]
        pipe_code = pipe_code if isinstance(pipe_code, str) and pipe_code.strip() else None
        code, conf, origin = arbitrate_row(pipe_code, ref_code[pos], kind[pos], ref_conf[pos])
        finals.append(code)
        confidences.append(conf or df["Confiance"].iloc[pos])
        origins.append(origin)

    df["Code marketing"] = finals
    df["VAS ?"] = ["Oui" if isinstance(c, str) and c.strip() else "Non" for c in finals]
    df["Origine du verdict"] = origins

    # The pipeline's own confidence stays readable next to the consolidated one, so a
    # reader can always tell what the models alone thought.
    df["Confiance IA"] = df["Confiance"]
    sources, final_conf = [], []
    for origin, conf, code in zip(origins, confidences, finals):
        source, override = SOURCE_BY_ORIGIN.get(origin, (SOURCE_AI, None))
        sources.append(source if code else "")
        final_conf.append(override or conf)
    df["Source du code"] = sources
    df["Confiance"] = final_conf
    df["Libellé de référence"] = ref_label
    df["Code selon référentiel"] = ref_code
    df["Score de rapprochement"] = ref_score

    # The nomenclature columns describe the final code, so they must follow it.
    df = enrich_with_nomenclature_labels(df, nomen, code_col="Code marketing")
    rename = {
        "nomenclature_intitule_complet": "Nomenclature (intitulé complet)",
        "nomenclature_sous_famille": "Nomenclature - sous-famille",
        "nomenclature_sous_sous_famille": "Nomenclature - sous-sous-famille",
        "nomenclature_type_produit": "Nomenclature - type de produit",
        "nomenclature_produit": "Nomenclature - produit",
        "nomenclature_declinaison": "Nomenclature - déclinaison",
    }
    for src, dst in rename.items():
        df[dst] = df.pop(src)

    front = ["Produit", "VAS ?", "Source du code", "Confiance", "Code marketing",
             "Nomenclature (intitulé complet)", "Origine du verdict", "Confiance IA",
             "Libellé de référence", "Code selon référentiel", "Score de rapprochement"]
    ordered = front + [c for c in df.columns if c not in front]
    df = df[ordered]

    out_dir.mkdir(parents=True, exist_ok=True)
    out_csv = out_dir / path.name
    df.to_csv(out_csv, index=False)
    if write_xlsx:
        df.to_excel(out_dir / f"{path.stem}.xlsx", index=False)

    after_vas = (df["VAS ?"] == "Oui").sum()
    stats = {
        "salon": salon,
        "produits": len(df),
        "vas_avant": int(is_vas.sum()),
        "vas_apres": int(after_vas),
        "identique": origins.count(ORIGIN_EXACT),
        "confirme": origins.count(ORIGIN_CONFIRMED),
        "proche": origins.count(ORIGIN_NEAR),
        "semantique": origins.count(ORIGIN_SEMANTIC),
        "conflit": origins.count(ORIGIN_CONFLICT),
        "non_confirme": origins.count(ORIGIN_UNCONFIRMED),
        "proche_rejete": dropped_near,
        "libelle_ambigu": ambiguous,
    }
    log.info("[%s] %d produits ; VAS %d -> %d ; identique %d, confirmé %d, proche %d, "
             "sémantique %d, conflit %d",
             salon, len(df), stats["vas_avant"], stats["vas_apres"], stats["identique"],
             stats["confirme"], stats["proche"], stats["semantique"], stats["conflit"])
    return stats


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("results", nargs="+", help="fichiers CSV produits par le pipe")
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--env-file", type=Path, default=DEFAULT_ENV_FILE)
    p.add_argument("--nomenclature", type=Path, default=DEFAULT_NOMENCLATURE)
    p.add_argument("--dict-cache", type=Path, default=HERE / "coded_dictionary.csv",
                   help="cache local du dictionnaire codé (relu s'il existe)")
    p.add_argument("--extra-referential", type=Path, nargs="+", default=[],
                   help="CSV libelle,code_marketing validés par le métier (ex. tableau VAS "
                        "d'un salon), prioritaires sur le lake en cas de libellé identique")
    p.add_argument("--refresh-dict", action="store_true", help="ignore le cache et requête le lake")
    p.add_argument("--model", default=SMALL_MODEL)
    p.add_argument("--no-semantic", action="store_true",
                   help="couche lexicale seule, aucun appel LLM")
    p.add_argument("--xlsx", action="store_true")
    p.add_argument("--api-base-url", default="https://api.mistral.ai/v1")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)

    if args.refresh_dict and args.dict_cache.exists():
        args.dict_cache.unlink()
    coded = load_coded_dictionary(args.env_file, args.dict_cache)
    coded = merge_extra_referential(coded, args.extra_referential)
    codes_index, display, pool, by_code = build_index(coded)
    log.info("Dictionnaire : %d libellés normalisés, %d ambigus",
             len(pool), sum(1 for v in codes_index.values() if len(v) > 1))

    nomen = load_nomenclature(args.nomenclature)
    valid_codes = set(nomen["CODE MARKETING PRODUIT"].astype(str).str.strip())

    matcher = None
    if not args.no_semantic:
        if args.env_file and args.env_file.exists():
            from dotenv import load_dotenv
            load_dotenv(args.env_file)
        api_key = os.environ.get("MISTRAL_API_KEY")
        if not api_key:
            raise SystemExit("MISTRAL_API_KEY requis (ou utiliser --no-semantic)")
        dictionary_text = "\n".join(
            f"{code} :: {label}" for label, code in zip(coded["libelle"], coded["code_marketing"])
        )
        matcher = SmallMatcher(api_key, args.api_base_url, args.model, dictionary_text,
                               valid_codes)
        log.info("Couche sémantique : %s, dictionnaire ~%d tokens",
                 args.model, len(dictionary_text) // 4)

    rows = []
    for pattern in args.results:
        matched = sorted(globlib.glob(pattern)) if "*" in pattern else [pattern]
        if not matched:
            raise SystemExit(f"Aucun fichier ne correspond à : {pattern}")
        for path in (Path(m) for m in matched):
            rows.append(process_file(path, codes_index, display, pool, by_code, matcher,
                                     nomen, args.out_dir, args.xlsx))

    summary = pd.DataFrame(rows)
    summary.to_csv(args.out_dir / "_recapitulatif.csv", index=False)
    print("\n" + summary.to_string(index=False))
    total = summary[["produits", "vas_avant", "vas_apres", "identique", "confirme",
                     "proche", "semantique", "conflit", "non_confirme"]].sum()
    print(f"\nTOTAL : {total['produits']} produits, VAS {total['vas_avant']} -> "
          f"{total['vas_apres']}")
    print(f"  libellé identique au référentiel (arbitrage automatique) : {total['identique']}")
    print(f"  pipe confirmé par le référentiel                         : {total['confirme']}")
    print(f"  rapprochement lexical confirmé                           : {total['proche']}")
    print(f"  rapprochement sémantique                                 : {total['semantique']}")
    print(f"  désaccords à vérifier                                    : {total['conflit']}")
    print(f"  rapprochements non confirmés (informatifs)               : {total['non_confirme']}")
    if matcher:
        print(f"\nAppels {args.model} : {matcher.calls} "
              f"({matcher.prompt_tokens} tokens prompt dont {matcher.cached_tokens} en cache, "
              f"{matcher.completion_tokens} en sortie)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
