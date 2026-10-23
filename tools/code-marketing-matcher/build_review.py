"""Build the human review workbook for AI-proposed marketing codes.

Input: one result file of the pipeline, after `apply_referential.py` and
`enrich_with_sales.py` (the "final" CSV). Output: an Excel workbook for a business
reviewer, the format validated with the VAS team.

Sheets:
  - "Mode d'emploi": how to fill the file, progress table, scope.
  - "<label> CA > 5000" and "<label> 0 < CA < 5000": three stacked tables each
    (moyenne / à vérifier / basse). Decision cells use data-validation lists; the code
    cells point at the full nomenclature so Excel 365 autocomplete filters it on
    whatever the reviewer types (code or label).
  - "Non-VAS à confirmer": products the pipeline calls non-VAS although they weigh in
    revenue and carry a generic visibility label ("Sponsoring visibilité", "Formule
    Partenariat"). Without it, the review only ever sees VAS verdicts and a large non-VAS
    mistake goes unnoticed. "A model proposed a code" is deliberately not a criterion: on
    the 2026 salons it mostly pulled in stand dressing and signage.
  - "Nomenclature": the code list behind the dropdowns.

--full-catalogue is for a catalogue whose mapping to the group nomenclature was never
validated (One to One 2027): every verdict goes to review, the trusted ones ("certaine",
"haute") included, unsold products too, and the non-VAS sheet lists every non-VAS product.

Examples:
  python build_review.py results/wine/final/wine_paris_2021.csv --out revue_wine.xlsx \\
      --label "Wine Paris" --salon "WINE PARIS" --scope "Salon : Wine Paris, depuis 2021." \\
      --nomenclature-xlsx Tableau.VAS.WINE.PARIS.27.xlsx --nomenclature-sheet "CODES MKT" \\
      --nomenclature-header 0
  python build_review.py final/salons_actifs_2021.csv --out revue.xlsx \\
      --salons "SIAL;SILMO" --perimeter inputs/salons_actifs_2021_perimetre.csv

The output is never overwritten.
"""

import argparse
import re
import sys
import unicodedata
from pathlib import Path

import pandas as pd
from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.workbook.defined_name import DefinedName
from openpyxl.worksheet.datavalidation import DataValidation

HERE = Path(__file__).resolve().parent
PIPE_NOMENCLATURE_CSV = HERE / "nomenclature_vas.csv"

YEAR_MIN, YEAR_MAX = 2021, 2027
CA_THRESHOLD = 5000
MODELS = ["mistral-large-latest", "mistral-medium-latest", "zai-glm-5-2"]

# Non-VAS rows worth a second look: generic visibility / partnership wording that the
# models refuse to code for lack of detail, while the revenue says it is sold as VAS.
SUSPECT_NON_VAS = re.compile(
    r"visibilit|sponsor|partenari|publicit|animation|scan|badge|invitation|logo|banni",
    re.IGNORECASE,
)
NON_VAS = "non-vas"

