"""Add catalogue presence and actual revenue to a result file.

The classification says what a product IS. It says nothing about what it WEIGHS, and a
reviewer arbitrating 500 disagreements needs to start with the products that matter. This
pass joins two things the classification never looked at:

  - how many times the label appears in the product referential (`dwh.mvp_ai_vas_produit`),
    which measures how long the product has been in the catalogue;
  - what it actually sold (`dwh.mvp_ai_vas_ventes`), in lines, quantity and revenue.

No LLM call: this is a join, and re-running it costs nothing.

Products and sales are matched on the SESSION label, because the sales table's
`code analytique du produit` is a product-family code (BOA07...), not the session code.
Both sides spell sessions identically ("SIEC 2022"). This is NOT checked at run time:
a spelling drift would silently yield zero sales, so watch the per-file sales count.
"""

from __future__ import annotations

import argparse
import glob as globlib
import logging
import os
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from apply_referential import normalize  # noqa: E402
from match_code_marketing import DEFAULT_ENV_FILE, ODBC_DRIVER  # noqa: E402

log = logging.getLogger("enrich-sales")

SALES_TABLE = "dwh.mvp_ai_vas_ventes"
PRODUCTS_TABLE = "dwh.mvp_ai_vas_produit"


def connect(env_file: Path | None):
    import pyodbc

    if env_file and env_file.exists():
        from dotenv import load_dotenv

        load_dotenv(env_file)

    def to_odbc_bool(value: str) -> str:
        return "yes" if str(value).strip().lower() in ("true", "yes", "1") else "no"

    missing = [k for k in ("DATALAKE_SQL_SERVER", "DATALAKE_SQL_DATABASE",
                           "DATALAKE_SQL_USER", "DATALAKE_SQL_PASSWORD")
               if not os.environ.get(k)]
    if missing:
        raise SystemExit(f"Variables datalake manquantes : {', '.join(missing)}")
    return pyodbc.connect(
        f"DRIVER={{{ODBC_DRIVER}}};SERVER={os.environ['DATALAKE_SQL_SERVER']};"
        f"DATABASE={os.environ['DATALAKE_SQL_DATABASE']};UID={os.environ['DATALAKE_SQL_USER']};"
        f"PWD={os.environ['DATALAKE_SQL_PASSWORD']};"
        f"Encrypt={to_odbc_bool(os.environ.get('DATALAKE_SQL_ENCRYPT', 'true'))};"
        f"TrustServerCertificate="
        f"{to_odbc_bool(os.environ.get('DATALAKE_SQL_TRUST_SERVER_CERTIFICATE', 'false'))};"
    )


def load_catalogue(conn) -> pd.DataFrame:
    """One row per (session prefix, label) with how many catalogue lines carry it."""
    df = pd.read_sql(
        "SELECT session_code_analytique, "
        "COALESCE(NULLIF(LTRIM(RTRIM(session_nom_gc)), ''), session_nom) AS session_label, "
        f"article_nom_kli, article_nom FROM {PRODUCTS_TABLE}",
        conn,
    )
    kli, nom = df["article_nom_kli"], df["article_nom"]
    df["produit"] = kli.where(kli.notna() & (kli.astype(str).str.strip() != ""), nom)
    df = df[df["produit"].notna()].copy()
    df["cle"] = df["produit"].map(normalize)
    df["prefixe"] = (df["session_code_analytique"].fillna("").astype(str)
                     .str.replace(r"\d+$", "", regex=True))
    return df[df["cle"] != ""]


def load_sales(conn) -> pd.DataFrame:
    """Sales aggregated server side: 3 million lines do not need to travel."""
    df = pd.read_sql(
        "SELECT SESSION AS session_label, [Nom du produit] AS produit, "
        "SUM([CA commandé HT]) AS ca, SUM([Quantité commandée]) AS quantite, "
        f"COUNT(*) AS lignes FROM {SALES_TABLE} "
        "GROUP BY SESSION, [Nom du produit]",
        conn,
    )
    df = df[df["produit"].notna()].copy()
    df["cle"] = df["produit"].map(normalize)
    return df[df["cle"] != ""]


