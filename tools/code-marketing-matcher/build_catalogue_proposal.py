"""Build a one-sheet marketing-code proposal for a salon's Klipso VAS catalogue.

This is the step before a review like Wine Paris: the catalogue was never mapped to the
group nomenclature, so the business wants to start from its own Klipso export and get a
proposed code on every VAS product. No VAS / non-VAS verdict: the Klipso "Catégorie"
column already says which products are VAS ("VAS - ..."), and that is trusted as is.

Inputs:
  - the Klipso product export (xlsx), the base file the business works from;
  - the datalake extract the pipeline ran on (CSV with produit_code_kli and
    article_nom_kli), which links a Klipso code to the label the AI saw;
  - the pipeline's final CSV (after apply_referential.py and enrich_with_sales.py).

Output: one working sheet, the Klipso rows in their original order, with the proposed
code, how reliable it is, the other candidate codes, and a "Code retenu" dropdown on the
group nomenclature, pre-filled with the proposal. A second sheet holds the nomenclature
the dropdown reads from, which also lets the reviewer browse it.

Proposal rule:
  - the pipeline called the product VAS: its code. "certaine"/"haute" are reliable,
    the rest is to check;
  - the pipeline called it non-VAS (it often does on vague labels): the code most models
    proposed anyway, ties broken by the referential code, then by model order. Always
    to check;
  - no model proposed anything: no proposal, the reviewer picks in the dropdown.

Example:
  python build_catalogue_proposal.py "Listedesproduits Klipso - REC-1281294.xlsx" \\
      --lake-input inputs_one_to_one/one_to_one_2027.csv \\
      --results results/one_to_one_2027/final/one_to_one_2027.csv \\
      --label "One to One 2027" --out proposition_codes_one_to_one_2027.xlsx

The output is never overwritten.
"""

import argparse
import sys
from collections import Counter
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

from build_review import (BORDER, C_HEAD, C_INPUT, C_MUTED, C_OK, C_TODO, FONT, MODELS, WRAP_TOP,
                          clean, justification_for, label_for, load_nomenclature, normalize,
                          write_nomenclature)

RELIABLE = "Fiable"
TO_CHECK = "À vérifier"
NONE = "Pas de proposition"
RELIABILITY_FILL = {RELIABLE: "E3F4EA", TO_CHECK: "FFF1D6", NONE: "FDE2E2"}
RELIABILITY_HELP = (
    f"{RELIABLE} : le libellé est déjà codé ainsi chez Comexposium, ou les 3 modèles d'IA "
    f"proposent le même code.\n"
    f"{TO_CHECK} : les modèles ne sont pas tous d'accord, ou le référentiel Comexposium "
    f"propose un autre code (voir « Autres codes possibles »).\n"
    f"{NONE} : aucun modèle n'a trouvé de code. Choisir dans la liste."
)

# Klipso columns shown before the proposal; the others follow it, grouped and collapsed.
LEAD_COLS = [("Code", 17), ("Libellé court (panier) en Français", 40), ("Catégorie", 17)]
ADDED_COLS = [("Code proposé (IA)", 12), ("Intitulé dans la nomenclature", 44), ("Fiabilité", 15),
              ("Autres codes possibles", 40), ("Pourquoi ce code (IA)", 50),
              ("Code retenu (liste nomenclature groupe)", 52), ("Code marketing final", 14)]


def propose(r):
    """Return (code, reliability, alternatives) for one pipeline result row."""
    if not isinstance(r, dict):
        return "", NONE, []
    ref = clean(r.get("Code selon référentiel"))
    votes = [clean(r.get(f"code_marketing_propose__{m}")) for m in MODELS]
    votes = [v for v in votes if v]
    if clean(r.get("VAS ?")) == "Oui":
        code = clean(r.get("Code marketing"))
        reliability = RELIABLE if r.get("Confiance") in ("certaine", "haute") else TO_CHECK
    else:
        counts = Counter(votes)
        best = max(counts.values(), default=0)
        tied = [v for v in dict.fromkeys(votes) if counts[v] == best]
        code = ref if ref in tied else (tied[0] if tied else ref)
        reliability = TO_CHECK if code else NONE
    others = [c for c in dict.fromkeys(votes + [ref]) if c and c != code]
    return code, reliability, others