FONT = "Arial"
C_HEAD = "1F3A5F"
C_INPUT = "FFF7D6"
C_REF = "EFE9FB"
C_MUTED = "5C6470"
C_OK = "E3F4EA"
C_TODO = "FDE2E2"
PRIO_STYLE = {
    "moyenne": ("Moyen", "D98A12", "Un code proposé par l'IA (majorité des modèles, pas d'unanimité). "
                "Dis si le code est bon ; sinon choisis le bon code ou indique que ce n'est pas un produit VAS."),
    "à vérifier": ("À vérifier", "7C5CD0", "L'IA et le référentiel Comexposium proposent deux codes différents. "
                   "Choisis le bon, ou un autre code, ou indique que ce n'est pas un produit VAS."),
    "basse": ("Bas", "5C6470", "Les modèles ne se sont pas mis d'accord : aucun code retenu. "
              "Dis si c'est un produit VAS et, si oui, choisis son code."),
}
NON_VAS_STYLE = {
    NON_VAS: ("Non-VAS à confirmer", "B23B3B",
              "L'IA a classé ces produits hors VAS, souvent parce que le libellé est trop vague. "
              "Leur CA est important : confirme qu'ils ne sont pas VAS, ou choisis leur code."),
}
# --full-catalogue only: trusted verdicts, reviewed like a "moyenne" (OK / other / not VAS).
FULL_STYLE = {
    "certaine": ("Sûr (référentiel)", "2E7D4F", "Un produit au libellé proche a déjà ce code chez Comexposium, "
                 "et l'IA est d'accord. Vérifie rapidement ; sinon choisis le bon code ou indique que ce "
                 "n'est pas un produit VAS."),
    "haute": ("Haut", "3A6EA5", "Les trois modèles d'IA proposent le même code. Dis si le code est bon ; "
              "sinon choisis le bon code ou indique que ce n'est pas un produit VAS."),
    **PRIO_STYLE,
}
FULL_NON_VAS_STYLE = {
    NON_VAS: ("Non-VAS (IA)", "B23B3B",
              "L'IA a classé ces produits hors VAS. Confirme, ou choisis leur code s'ils sont VAS."),
}
# Trusted verdicts share the "moyenne" table, choices and formula.
SAME_AS = {"certaine": "moyenne", "haute": "moyenne"}
CHOICES = {
    "moyenne": ["OK", "Autre code marketing", "Pas un produit VAS"],
    "à vérifier": ["Code IA", "Code référentiel", "Autre code marketing", "Pas un produit VAS"],
    "basse": ["Oui, produit VAS", "Non, pas un produit VAS"],
    NON_VAS: ["Confirmé : pas VAS", "Oui, produit VAS"],
}

thin = Side(style="thin", color="D5D9E0")
BORDER = Border(left=thin, right=thin, top=thin, bottom=thin)
WRAP_TOP = Alignment(wrap_text=True, vertical="top")


def clean(v) -> str:
    if v is None or (isinstance(v, float) and pd.isna(v)):
        return ""
    return " ".join(str(v).replace("​", "").split())


