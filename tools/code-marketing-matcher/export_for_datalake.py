"""Turn a completed business review into the delivery file for the datalake team.

Inputs:
  - the review workbook(s) filled by the business (produced by `build_review.py`):
    every decided row becomes a code to load, or an explicit "not VAS";
  - the pipeline's final result file(s): the codes the review did not show because they
    were trusted ("certaine": backed by a product Comexposium already coded; "haute":
    all three models agree), restricted to the same scope as the review (last edition
    within YEAR_MIN..YEAR_MAX, at least one sale, same family and J2C exclusions);
  - the datalake (read-only): every row of dwh.mvp_ai_vas_produit carrying one of these
    labels on the salon's sessions, with its identifiers and the action to take.

Output (in --out-dir, never overwritten): an Excel workbook (Lisez-moi, Codes à intégrer,
Non VAS (validé), Détail lignes datalake) and the same tables as CSV.

The review's "Salon" column and the results are tied to datalake salons with --salon,
repeatable: DISPLAY=LAKE1|LAKE2. A lake entry "session~PATTERN" matches rows with no
salon_nom whose session_nom is LIKE PATTERN (some editions are loaded without salon).

Needs DATALAKE_SQL_* (run it on the VM); --no-lake skips the row-level join.

Example (Wine Paris, once the review is done):
  python export_for_datalake.py \\
      --review revue_codes_marketing_VAS_wine_paris_v2.xlsx \\
      --results "WINE PARIS=results/wine_paris_2021/final/wine_paris_2021.csv" \\
      --salon "WINE PARIS=WINE PARIS" --title "Wine Paris" --out-dir livraison_wine
"""

import argparse
import re
import sys
from pathlib import Path

import pandas as pd

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from build_review import CA_THRESHOLD, YEAR_MAX, YEAR_MIN  # noqa: E402,F401
from match_code_marketing import (  # noqa: E402
    DEFAULT_ENV_FILE, DEFAULT_EXCLUDED_FAMILIES, DEFAULT_NOMENCLATURE, is_unidentified_j2c,
    strip_accents,
)

CODE = re.compile(r"^[A-Z][A-Z0-9]{4,7}$")
SOURCE_REVIEW = "Validé par la revue métier"
SOURCE_REFERENCE = "Tableau de codage du salon (métier)"
SOURCE_BY_CONFIDENCE = {
    "certaine": "Automatique : confirmé par un produit déjà codé chez Comexposium",
    "haute": "Automatique : accord des 3 modèles IA (non relu)",
}
LAKE_COLUMNS = ["salon_nom", "session_nom", "session_nom_gc", "session_code_analytique",
                "article_id_gc", "produit_id_kli", "produit_code_kli", "article_nom_kli",
                "article_nom", "code_marketing"]


def first_code(value) -> str | None:
    token = str(value or "").strip().split(" ")[0]
    return token if CODE.match(token) else None


def label_key(label) -> str:
    """Whitespace-insensitive (non-breaking spaces around « » included), case kept."""
    return " ".join(str(label).split())


# --- Review -------------------------------------------------------------------------