def load(args):
    klipso = pd.read_excel(args.klipso, sheet_name=args.klipso_sheet)
    vas = klipso[klipso["Catégorie"].astype(str).str.startswith(args.vas_prefix)].copy()
    lake = pd.read_csv(args.lake_input).drop_duplicates("produit_code_kli")
    label_by_code = dict(zip(lake["produit_code_kli"], lake["article_nom_kli"]))
    results = pd.read_csv(args.results)
    by_label = {normalize(p): r for p, r in zip(results["Produit"], results.to_dict("records"))}
    vas["_result"] = vas["Code"].map(lambda c: by_label.get(normalize(label_by_code.get(c))))
    missing = vas[vas["_result"].isna()]
    return klipso, vas, missing


def write_sheet(ws, vas, klipso_cols, nom, labels, fallback):
    lead = [c for c, _ in LEAD_COLS]
    rest = [c for c in klipso_cols if c not in lead]
    headers = LEAD_COLS + ADDED_COLS + [(c, 16) for c in rest]
    ws.sheet_view.zoomScale = 90
    for ci, (h, w) in enumerate(headers, start=1):
        c = ws.cell(row=1, column=ci, value=h)
        c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=C_HEAD)
        c.alignment = Alignment(wrap_text=True, vertical="center")
        c.border = BORDER
        ws.column_dimensions[get_column_letter(ci)].width = w
    ws.row_dimensions[1].height = 42
    col = {h: i for i, (h, _) in enumerate(headers, start=1)}
    ws.cell(row=1, column=col["Fiabilité"]).comment = Comment(RELIABILITY_HELP, "VAS", 220, 420)
    ws.cell(row=1, column=col["Code retenu (liste nomenclature groupe)"]).comment = Comment(
        "Pré-rempli avec la proposition de l'IA. Pour changer : taper un bout du code ou du nom "
        "(ex. « badge », « EVP ») et choisir dans la liste. L'onglet « Nomenclature » donne la "
        "liste complète.", "VAS", 160, 380)

    in_list = dict(zip(nom["code"], nom["liste"]))
    counts = Counter()
    for n, (_, k) in enumerate(vas.iterrows(), start=2):
        r = k["_result"] if isinstance(k["_result"], dict) else None
        code, reliability, others = propose(r)
        counts[reliability] += 1
        why = justification_for(r, code) if r is not None and code else ""
        values = {
            **{c: k[c] for c in lead + rest},
            "Code proposé (IA)": code,
            "Intitulé dans la nomenclature": label_for(code, labels, fallback),
            "Fiabilité": reliability,
            "Autres codes possibles": "\n".join(f"{o} – {label_for(o, labels, fallback)}" for o in others),
            "Pourquoi ce code (IA)": why,
            "Code retenu (liste nomenclature groupe)": in_list.get(code, ""),
        }
        for h, ci in col.items():
            v = values.get(h)
            c = ws.cell(row=n, column=ci, value=None if v is None or pd.isna(v) else v)
            c.font = Font(name=FONT, size=10, color=C_MUTED if h in rest else "11141A")
            c.alignment = WRAP_TOP
            c.border = BORDER
        ws.cell(row=n, column=col["Fiabilité"]).fill = PatternFill(
            "solid", fgColor=RELIABILITY_FILL[reliability])
        ws.cell(row=n, column=col["Code retenu (liste nomenclature groupe)"]).fill = PatternFill(
            "solid", fgColor=C_INPUT)

    first, last = 2, len(vas) + 1
    L = {h: get_column_letter(i) for h, i in col.items()}
    pick, final = L["Code retenu (liste nomenclature groupe)"], L["Code marketing final"]
    for n in range(first, last + 1):
        c = ws.cell(row=n, column=col["Code marketing final"],
                    value=f'=IF({pick}{n}="","",TRIM(LEFT({pick}{n},FIND(" ",{pick}{n}&" ")-1)))')
        c.font = Font(name=FONT, size=10, bold=True)

    dv = DataValidation(type="list", formula1="=ListeCodesVAS", allow_blank=True,
                        showDropDown=False, errorStyle="warning")
    dv.promptTitle = "Code marketing"
    dv.prompt = "Tape un bout du code ou du nom (ex. « badge », « EVP »), puis choisis dans la liste."
    dv.showInputMessage = True
    dv.errorTitle = "Code hors nomenclature"
    dv.error = "Cette valeur n'est pas dans la nomenclature groupe. La garder quand même ?"
    dv.add(f"{pick}{first}:{pick}{last}")
    ws.add_data_validation(dv)
    ws.conditional_formatting.add(f"{pick}{first}:{pick}{last}", FormulaRule(
        formula=[f'{pick}{first}=""'], fill=PatternFill("solid", fgColor=C_TODO)))
    ws.conditional_formatting.add(f"{final}{first}:{final}{last}", FormulaRule(
        formula=[f'{final}{first}<>""'], fill=PatternFill("solid", fgColor=C_OK)))

    # Remaining Klipso columns: kept for fidelity to the base file, collapsed by default.
    if rest:
        start, end = get_column_letter(col[rest[0]]), get_column_letter(col[rest[-1]])
        ws.column_dimensions.group(start, end, hidden=True, outline_level=1)
    ws.freeze_panes = ws.cell(row=2, column=col["Code proposé (IA)"])
    ws.auto_filter.ref = f"A1:{get_column_letter(len(headers))}{last}"
    return counts


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("klipso", type=Path, help="Export Klipso des produits du salon (xlsx)")
    p.add_argument("--klipso-sheet", default=1,
                   help="Onglet des produits ; défaut : le 2e (le 1er est un TCD dans l'export REC)")
    p.add_argument("--vas-prefix", default="VAS",
                   help="Préfixe de la colonne « Catégorie » qui désigne un produit VAS")
    p.add_argument("--lake-input", type=Path, required=True,
                   help="CSV extrait du lake sur lequel le pipe a tourné (produit_code_kli, article_nom_kli)")
    p.add_argument("--results", type=Path, required=True, help="CSV final du pipe")
    p.add_argument("--label", required=True, help="Nom de l'onglet (ex. « One to One 2027 »)")
    p.add_argument("--out", type=Path, required=True, help="Classeur Excel à écrire (jamais écrasé)")
    p.add_argument("--nomenclature-xlsx", type=Path, default=None,
                   help="Nomenclature métier pour la liste déroulante ; défaut : nomenclature_vas.csv du pipe")
    p.add_argument("--nomenclature-sheet", default=0)
    p.add_argument("--nomenclature-header", type=int, default=4)
    args = p.parse_args(argv)
    if isinstance(args.klipso_sheet, str) and args.klipso_sheet.isdigit():
        args.klipso_sheet = int(args.klipso_sheet)
    return args


def main(argv=None):
    args = parse_args(argv)
    if args.out.exists():
        raise SystemExit(f"{args.out} existe déjà, rien n'est écrasé.")
    nom, labels, fallback = load_nomenclature(args.nomenclature_xlsx, args.nomenclature_sheet,
                                              args.nomenclature_header)
    klipso, vas, missing = load(args)
    if not missing.empty:
        print(f"{len(missing)} produit(s) VAS sans résultat du pipe (pas de proposition) :")
        print(missing[["Code", "Libellé court (panier) en Français"]].to_string(index=False))
    wb = Workbook()
    ws = wb.active
    ws.title = args.label[:31]
    counts = write_sheet(ws, vas, list(klipso.columns), nom, labels, fallback)
    write_nomenclature(wb, nom)
    wb.calculation.fullCalcOnLoad = True
    args.out.parent.mkdir(parents=True, exist_ok=True)
    wb.save(args.out)
    print(f"{len(vas)} produits VAS sur {len(klipso)} lignes Klipso", dict(counts), "->", args.out)


if __name__ == "__main__":
    sys.exit(main())