def normalize(label) -> str:
    """Join key for labels: case, accents and spacing insensitive."""
    s = unicodedata.normalize("NFKD", clean(label).lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", s).strip()


# ---------------------------------------------------------------- nomenclature
def load_pipe_nomenclature():
    pipe = pd.read_csv(PIPE_NOMENCLATURE_CSV)
    out = {}
    for _, r in pipe.iterrows():
        parts = [clean(r[c]) for c in ("SOUS-SOUS FAMILLE", "TYPE DE PRODUIT",
                                       "PRODUIT", "DECLINAISON PRODUIT")]
        out[clean(r["CODE MARKETING PRODUIT"])] = {
            "sous_famille": clean(r["SOUS-FAMILLE"]), "parts": parts,
            "path": " › ".join(p for p in parts if p)}
    return out


def load_nomenclature(xlsx, sheet, header):
    """Dropdown list. From a business Excel nomenclature when given (its labels are the
    ones reviewers know), else from the pipeline's own CSV."""
    pipe = load_pipe_nomenclature()
    rows = []
    if xlsx:
        raw = pd.read_excel(xlsx, sheet_name=sheet, header=header)
        raw = raw[raw["Code MKT"].notna()].copy()
        levels = ("Sous-Sous Famille", "Produit", "Déclinaison produit 1", "Déclinaison produit 2")
        previous = [""] * len(levels)
        for _, r in raw.iterrows():
            # The sheet is laid out like merged cells: a child row leaves its parent levels
            # blank. Inherit every level above the first one this row fills in.
            parts = [clean(r[c]) for c in levels]
            first = next((i for i, p in enumerate(parts) if p), len(parts))
            parts = previous[:first] + parts[first:]
            previous = parts
            rows.append({"code": clean(r["Code MKT"]), "famille": clean(r["Famille"]),
                         "sous_famille": clean(r["Sous-Famille"]), "ssf": parts[0],
                         "produit": parts[1], "decl1": parts[2], "decl2": parts[3],
                         "path": " › ".join(p for p in parts if p)})
    else:
        for code, v in pipe.items():
            rows.append({"code": code, "famille": "", "sous_famille": v["sous_famille"],
                         "ssf": v["parts"][0], "produit": v["parts"][1], "decl1": v["parts"][2],
                         "decl2": v["parts"][3], "path": v["path"]})
    nom = pd.DataFrame(rows).drop_duplicates("code").sort_values("code").reset_index(drop=True)
    nom["liste"] = nom.apply(lambda r: f"{r.code} – {r.path}"[:200], axis=1)
    labels = dict(zip(nom.code, nom.path))
    # Codes the pipeline knows but the business list does not: label only, never in the list.
    fallback = {code: v["path"] for code, v in pipe.items()}
    return nom, labels, fallback


def label_for(code, labels, fallback):
    if not code:
        return ""
    if code in labels:
        return labels[code]
    if code in fallback:
        return f"{fallback[code]}  ⚠ absent de la nomenclature de référence"
    return "⚠ code absent de la nomenclature"


# ---------------------------------------------------------------- data
def load_rows(args):
    d = pd.read_csv(args.results)
    if args.salon:
        d["Salon"] = args.salon
    else:
        d["Salon"] = d["Salon d'origine"].fillna("").map(clean)

    if args.salons:
        # Restrict to a list of salons. A label sold on several salons keeps only the
        # in-scope ones, both in the Salon column and in the revenue (from the
        # perimeter file written when the input was built: salon, lib, ca).
        scope = {s.strip() for s in args.salons.split(";") if s.strip()}
        per = pd.read_csv(args.perimeter)
        per = per[per["salon"].isin(sorted(scope))]
        by_lab = per.groupby("lib").agg(
            salons=("salon", lambda x: ", ".join(sorted(set(x)))), ca=("ca", "sum"))
        d = d[d["Produit"].isin(by_lab.index)].copy()
        d["Salon"] = d["Produit"].map(by_lab["salons"])
        d["CA total HT"] = d["Produit"].map(by_lab["ca"])

    years = d["Dernière édition"].astype(str).str.findall(r"(?:19|20)\d{2}")
    d["annee"] = years.map(lambda ys: max(map(int, ys)) if ys else None)

    if args.full_catalogue:
        d["bucket"] = d["CA total HT"].apply(lambda ca: "hi" if ca >= CA_THRESHOLD else "lo")
        non_vas = d[d["Confiance"] == NON_VAS].sort_values("CA total HT", ascending=False)
        d = d[d["Confiance"].isin(FULL_STYLE)]
        stats = {"prio_total": len(d), "suspects": len(non_vas),
                 "ca_nul": int((d["CA total HT"] == 0).sum()),
                 "ca_negatif": int((d["CA total HT"] < 0).sum())}
        return d.sort_values("CA total HT", ascending=False), non_vas, stats

    suspects = d[(d["Confiance"] == NON_VAS) & (d["CA total HT"] >= CA_THRESHOLD)
                 & d["annee"].between(YEAR_MIN, YEAR_MAX)].copy()
    generic = suspects["Produit"].astype(str).str.contains(SUSPECT_NON_VAS)
    suspects = suspects[generic].sort_values("CA total HT", ascending=False)

    d = d[d["Confiance"].isin(PRIO_STYLE)].copy()
    stats = {"prio_total": len(d), "sans_edition": int(d["Dernière édition"].isna().sum())}
    d = d[d["annee"].between(YEAR_MIN, YEAR_MAX)]
    stats["apres_annees"] = len(d)
    stats["ca_nul"] = int((d["CA total HT"] == 0).sum())
    stats["ca_negatif"] = int((d["CA total HT"] < 0).sum())
    d = d[d["CA total HT"] > 0]
    d["bucket"] = d["CA total HT"].apply(lambda ca: "hi" if ca >= CA_THRESHOLD else "lo")
    stats["suspects"] = len(suspects)
    return d.sort_values("CA total HT", ascending=False), suspects, stats


def justification_for(row, code):
    for m in MODELS:
        if clean(row.get(f"code_marketing_propose__{m}")) == code:
            j = clean(row.get(f"justification__{m}"))
            if j:
                return j
    return ""


def model_proposals(row, labels, fallback):
    seen, out = set(), []
    for m in MODELS:
        code = clean(row.get(f"code_marketing_propose__{m}"))
        if code and code not in seen:
            seen.add(code)
            out.append(f"{code} – {label_for(code, labels, fallback)}")
    return "\n".join(out) or "(aucun modèle n'a proposé de code)"


def non_vas_reason(row):
    for m in MODELS:
        if not clean(row.get(f"code_marketing_propose__{m}")):
            j = clean(row.get(f"justification__{m}"))
            if j:
                return j
    return ""


# ---------------------------------------------------------------- layout
CONTEXT_COLS = [("Salon", 13), ("Produit (libellé catalogue)", 38), ("Dernière édition", 17),
                ("Nb éditions", 9), ("Nb ventes", 9), ("CA total HT (€)", 13)]


def table_spec(prio):
    """Columns after the context block: (header, width, kind)."""
    prio = SAME_AS.get(prio, prio)
    if prio == "moyenne":
        return [("Code marketing IA", 13, "info"), ("Nomenclature associée (IA)", 42, "info"),
                ("Pourquoi l'IA propose ce code", 40, "muted"),
                ("Ta décision", 22, "choice"), ("Bon code marketing (si autre)", 48, "code"),
                ("Code final", 14, "final")]
    if prio == "à vérifier":
        return [("Code marketing IA", 13, "info"), ("Nomenclature associée (IA)", 36, "info"),
                ("Code marketing référentiel", 13, "ref"), ("Nomenclature associée (référentiel)", 36, "ref"),
                ("Libellé déjà codé chez Comexposium", 28, "muted"),
                ("Ta décision", 22, "choice"), ("Bon code marketing (si autre)", 48, "code"),
                ("Code final", 14, "final")]
    if prio == NON_VAS:
        return [("Pourquoi l'IA dit « pas VAS »", 48, "muted"),
                ("Codes proposés par un modèle", 40, "muted"),
                ("Ta décision", 22, "choice"), ("Code marketing (si VAS)", 48, "code"),
                ("Code final", 14, "final")]
    return [("Codes proposés par les modèles (désaccord)", 52, "muted"),
            ("Produit VAS ?", 22, "choice"), ("Code marketing (si VAS)", 48, "code"),
            ("Code final", 14, "final")]


def as_int(v):
    return int(v) if pd.notna(v) else None


def row_values(prio, r, labels, fallback):
    ctx = [r["Salon"], clean(r["Produit"]), clean(r["Dernière édition"]),
           as_int(r["Nb d'éditions"]), as_int(r["Nb ventes"]), float(r["CA total HT"])]
    ia = clean(r["Code marketing"])
    if SAME_AS.get(prio, prio) == "moyenne":
        why = justification_for(r, ia)
        ref_label = clean(r.get("Libellé de référence"))
        if ref_label and clean(r.get("Code selon référentiel")) == ia:
            why = f"Déjà codé {ia} chez Comexposium : « {ref_label} ». " + why
        return ctx + [ia, label_for(ia, labels, fallback), why.strip()]
    if prio == "à vérifier":
        ref = clean(r["Code selon référentiel"])
        return ctx + [ia, label_for(ia, labels, fallback), ref, label_for(ref, labels, fallback),
                      clean(r["Libellé de référence"])]
    if prio == NON_VAS:
        proposals = model_proposals(r, labels, fallback)
        return ctx + [non_vas_reason(r), proposals.replace("(aucun modèle n'a proposé de code)", "")]
    return ctx + [model_proposals(r, labels, fallback)]


def final_formula(prio, row, col):
    """Code final = the code the reviewer's decision resolves to."""
    prio = SAME_AS.get(prio, prio)
    L = {k: get_column_letter(v) for k, v in col.items()}
    dec, new = f"{L['choice']}{row}", f"{L['code']}{row}"
    picked = f'IFERROR(LEFT({new},FIND(" ",{new})-1),{new})'
    other = f'IF({new}="","⚠ code à choisir",{picked})'
    if prio == "moyenne":
        return (f'=IF({dec}="OK",{L["ia"]}{row},IF({dec}="Pas un produit VAS","NON VAS",'
                f'IF({dec}="Autre code marketing",{other},"")))')
    if prio == "à vérifier":
        return (f'=IF({dec}="Code IA",{L["ia"]}{row},IF({dec}="Code référentiel",{L["ref"]}{row},'
                f'IF({dec}="Pas un produit VAS","NON VAS",IF({dec}="Autre code marketing",{other},""))))')
    if prio == NON_VAS:
        return (f'=IF({dec}="Confirmé : pas VAS","NON VAS",'
                f'IF({dec}="Oui, produit VAS",{other},""))')
    return (f'=IF({dec}="Non, pas un produit VAS","NON VAS",'
            f'IF({dec}="Oui, produit VAS",{other},""))')


def style_cell(c, kind):
    c.font = Font(name=FONT, size=10, color=C_MUTED if kind == "muted" else "11141A",
                  bold=kind == "final", italic=kind == "muted")
    c.alignment = WRAP_TOP
    c.border = BORDER
    if kind in ("choice", "code"):
        c.fill = PatternFill("solid", fgColor=C_INPUT)
    elif kind == "ref":
        c.fill = PatternFill("solid", fgColor=C_REF)


def write_sheet(ws, title, subset, labels, fallback, progress_refs, styles=PRIO_STYLE,
                subtitle=None):
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 90
    ws["A1"] = title
    ws["A1"].font = Font(name=FONT, size=15, bold=True, color=C_HEAD)
    ws["A2"] = ((subtitle or f"Produits vus pour la dernière fois entre {YEAR_MIN} et {YEAR_MAX}")
                + ", triés par CA décroissant. "
                "Remplis uniquement les cellules jaunes ; la colonne « Code final » se calcule seule.")
    ws["A2"].font = Font(name=FONT, size=10, italic=True, color=C_MUTED)

    widths = {}
    r0 = 4
    for prio, (name, color, hint) in styles.items():
        rows = subset[subset["Confiance"] == prio]
        spec = table_spec(prio)
        headers = CONTEXT_COLS + [(h, w) for h, w, _ in spec]
        kinds = ["ctx"] * len(CONTEXT_COLS) + [k for _, _, k in spec]
        ncol = len(headers)
        for i, (_, w) in enumerate(headers, start=1):
            widths[i] = max(widths.get(i, 0), w)

        band = ws.cell(row=r0, column=1, value=f"Priorité : {name}  ·  {len(rows)} ligne(s)")
        band.font = Font(name=FONT, size=12, bold=True, color="FFFFFF")
        for ci in range(1, ncol + 1):
            ws.cell(row=r0, column=ci).fill = PatternFill("solid", fgColor=color)
        ws.cell(row=r0 + 1, column=1, value=hint).font = Font(name=FONT, size=10, italic=True,
                                                              color=C_MUTED)
        hr = r0 + 2
        for ci, (h, _) in enumerate(headers, start=1):
            c = ws.cell(row=hr, column=ci, value=h)
            c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor=C_HEAD)
            c.alignment = Alignment(wrap_text=True, vertical="center")
            c.border = BORDER
        ws.row_dimensions[hr].height = 30

        col = {}
        offset = len(CONTEXT_COLS)
        for i, (_, _, k) in enumerate(spec, start=offset + 1):
            if k in ("choice", "code", "final"):
                col[k] = i
        col["ia"] = offset + 1
        if prio == "à vérifier":
            col["ref"] = offset + 3

        first = hr + 1
        if rows.empty:
            c = ws.cell(row=first, column=1, value="Aucune ligne dans ce périmètre.")
            c.font = Font(name=FONT, size=10, italic=True, color=C_MUTED)
            r0 = first + 3
            continue

        for n, (_, r) in enumerate(rows.iterrows()):
            rr = first + n
            vals = row_values(prio, r, labels, fallback)
            for ci in range(1, ncol + 1):
                c = ws.cell(row=rr, column=ci, value=vals[ci - 1] if ci <= len(vals) else None)
                style_cell(c, kinds[ci - 1])
            ws.cell(row=rr, column=6).number_format = '#,##0 €;-#,##0 €;"-"'
            ws.cell(row=rr, column=col["final"], value=final_formula(prio, rr, col))
        last = first + len(rows) - 1

        L = {k: get_column_letter(v) for k, v in col.items()}
        dv = DataValidation(type="list", formula1='"' + ",".join(CHOICES[SAME_AS.get(prio, prio)]) + '"',
                            allow_blank=True, showDropDown=False)
        dv.error, dv.errorTitle = "Choisis une valeur dans la liste.", "Décision"
        dv.add(f"{L['choice']}{first}:{L['choice']}{last}")
        ws.add_data_validation(dv)

        dvc = DataValidation(type="list", formula1="=ListeCodesVAS", allow_blank=True,
                             showDropDown=False, errorStyle="warning")
        dvc.promptTitle = "Code marketing"
        dvc.prompt = "Tape un bout du code ou du nom (ex. « badge », « BDD »), puis choisis dans la liste."
        dvc.showInputMessage = True
        dvc.errorTitle = "Code hors nomenclature"
        dvc.error = "Cette valeur n'est pas dans la nomenclature VAS. La garder quand même ?"
        dvc.add(f"{L['code']}{first}:{L['code']}{last}")
        ws.add_data_validation(dvc)

        rng_final = f"{L['final']}{first}:{L['final']}{last}"
        ws.conditional_formatting.add(rng_final, FormulaRule(
            formula=[f'LEFT({L["final"]}{first},1)="⚠"'],
            fill=PatternFill("solid", fgColor=C_TODO)))
        ws.conditional_formatting.add(rng_final, FormulaRule(
            formula=[f'AND({L["final"]}{first}<>"",LEFT({L["final"]}{first},1)<>"⚠")'],
            fill=PatternFill("solid", fgColor=C_OK)))
        # The code cell turns red when the decision needs a code that is still missing.
        need = ('OR($' + L["choice"] + f'{first}="Autre code marketing",$' + L["choice"]
                + f'{first}="Oui, produit VAS")')
        ws.conditional_formatting.add(f"{L['code']}{first}:{L['code']}{last}", FormulaRule(
            formula=[f'AND({need},{L["code"]}{first}="")'],
            fill=PatternFill("solid", fgColor=C_TODO)))

        progress_refs.append((ws.title, name, f"'{ws.title}'!{rng_final}", len(rows)))
        r0 = last + 3

    for i, w in widths.items():
        ws.column_dimensions[get_column_letter(i)].width = w