def read_review(path: Path) -> pd.DataFrame:
    """Decisions of a review workbook. Tables may start in column A or B, and answers
    typed by hand ("produit VAS", "Oui") leave the "Code final" formula empty, so the
    decision is rebuilt from the decision text and the code columns."""
    import openpyxl

    wb = openpyxl.load_workbook(path, data_only=True)
    rows = []
    for ws in wb.worksheets:
        if ws.title in ("Mode d'emploi", "Nomenclature"):
            continue
        header = None
        for cells in ws.iter_rows(values_only=True):
            cells = list(cells)
            first = next((c for c in cells if c is not None), None)
            if isinstance(first, str) and first.startswith("Priorité :"):
                header = None
                continue
            if "Salon" in cells and "Produit (libellé catalogue)" in cells:
                header = {name: i for i, name in enumerate(cells) if name}
                continue
            if not header:
                continue

            def get(name):
                return cells[header[name]] if name in header and header[name] < len(cells) else None

            product = get("Produit (libellé catalogue)")
            if not product:
                continue
            decision = str(get("Ta décision") or get("Produit VAS ?") or "").strip()
            low = decision.lower()
            final = get("Code final")
            other = get("Bon code marketing (si autre)") or get("Code marketing (si VAS)")
            if first_code(final):
                status, code = "VAS", first_code(final)
            elif final == "NON VAS" or "pas" in low or low.startswith("non"):
                status, code = "NON VAS", None
            elif first_code(other):
                status, code = "VAS", first_code(other)
            elif low in ("ok", "code ia"):
                status, code = "VAS", first_code(get("Code marketing IA"))
            elif low == "code référentiel":
                status, code = "VAS", first_code(get("Code marketing référentiel"))
            else:
                status, code = "non tranché", None
            rows.append({"salon": get("Salon"), "produit": product, "code_marketing": code,
                         "statut": status, "source": SOURCE_REVIEW, "decision_saisie": decision or None,
                         "derniere_edition": get("Dernière édition"),
                         "ca_total_ht": get("CA total HT (€)"), "fichier": path.name})
    return pd.DataFrame(rows)


# --- Trusted codes the review did not show ------------------------------------------


def read_trusted(salon: str, path: Path, include_haute: bool, all_editions: bool) -> pd.DataFrame:
    norm = lambda v: strip_accents(str(v)).lower().strip() if pd.notna(v) else ""  # noqa: E731
    excluded = {norm(f) for f in DEFAULT_EXCLUDED_FAMILIES}
    d = pd.read_csv(path)
    levels = ["certaine", "haute"] if include_haute else ["certaine"]
    years = d["Dernière édition"].astype(str).str.findall(r"(?:19|20)\d{2}")
    d["annee"] = years.map(lambda ys: max(map(int, ys)) if ys else 0)
    keep = ((d["VAS ?"] == "Oui") & d["Confiance"].isin(levels)
            & ~d["Produit"].map(is_unidentified_j2c))
    if not all_editions:
        keep &= d["annee"].between(YEAR_MIN, YEAR_MAX) & (d["CA total HT"] > 0)
    if "Famille analytique (source lake)" in d.columns:
        keep &= ~d["Famille analytique (source lake)"].map(norm).isin(excluded)
    d = d[keep]
    return pd.DataFrame({
        "salon": salon, "produit": d["Produit"], "code_marketing": d["Code marketing"],
        "statut": "VAS", "source": d["Confiance"].map(SOURCE_BY_CONFIDENCE),
        "decision_saisie": None, "derniere_edition": d["Dernière édition"],
        "ca_total_ht": d["CA total HT"], "fichier": path.name,
    })


def read_reference(env_file: Path, salon: str, path: Path, session: str) -> pd.DataFrame:
    """A coding table filled by the business for one edition (libelle, code_marketing,
    code_produit_kli). Its labels drift from the catalogue (« Masterclasse Vin » /
    « Masterclasse vin »), so each Klipso product code is resolved to the catalogue label
    of that edition, which then carries the code to every edition selling the same label."""
    from enrich_with_sales import connect

    ref = pd.read_csv(path).drop_duplicates("code_produit_kli")
    lake = pd.read_sql("SELECT produit_code_kli, article_nom_kli, article_nom FROM dwh.mvp_ai_vas_produit "
                       "WHERE session_nom = ?", connect(env_file), params=[session])
    kli = lake["article_nom_kli"]
    lake["produit"] = kli.where(kli.notna() & (kli.astype(str).str.strip() != ""), lake["article_nom"])
    lake = lake.drop_duplicates("produit_code_kli")
    ref = ref.merge(lake[["produit_code_kli", "produit"]], left_on="code_produit_kli",
                    right_on="produit_code_kli", how="left")
    missing = ref[ref["produit"].isna()]
    for _, r in missing.iterrows():
        print(f"  tableau : {r['code_produit_kli']} « {r['libelle']} » absent de {session}, libellé du tableau gardé")
    ref["produit"] = ref["produit"].fillna(ref["libelle"])
    return pd.DataFrame({
        "salon": salon, "produit": ref["produit"], "code_marketing": ref["code_marketing"],
        "statut": "VAS", "source": SOURCE_REFERENCE, "decision_saisie": None,
        "derniere_edition": session, "ca_total_ht": None, "fichier": path.name,
    })