def enrich(path: Path, prefixes: list[str], catalogue: pd.DataFrame, sales: pd.DataFrame,
           out_dir: Path, write_xlsx: bool) -> dict:
    df = pd.read_csv(path)
    cat = catalogue[catalogue["prefixe"].isin(prefixes)]
    if cat.empty:
        raise SystemExit(f"{path.name} : aucun produit pour le(s) préfixe(s) {prefixes}")
    sessions = set(cat["session_label"].dropna())
    sal = sales[sales["session_label"].isin(sessions)]
    log.info("[%s] %d éditions, %d libellés au catalogue, %d agrégats de vente",
             path.stem, len(sessions), cat["cle"].nunique(), len(sal))

    lignes_cat = cat.groupby("cle").size().rename("Nb lignes catalogue")
    ventes = sal.groupby("cle").agg(**{
        "Nb ventes": ("lignes", "sum"),
        "Quantité vendue": ("quantite", "sum"),
        "CA total HT": ("ca", "sum"),
    })

    cle = df["Produit"].map(normalize)
    df["Nb lignes catalogue"] = cle.map(lignes_cat).fillna(0).astype(int)
    for col, dec in (("Nb ventes", 0), ("Quantité vendue", 1), ("CA total HT", 2)):
        values = cle.map(ventes[col]).fillna(0)
        df[col] = values.astype(int) if dec == 0 else values.round(dec)

    # Volume columns sit right after the classification, before the technical detail.
    front = [c for c in ["Produit", "VAS ?", "Source du code", "Confiance",
                         "Code marketing", "Nomenclature (intitulé complet)"]
             if c in df.columns]
    volume = ["Nb lignes catalogue", "Nb ventes", "Quantité vendue", "CA total HT"]
    df = df[front + volume + [c for c in df.columns if c not in front + volume]]

    out_dir.mkdir(parents=True, exist_ok=True)
    df.to_csv(out_dir / path.name, index=False)
    if write_xlsx:
        df.to_excel(out_dir / f"{path.stem}.xlsx", index=False)

    # Two rows can be the same product under two spellings ("Echange - Visibilité" and
    # "Echange/Visibilité"): each carries the product's full revenue, which is right when
    # reading one row but double counts in a total. Totals are summed on distinct keys.
    df["_cle"] = cle
    vas = df[df["VAS ?"] == "Oui"]
    uniques = vas.drop_duplicates("_cle")
    doublons = len(vas) - len(uniques)
    sans_vente = int((uniques["Nb ventes"] == 0).sum())
    df.drop(columns="_cle", inplace=True)
    log.info("[%s] VAS %d (%d libellés distincts), CA total %.0f EUR, %d sans aucune vente",
             path.stem, len(vas), len(uniques), uniques["CA total HT"].sum(), sans_vente)
    return {"salon": path.stem, "produits": len(df), "vas": len(vas),
            "vas_distincts": len(uniques), "doublons_libelle": doublons,
            "ca_vas": round(float(uniques["CA total HT"].sum()), 2),
            "vas_sans_vente": sans_vente,
            "ca_a_verifier": round(float(
                uniques.loc[uniques.get("Confiance", "") == "à vérifier",
                            "CA total HT"].sum()), 2)}


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__,
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("results", nargs="+", help="fichiers CSV à enrichir")
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--env-file", type=Path, default=DEFAULT_ENV_FILE)
    p.add_argument("--prefixes", action="append", required=True, metavar="STEM=PREFIXE[,...]",
                   help="préfixe analytique du salon pour un fichier, ex. siec=ASIEC "
                        "(répétable ; wine_ALL_consensus=AWWP,AWPVP pour un salon qui a "
                        "changé de code en cours de route)")
    p.add_argument("--xlsx", action="store_true")
    return p.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    args = parse_args(argv)
    mapping = {}
    for item in args.prefixes:
        stem, _, value = item.partition("=")
        if not value:
            raise SystemExit(f"--prefixes attend STEM=PREFIXE, reçu : {item}")
        mapping[stem] = [v.strip() for v in value.split(",") if v.strip()]

    conn = connect(args.env_file)
    log.info("Chargement du référentiel produits et des ventes agrégées")
    catalogue, sales = load_catalogue(conn), load_sales(conn)
    log.info("%d lignes catalogue, %d agrégats de vente", len(catalogue), len(sales))

    rows = []
    for pattern in args.results:
        matched = sorted(globlib.glob(pattern)) if "*" in pattern else [pattern]
        if not matched:
            raise SystemExit(f"Aucun fichier ne correspond à : {pattern}")
        for path in (Path(m) for m in matched):
            if path.stem not in mapping:
                log.warning("Pas de préfixe pour %s, fichier ignoré", path.name)
                continue
            rows.append(enrich(path, mapping[path.stem], catalogue, sales,
                               args.out_dir, args.xlsx))

    summary = pd.DataFrame(rows)
    summary.to_csv(args.out_dir / "_recap_volumes.csv", index=False)
    print("\n" + summary.to_string(index=False))
    print(f"\nCA total des produits VAS : {summary['ca_vas'].sum():,.0f} EUR")
    print(f"CA des lignes à vérifier  : {summary['ca_a_verifier'].sum():,.0f} EUR")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