def write_nomenclature(wb, nom):
    ws = wb.create_sheet("Nomenclature")
    heads = [("Choix proposé dans la liste", 70), ("Code MKT", 11), ("Famille", 22),
             ("Sous-famille", 14), ("Sous-sous famille", 30), ("Produit", 34),
             ("Déclinaison 1", 34), ("Déclinaison 2", 30)]
    for ci, (h, w) in enumerate(heads, start=1):
        c = ws.cell(row=1, column=ci, value=h)
        c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=C_HEAD)
        ws.column_dimensions[get_column_letter(ci)].width = w
    for n, r in enumerate(nom.itertuples(), start=2):
        for ci, v in enumerate([r.liste, r.code, r.famille, r.sous_famille, r.ssf,
                                r.produit, r.decl1, r.decl2], start=1):
            ws.cell(row=n, column=ci, value=v).font = Font(name=FONT, size=10)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:H{len(nom) + 1}"
    wb.defined_names["ListeCodesVAS"] = DefinedName(
        "ListeCodesVAS", attr_text=f"Nomenclature!$A$2:$A${len(nom) + 1}")


def write_guide(ws, scope_lines, nomenclature_name, stats, counts, progress_refs, n_codes,
                split_by_ca=True, full=False):
    ws.sheet_view.showGridLines = False
    for letter, w in zip("ABCDE", (34, 26, 14, 14, 60)):
        ws.column_dimensions[letter].width = w
    ws["A1"] = "Revue des codes marketing VAS proposés par l'IA"
    ws["A1"].font = Font(name=FONT, size=16, bold=True, color=C_HEAD)
    lines = [
        "Comment remplir",
        "1. Ouvre un onglet, lis le produit et le code proposé avec sa nomenclature.",
        "2. Dans la colonne jaune « Ta décision », choisis une valeur dans la liste.",
        "3. Si le code n'est pas le bon : dans la colonne jaune du code, tape un bout du code ou du nom "
        "(« badge », « bannière », « BDD »…) : la liste se filtre, choisis la bonne ligne.",
        "4. « Code final » se remplit seul : vert = ligne traitée, rouge = il manque le code.",
        "",
        "Exemple : produit « Bannière emailing visiteurs », code IA BDDEM02 (emailing exposant). "
        "Décision « Autre code marketing », puis taper « emailing » et choisir "
        "« BDDEM01 – … Bannière dans emailing Visiteur ». Code final : BDDEM01.",
        "",
        "La recherche par saisie dans la liste nécessite Excel Microsoft 365 (Windows, Mac ou web). "
        "Sur une version plus ancienne, la flèche de la liste reste utilisable, et l'onglet "
        "« Nomenclature » peut se filtrer pour trouver un code.",
    ]
    for i, t in enumerate(lines, start=3):
        c = ws.cell(row=i, column=1, value=t)
        c.font = Font(name=FONT, size=11 if i > 3 else 12, bold=(i == 3), color="11141A")
        if i == 3 + 6:
            c.fill = PatternFill("solid", fgColor=C_INPUT)

    r = 3 + len(lines) + 1
    ws.cell(row=r, column=1, value="Avancement").font = Font(name=FONT, size=12, bold=True)
    r += 1
    for ci, h in enumerate(["Onglet", "Priorité", "Lignes", "Traitées"], start=1):
        c = ws.cell(row=r, column=ci, value=h)
        c.font = Font(name=FONT, size=10, bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=C_HEAD)
    first = r + 1
    for sheet, prio, rng, n in progress_refs:
        r += 1
        vals = [sheet, prio, n, f'=SUMPRODUCT((LEN({rng})>0)*(LEFT({rng},1)<>"⚠"))']
        for ci, v in enumerate(vals, start=1):
            ws.cell(row=r, column=ci, value=v).font = Font(name=FONT, size=10)
    r += 1
    ws.cell(row=r, column=1, value="Total").font = Font(name=FONT, size=10, bold=True)
    ws.cell(row=r, column=3, value=f"=SUM(C{first}:C{r - 1})").font = Font(name=FONT, size=10, bold=True)
    ws.cell(row=r, column=4, value=f"=SUM(D{first}:D{r - 1})").font = Font(name=FONT, size=10, bold=True)

    r += 2
    threshold = f"{CA_THRESHOLD:,}".replace(",", " ")
    ws.cell(row=r, column=1, value="Périmètre retenu").font = Font(name=FONT, size=12, bold=True)
    if full:
        scope = scope_lines + [
            f"Tous les produits du catalogue sont à revoir, y compris les codes jugés sûrs : "
            f"{stats['prio_total']} produits classés VAS (ou non tranchés) par l'IA, dont "
            f"{stats['ca_nul']} jamais vendus et {stats['ca_negatif']} remises (CA négatif), et "
            f"{stats['suspects']} produits classés hors VAS (onglet « Non-VAS (IA) »).",
            "CA = total HT des ventes rattachées au même libellé sur toutes les éditions du salon : "
            "c'est un plancher, une partie des ventes ne se rattache à aucun libellé.",
            f"Liste de codes : {nomenclature_name} ({n_codes} codes).",
        ]
    else:
        scope = scope_lines + [
            f"Lignes en priorité Moyen / À vérifier / Bas : {stats['prio_total']}.",
            f"Dont produits vus pour la dernière fois entre {YEAR_MIN} et {YEAR_MAX} : {stats['apres_annees']}.",
            f"Écartées : {stats['ca_nul']} lignes sans aucune vente (CA = 0) et {stats['ca_negatif']} "
            "remises ou avoirs (CA négatif).",
            f"Restent {counts} lignes à revoir."
            + (f" Seuil CA : {threshold} € HT (le seuil pile tombe dans l'onglet « CA > »)."
               if split_by_ca else ""),
            f"Onglet « Non-VAS à confirmer » : {stats['suspects']} produit(s) classé(s) hors VAS par "
            f"l'IA, avec au moins {threshold} € de CA et un libellé de visibilité générique "
            "(visibilité, sponsoring, partenariat, publicité…).",
            "CA = total HT des ventes rattachées au libellé sur le salon : c'est un plancher, une partie "
            "des ventes ne se rattache à aucun libellé.",
            f"Liste de codes : {nomenclature_name} ({n_codes} codes). Un code signalé « ⚠ absent de la "
            "nomenclature de référence » vient de la liste utilisée par l'IA.",
        ]
    for t in scope:
        r += 1
        ws.cell(row=r, column=1, value=t).font = Font(name=FONT, size=10, color=C_MUTED)