def align_on_review(products: pd.DataFrame, decided: pd.DataFrame) -> pd.DataFrame:
    """An automatic code yields to the review when the business decided on a label that
    differs only by punctuation or case (« *Formule Partenariat » / « Formule Partenariat »)."""
    from apply_referential import normalize

    reviewed = {(r.salon, normalize(r.produit)): r for r in decided.itertuples()}
    products = products.copy()
    for i, row in products[products["source"] != SOURCE_REVIEW].iterrows():
        ref = reviewed.get((row["salon"], normalize(row["produit"])))
        if ref is None:
            continue
        print(f"  aligné sur la revue : {row['produit']} ({row['code_marketing']} -> "
              f"{ref.code_marketing if pd.notna(ref.code_marketing) else 'NON VAS'}, comme « {ref.produit} »)")
        products.loc[i, ["statut", "code_marketing", "source"]] = [
            ref.statut, ref.code_marketing, f"{SOURCE_REVIEW} (libellé équivalent : « {ref.produit} »)"]
    return products


# --- Datalake -----------------------------------------------------------------------


def lake_rows(env_file: Path, salons: dict[str, list[str]], products: pd.DataFrame) -> pd.DataFrame:
    from enrich_with_sales import connect

    conn = connect(env_file)
    names = sorted({n for v in salons.values() for n in v if not n.startswith("session~")})
    patterns = sorted({n.split("~", 1)[1] for v in salons.values() for n in v if n.startswith("session~")})
    where = []
    params: list[str] = []
    if names:
        where.append("salon_nom IN (" + ",".join("?" * len(names)) + ")")
        params += names
    for pattern in patterns:
        where.append("(salon_nom IS NULL AND session_nom LIKE ?)")
        params.append(pattern)
    lake = pd.read_sql(f"SELECT {', '.join(LAKE_COLUMNS)} FROM dwh.mvp_ai_vas_produit "
                       f"WHERE {' OR '.join(where)}", conn, params=params)
    lake = lake.rename(columns={"code_marketing": "code_marketing_actuel_lake"})
    for pattern in patterns:
        like = re.compile("^" + re.escape(pattern).replace("%", ".*") + "$", re.IGNORECASE)
        hit = lake["salon_nom"].isna() & lake["session_nom"].fillna("").map(lambda s: bool(like.match(s)))
        lake.loc[hit, "salon_nom"] = f"session~{pattern}"
    kli = lake["article_nom_kli"]
    lake["key"] = kli.where(kli.notna() & (kli.astype(str).str.strip() != ""),
                            lake["article_nom"]).map(label_key)

    out = []
    for _, p in products.iterrows():
        hit = lake[lake["salon_nom"].isin(salons[p["salon"]]) & (lake["key"] == label_key(p["produit"]))]
        for _, h in hit.iterrows():
            out.append({**p.to_dict(), **{c: h[c] for c in LAKE_COLUMNS[:-1] + ["code_marketing_actuel_lake"]}})
    det = pd.DataFrame(out)
    if det.empty:
        return det
    det.loc[det["statut"] == "NON VAS", "code_marketing"] = None
    current = det["code_marketing_actuel_lake"].fillna("").astype(str).str.strip()
    # A business document (review, coding table) is the reference over what the lake holds;
    # an automatic code is not.
    human = det["source"].str.startswith((SOURCE_REVIEW, SOURCE_REFERENCE))
    det["action"] = [
        "aucune (déjà codé à l'identique)" if cur and cur == code else
        (f"remplacer le code présent ({cur}), le document fait foi" if status == "VAS"
         else f"vider le code présent ({cur}), pas un produit VAS") if cur and is_human else
        "à vérifier : code déjà présent différent" if cur else
        "renseigner code_marketing" if status == "VAS" else "laisser vide (pas un produit VAS)"
        for cur, code, status, is_human in zip(current, det["code_marketing"], det["statut"], human)
    ]
    return det


# --- Output -------------------------------------------------------------------------


def nomenclature_labels(path: Path) -> dict[str, str]:
    nom = pd.read_csv(path)
    cols = ("SOUS-FAMILLE", "SOUS-SOUS FAMILLE", "TYPE DE PRODUIT", "PRODUIT", "DECLINAISON PRODUIT")
    return {str(r["CODE MARKETING PRODUIT"]).strip():
            " › ".join(str(r[c]).strip() for c in cols if pd.notna(r[c]) and str(r[c]).strip())
            for _, r in nom.iterrows()}


def write_outputs(out_dir: Path, title: str, products: pd.DataFrame, undecided: pd.DataFrame,
                  det: pd.DataFrame | None, labels: dict[str, str], all_editions: bool = False) -> Path:
    from openpyxl import load_workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    xlsx = out_dir / "codes_marketing_a_integrer.xlsx"
    targets = [xlsx, out_dir / "codes_a_integrer.csv", out_dir / "detail_lignes_datalake.csv"]
    existing = [t for t in targets if t.exists()]
    if existing:
        raise SystemExit(f"{existing[0]} existe déjà, rien n'est écrasé.")
    out_dir.mkdir(parents=True, exist_ok=True)

    products = products.assign(nomenclature=products["code_marketing"].map(labels))
    lines = det.groupby(["salon", "produit"]).size() if det is not None and not det.empty else pd.Series(dtype=int)
    products["lignes_lake"] = [lines.get((s, p), 0) for s, p in zip(products["salon"], products["produit"])]
    vas = products[products["statut"] == "VAS"].sort_values(["salon", "produit"])
    non = products[products["statut"] == "NON VAS"].sort_values(["salon", "produit"])
    codes = vas[["salon", "produit", "code_marketing", "nomenclature", "source", "lignes_lake",
                 "derniere_edition", "ca_total_ht"]].rename(columns={
        "salon": "Salon", "produit": "Libellé produit (article_nom_kli, sinon article_nom)",
        "nomenclature": "Nomenclature", "source": "Source du code", "lignes_lake": "Nb lignes datalake",
        "derniere_edition": "Dernière édition", "ca_total_ht": "CA total HT"})
    nonvas = non[["salon", "produit", "lignes_lake", "derniere_edition", "ca_total_ht"]].rename(columns={
        "salon": "Salon", "produit": "Libellé produit", "lignes_lake": "Nb lignes datalake",
        "derniere_edition": "Dernière édition", "ca_total_ht": "CA total HT"})

    count = lambda prefix: int(vas["source"].str.startswith(prefix).sum())  # noqa: E731
    readme = [
        [f"Codes marketing VAS à intégrer au datalake : {title}"], [""],
        [("Périmètre : produits sans code_marketing dans dwh.mvp_ai_vas_produit. Revue métier : dernière "
          f"édition entre {YEAR_MIN} et {YEAR_MAX} et au moins une vente ; codes automatiques : tout "
          "l'historique, vendus ou non.") if all_editions else
         (f"Périmètre : produits sans code_marketing dans dwh.mvp_ai_vas_produit, vendus au moins une fois, "
          f"dernière édition entre {YEAR_MIN} et {YEAR_MAX}.")], [""],
        *([["Le tableau de codage du salon est repris en entier, y compris les produits déjà codés "
            "dans le lake : il fait foi."], [""]] if count(SOURCE_REFERENCE) else []),
        [f"Onglet « Codes à intégrer » : {len(vas)} produits VAS, un code chacun."],
        [f"   {count(SOURCE_REVIEW)} validés un par un par la revue métier."],
        *([[f"   {count(SOURCE_REFERENCE)} issus du tableau de codage rempli par le métier pour le salon."]]
          if count(SOURCE_REFERENCE) else []),
        [f"   {count(SOURCE_BY_CONFIDENCE['certaine'])} automatiques, confirmés par un produit déjà codé "
         "chez Comexposium (même libellé ou libellé très proche)."],
        [f"   {count(SOURCE_BY_CONFIDENCE['haute'])} automatiques, sur accord des 3 modèles d'IA, non relus."],
        [f"Onglet « Non VAS (validé) » : {len(non)} produits jugés hors VAS : code_marketing à laisser vide."],
    ]
    if det is not None and not det.empty:
        same = int(det["action"].str.startswith("aucune").sum())
        diff = int(det["action"].str.startswith("à vérifier").sum())
        replace = int(det["action"].str.startswith(("remplacer", "vider")).sum())
        readme += [
            [f"Onglet « Détail lignes datalake » : les {len(det)} lignes concernées, avec leurs identifiants "
             "(session, article_id_gc, produit_id_kli, produit_code_kli) et l'action à mener."],
            [""],
            ["Rapprochement : libellé produit identique (article_nom_kli, sinon article_nom ; espaces "
             "ignorés) sur les sessions du salon. Un même libellé reçoit le même code sur toutes ses éditions."],
            [f"Contrôle : {same} ligne(s) déjà codée(s) avec le même code ; {replace} ligne(s) codée(s) "
             f"autrement que le document métier, qui fait foi (à corriger) ; {diff} ligne(s) avec un code "
             "différent d'un code automatique (à vérifier)."],
        ]
    if not undecided.empty:
        readme += [[""], [f"Non inclus : {len(undecided)} produit(s) non tranché(s) dans la revue : "
                          + ", ".join(f"{s} / {p}" for s, p in zip(undecided["salon"], undecided["produit"]))]]

    with pd.ExcelWriter(xlsx, engine="openpyxl") as xw:
        pd.DataFrame(readme).to_excel(xw, sheet_name="Lisez-moi", index=False, header=False)
        codes.to_excel(xw, sheet_name="Codes à intégrer", index=False)
        nonvas.to_excel(xw, sheet_name="Non VAS (validé)", index=False)
        if det is not None and not det.empty:
            det.drop(columns=["fichier", "decision_saisie", "ca_total_ht", "derniere_edition"],
                     errors="ignore").to_excel(xw, sheet_name="Détail lignes datalake", index=False)
    codes.to_csv(targets[1], index=False)
    if det is not None and not det.empty:
        det.to_csv(targets[2], index=False)

    wb = load_workbook(xlsx)
    wb["Lisez-moi"]["A1"].font = Font(bold=True, size=14)
    wb["Lisez-moi"].column_dimensions["A"].width = 150
    for ws in wb.worksheets[1:]:
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="1F3A5F")
            c.alignment = Alignment(wrap_text=True, vertical="center")
        for col in ws.columns:
            width = max(len(str(c.value or "")) for c in col[:200])
            ws.column_dimensions[col[0].column_letter].width = min(max(10, width + 2), 60)
    wb.save(xlsx)
    return xlsx