def parse_args(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("results", type=Path, help="CSV final du pipe (après référentiel et ventes)")
    p.add_argument("--out", type=Path, required=True, help="Classeur Excel à écrire (jamais écrasé)")
    p.add_argument("--label", default="Candidats", help="Préfixe des onglets (ex. « Wine Paris »)")
    p.add_argument("--salon", default=None,
                   help="Nom de salon affiché sur toutes les lignes ; sinon colonne « Salon d'origine »")
    p.add_argument("--salons", default=None,
                   help="Ne garder que ces salons (salon_nom du lake, séparés par « ; ») ; requiert --perimeter")
    p.add_argument("--perimeter", type=Path, default=None,
                   help="CSV salon,lib,ca écrit à la construction de l'entrée (CA par salon)")
    p.add_argument("--scope", action="append", default=[],
                   help="Ligne de description du périmètre pour le mode d'emploi (répétable)")
    p.add_argument("--nomenclature-xlsx", type=Path, default=None,
                   help="Nomenclature métier pour la liste déroulante ; défaut : nomenclature_vas.csv du pipe")
    p.add_argument("--nomenclature-sheet", default=0)
    p.add_argument("--nomenclature-header", type=int, default=4,
                   help="Ligne d'en-tête de la feuille (4 pour le fichier CXPM mai 2024, 0 pour un tableau salon)")
    p.add_argument("--nomenclature-name", default=None, help="Nom de la nomenclature dans le mode d'emploi")
    p.add_argument("--no-ca-split", action="store_true",
                   help="Un seul onglet de revue au lieu de deux par tranche de CA (peu de lignes)")
    p.add_argument("--full-catalogue", action="store_true",
                   help="Catalogue jamais validé : tout part en revue (codes sûrs, produits non vendus, "
                        "tous les non-VAS)")
    p.add_argument("--no-non-vas-sheet", action="store_true", help="Ne pas ajouter l'onglet « Non-VAS à confirmer »")
    args = p.parse_args(argv)
    if args.salons and not args.perimeter:
        p.error("--salons requiert --perimeter")
    return args


def main(argv=None):
    args = parse_args(argv)
    if args.out.exists():
        raise SystemExit(f"{args.out} existe déjà, rien n'est écrasé.")
    nom, labels, fallback = load_nomenclature(args.nomenclature_xlsx, args.nomenclature_sheet,
                                              args.nomenclature_header)
    rows, suspects, stats = load_rows(args)
    wb = Workbook()
    guide = wb.active
    guide.title = "Mode d'emploi"
    progress = []
    if args.no_ca_split:
        buckets = [(None, "")]
    else:
        buckets = [("hi", f" CA > {CA_THRESHOLD}"), ("lo", f" 0 < CA < {CA_THRESHOLD}")]
    for bucket, suffix in buckets:
        name = f"{args.label}{suffix}"[:31]
        ws = wb.create_sheet(name)
        subset = rows if bucket is None else rows[rows["bucket"] == bucket]
        if args.full_catalogue:
            write_sheet(ws, name, subset, labels, fallback, progress, styles=FULL_STYLE,
                        subtitle="Tous les produits du catalogue classés VAS par l'IA")
        else:
            write_sheet(ws, name, subset, labels, fallback, progress)
        print(name, subset["Confiance"].value_counts().to_dict())
    if not args.no_non_vas_sheet:
        title = "Non-VAS (IA)" if args.full_catalogue else "Non-VAS à confirmer"
        ws = wb.create_sheet(title)
        write_sheet(ws, title, suspects, labels, fallback, progress,
                    styles=FULL_NON_VAS_STYLE if args.full_catalogue else NON_VAS_STYLE,
                    subtitle="Tous les produits du catalogue classés hors VAS par l'IA"
                    if args.full_catalogue else None)
        print("Non-VAS à confirmer", len(suspects))
    write_nomenclature(wb, nom)
    name = args.nomenclature_name or (args.nomenclature_xlsx.stem if args.nomenclature_xlsx
                                      else "nomenclature du pipe")
    counts = len(rows) + (0 if args.no_non_vas_sheet else len(suspects))
    write_guide(guide, args.scope, name, stats, counts, progress, len(nom),
                split_by_ca=not args.no_ca_split, full=args.full_catalogue)
    wb.calculation.fullCalcOnLoad = True
    args.out.parent.mkdir(parents=True, exist_ok=True)
    wb.save(args.out)
    print("stats", stats, "rows", len(rows), "->", args.out)


if __name__ == "__main__":
    sys.exit(main())