def parse_pairs(values: list[str], flag: str) -> list[tuple[str, str]]:
    pairs = []
    for v in values:
        if "=" not in v:
            raise SystemExit(f"{flag} attend NOM=VALEUR, reçu : {v}")
        k, val = v.split("=", 1)
        pairs.append((k.strip(), val.strip()))
    return pairs


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--review", type=Path, nargs="+", required=True, help="classeur(s) de revue remplis")
    p.add_argument("--results", action="append", default=[],
                   help="SALON=chemin du CSV final du pipe (répétable)")
    p.add_argument("--salon", action="append", default=[],
                   help="SALON=SALON_NOM_LAKE1|SALON_NOM_LAKE2 ; « session~MOTIF » pour les lignes sans salon")
    p.add_argument("--reference", action="append", default=[],
                   help="SALON=CSV@SESSION_NOM : tableau de codage métier d'une édition "
                        "(libelle, code_marketing, code_produit_kli), répétable")
    p.add_argument("--title", required=True, help="Titre du périmètre (ex. « Wine Paris »)")
    p.add_argument("--out-dir", type=Path, required=True)
    p.add_argument("--no-haute", action="store_true",
                   help="ne pas inclure les codes automatiques « haute » (accord des 3 modèles, non relus)")
    p.add_argument("--all-editions", action="store_true",
                   help="codes automatiques sur tout l'historique (sinon même périmètre que la revue : "
                        "dernière édition récente et au moins une vente)")
    p.add_argument("--no-lake", action="store_true", help="ne pas interroger le lake (pas d'onglet détail)")
    p.add_argument("--env-file", type=Path, default=DEFAULT_ENV_FILE)
    p.add_argument("--nomenclature", type=Path, default=DEFAULT_NOMENCLATURE)
    args = p.parse_args(argv)

    review = pd.concat([read_review(f) for f in args.review], ignore_index=True)
    trusted = [read_trusted(s, Path(f), not args.no_haute, args.all_editions)
               for s, f in parse_pairs(args.results, "--results")]
    decided = review[review["statut"] != "non tranché"]
    undecided = review[review["statut"] == "non tranché"]
    references = []
    for salon, spec in parse_pairs(args.reference, "--reference"):
        if "@" not in spec:
            raise SystemExit(f"--reference attend SALON=CSV@SESSION_NOM, reçu : {spec}")
        path, session = spec.split("@", 1)
        references.append(read_reference(args.env_file, salon, Path(path), session))
    for ref in references:
        clash = ref.merge(decided, on=["salon", "produit"], suffixes=("", "_revue"))
        for _, c in clash[clash["code_marketing"] != clash["code_marketing_revue"]].iterrows():
            print(f"  conflit revue / tableau : {c['produit']} : revue {c['code_marketing_revue'] or 'NON VAS'}, "
                  f"tableau {c['code_marketing']} (la revue est gardée)")
    products = pd.concat([decided, *references, *trusted], ignore_index=True)
    dup = products.duplicated(["salon", "produit"], keep="first")
    if dup.any():
        # A reviewed row wins over the coding table, which wins over a results file.
        products = products[~dup]
    products = align_on_review(products, decided)
    print(f"revue : {len(decided)} tranchés ({int((decided.statut == 'VAS').sum())} VAS), "
          f"{len(undecided)} non tranchés ; automatiques : {sum(len(t) for t in trusted)}")

    det = None
    if not args.no_lake:
        salons = {k: v.split("|") for k, v in parse_pairs(args.salon, "--salon")}
        missing = sorted(set(products["salon"]) - set(salons))
        if missing:
            raise SystemExit(f"--salon manquant pour : {', '.join(missing)}")
        det = lake_rows(args.env_file, salons, products)
        found = det.groupby(["salon", "produit"]).size() if not det.empty else pd.Series(dtype=int)
        lost = [(s, pr) for s, pr in zip(products["salon"], products["produit"]) if (s, pr) not in found.index]
        print(f"lake : {len(det)} lignes ; produits sans ligne : {len(lost)}")
        for s, pr in lost:
            print(f"  {s} / {pr}")
    xlsx = write_outputs(args.out_dir, args.title, products, undecided, det,
                         nomenclature_labels(args.nomenclature), args.all_editions)
    print(f"-> {xlsx}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
