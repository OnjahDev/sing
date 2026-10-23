"""Port de ``datascience/src/dataset.py`` : datalake → ``raw`` → ``interim``.

Logique d'enrichissement / agrégation reprise **verbatim** ; seules les sources (les
``pd.read_sql`` deviennent le module :mod:`datalake`) et les chemins (littéraux ``data/...``
remplacés par les helpers de :class:`~vas_recommender.config.Config`) changent. Le mapping
``prediction_codemarketing.csv`` est lu depuis ``config.codemarketing_csv`` (versionné dans
``data/input``). Toutes les lignes du mapping sont utilisées (parité v1 — pas de filtre ``vote``),
mais uniquement en dernier recours pour les produits absents du référentiel salon (voir
:func:`enrich_code_marketing`).
"""

from __future__ import annotations

import logging

import pandas as pd

from . import datalake
from .config import (
    CODE_STAND_NU,
    CODE_STAND_NU_LEGACY,
    STATUS_EXPOSANTS_CIBLES,
    Config,
    history_exclude_regex,
    parse_session_year,
)
from .exhibitor_profile_enrichment import enrich_exposants_cible_profile_columns

log = logging.getLogger(__name__)


def _with_edition_year(df_hist: pd.DataFrame) -> pd.DataFrame:
    """Ajoute la colonne ``annee`` (millésime de l'édition) à un historique de ventes.

    Les lignes dont le libellé de session n'a pas d'année lisible sont écartées avec
    un avertissement plutôt que de faire planter le run : une édition inconnue ne peut
    pas entrer dans le calcul « édition précédente ».
    """
    annee = df_hist["SESSION"].map(parse_session_year)
    sans_annee = annee.isna()
    if sans_annee.any():
        log.warning(
            "%d ligne(s) d'historique écartée(s), année de session illisible : %s",
            int(sans_annee.sum()),
            sorted(df_hist.loc[sans_annee, "SESSION"].dropna().astype(str).unique()),
        )
    df_hist = df_hist[~sans_annee].copy()
    df_hist["annee"] = annee[~sans_annee].astype(int)
    return df_hist

# Renommage lake → colonnes stables exportées dans catalogue_vas_26.csv (clés insensibles à la casse).
_CATALOGUE_LAKE_RENAMES: dict[str, str] = {
    "descriptif": "descriptif_fr",
    "descriptif_en": "descriptif_en",
    "libelle_en": "libelle_en",
    "x_libelle_court_en": "libelle_court_en",
    # Champs VAS Klipso (créés 2026-06, dispo dans mvp_ai_vas_produit pour tous les salons).
    "x_DatelimitecommandeVAS": "date_limite_commande_vas",
    "x_KPIdigitaux": "kpi_digitaux",
    "x_MargeinterneVAS": "marge_interne_vas",
}

# Colonne date du catalogue normalisée en ISO (``YYYY-MM-DD``) à l'export, pour un parsing stable côté import.
_CATALOGUE_DATE_COLUMNS: tuple[str, ...] = ("date_limite_commande_vas",)


def _find_column(df: pd.DataFrame, name: str) -> str | None:
    """Retourne le nom réel de la colonne ``name`` (comparaison insensible à la casse)."""
    target = name.casefold()
    for col in df.columns:
        if str(col).casefold() == target:
            return col
    return None


def _normalize_catalogue_columns(df: pd.DataFrame) -> pd.DataFrame:
    """Alias ``produit_id_kli`` et renomme les champs descriptifs du lake."""
    out = df.copy()

    if "produit_id_kli" not in out.columns:
        tarif_col = _find_column(out, "tarif_id_kli")
        if tarif_col is not None:
            out = out.rename(columns={tarif_col: "produit_id_kli"})

    rename_map: dict[str, str] = {}
    for lake_name, export_name in _CATALOGUE_LAKE_RENAMES.items():
        actual = _find_column(out, lake_name)
        if actual is not None and actual != export_name:
            rename_map[actual] = export_name
    if rename_map:
        out = out.rename(columns=rename_map)

    # Date(s) métier → ISO ``YYYY-MM-DD`` (cellules invalides/vides → NaT → cellule vide au CSV).
    for date_col in _CATALOGUE_DATE_COLUMNS:
        if date_col in out.columns:
            out[date_col] = pd.to_datetime(out[date_col], errors="coerce").dt.strftime("%Y-%m-%d")

    text_cols = ["descriptif_fr", "descriptif_en", "libelle_en", "libelle_court_en"]
    present = [c for c in text_cols if c in out.columns]
    if present:
        has_text = pd.Series(False, index=out.index)
        for col in present:
            has_text = has_text | (out[col].notna() & (out[col].astype(str).str.strip() != ""))
        with_text = int(has_text.sum())
        log.info(
            "Catalogue : %d/%d produit(s) avec au moins un libellé/descriptif lake (%s)",
            with_text,
            len(out),
            ", ".join(present),
        )

    return out


def _not_marked_for_deletion(df: pd.DataFrame) -> pd.Series:
    """Lignes dont le compte SF *et* le contact SF ne sont pas marqués à supprimer.

    ``mvp_ai_vas_prospection`` expose désormais ``Compte a supprimer`` / ``Contact a
    supprimer`` (bit) — un compte/contact SF fusionné ou obsolète reste dans la vue
    (l'opportunité historique n'est pas purgée) mais ne doit plus ressortir comme
    exposant cible. Colonnes optionnelles (dégradation gracieuse → aucune exclusion
    si absentes, ex. lake pas encore à jour).
    """
    mask = pd.Series(True, index=df.index)
    for col in ("Compte a supprimer", "Contact a supprimer"):
        if col in df.columns:
            mask &= ~df[col].astype("boolean").fillna(False).astype(bool)
    return mask


def deleted_sf_account_ids(df_prospection: pd.DataFrame, session_cible: str) -> list[str]:
    """Id SF compte (``001…``) marqués à supprimer (compte ou contact) sur l'édition cible.

    Distinct de :func:`_not_marked_for_deletion` (qui exclut ces comptes d'``exposants_cible.csv``) :
    sert à faire redescendre l'info au back pour qu'il *soft-delete* (``Exhibitor.deleted``)
    les exposants déjà importés en base sous ces id — un compte réhabilité côté SF ressort
    naturellement de cette liste et repasse ``deleted=false`` au prochain import.
    """
    required = {"Session", "ID SF compte"}
    if df_prospection.empty or not required.issubset(df_prospection.columns):
        return []
    df_session = df_prospection[df_prospection["Session"] == session_cible]
    flagged = df_session[~_not_marked_for_deletion(df_session)]
    ids = flagged["ID SF compte"].astype(str).str.strip()
    ids = ids[ids.ne("") & ids.ne("nan")]
    return sorted(ids.unique().tolist())


def merge_catalogue_enrichissement(
    df_catalogue: pd.DataFrame, df_enrichissement: pd.DataFrame
) -> pd.DataFrame:
    """Fusionne le CSV d'enrichissement métier dans le catalogue datalake.

    Clé de jointure : ``produit_code_kli`` (left join, on garde tout le catalogue).

    - Colonnes communes (hors clé et hors ``stock``) : le CSV **écrase** le datalake.
    - ``stock`` : **coalesce par produit** — la valeur du CSV prime, le datalake sert de
      repli. Un produit absent du CSV (ou à cellule ``stock`` vide) garde donc le stock
      du datalake ; un produit sans stock nulle part reste à ``NaN``.
    """
    cols_communes = [
        c
        for c in df_enrichissement.columns
        if c not in {"produit_code_kli", "stock"} and c in df_catalogue.columns
    ]
    base = df_catalogue.drop(columns=cols_communes) if cols_communes else df_catalogue
    merged = base.merge(
        df_enrichissement, on="produit_code_kli", how="left", suffixes=("", "_csv")
    )
    if "stock_csv" in merged.columns:
        stock_csv = pd.to_numeric(merged["stock_csv"], errors="coerce")
        if "stock" in merged.columns:
            stock_lake = pd.to_numeric(merged["stock"], errors="coerce")
            merged["stock"] = stock_csv.combine_first(stock_lake)
        else:
            merged["stock"] = stock_csv
        merged = merged.drop(columns=["stock_csv"])
    return merged


def _session_key_series(df_articles: pd.DataFrame) -> pd.Series:
    """WORKAROUND(session_nom_gc-null): clé de session repliée sur ``session_nom`` quand
    ``session_nom_gc`` est vide/NULL dans le lake (ex. RETROMOBILE 2027, où session_nom_gc
    est NULL mais session_nom="RETROMOBILE 2027"). ROLLBACK dès que dwh.mvp_ai_vas_produit
    est propre : réutiliser ``session_nom_gc`` seul.
    Voir knowledge/TODO_FIX_NO_SESSION_NOM_GC.md
    """
    gc = df_articles["session_nom_gc"].replace("", None)
    if "session_nom" in df_articles.columns:
        return gc.fillna(df_articles["session_nom"])
    return gc


def _normalized_session(series_or_value):
    """Normalisation casse/espaces pour comparer une clé de session (WORKAROUND ci-dessus :
    session_nom peut différer en casse de session_nom_gc, ex. « Rétromobile » vs « RETROMOBILE »)."""
    if isinstance(series_or_value, pd.Series):
        return series_or_value.astype("string").str.strip().str.casefold()
    return str(series_or_value).strip().casefold()


def _code_marketing_catalogue_map(df_articles: pd.DataFrame) -> pd.Series:
    """Code marketing par nom de produit, tel que déclaré dans le référentiel produit du
    salon (``dwh.mvp_ai_vas_produit``, déjà scopé à la marque cible par ``fetch_articles``).

    Un nom présent avec un code vide sur toutes ses éditions reste à ``None`` (produit
    explicitement hors VAS) ; un nom absent du référentiel n'apparaît pas dans l'index."""
    catalogue = df_articles[["article_nom", "code_marketing"]].copy()
    catalogue["code_marketing"] = catalogue["code_marketing"].replace("", None)
    return catalogue.groupby("article_nom")["code_marketing"].first()


def enrich_code_marketing(
    df_ventes: pd.DataFrame,
    df_articles: pd.DataFrame,
    code_marketing_map: pd.Series,
) -> pd.Series:
    """Classe chaque ligne de vente VAS / hors-VAS.

    Priorité : ``Code marketing`` brut de la ligne > référentiel produit du salon
    (``dwh.mvp_ai_vas_produit``, scopé à la marque cible — fait autorité, y compris quand
    il classe explicitement un produit hors VAS via un code vide) > prédiction par nom
    ``code_marketing_map`` (mapping cross-salon), en dernier recours et uniquement pour
    les produits absents du référentiel.

    Sans ce garde-fou, un libellé générique (« Remise m² », « 3 faces »...) réutilisé par
    un autre salon dans le mapping cross-salon peut faire basculer en VAS une remise
    commerciale du salon cible, faisant passer son CA VAS N-1 en négatif alors que le
    référentiel du salon la classe explicitement hors VAS (cas réel : FISKENS / RETROMOBILE
    2026, ``Remise m²`` + ``3 faces`` prédits VOPEM01/VCPPP01 par le CSV cross-salon alors
    que le référentiel Rétromobile les liste avec un code marketing vide)."""
    code_marketing_catalogue = _code_marketing_catalogue_map(df_articles)
    nom_produit = df_ventes["Nom du produit"]
    raw = df_ventes["Code marketing"].replace("", None)
    from_catalogue = nom_produit.map(code_marketing_catalogue)
    known_in_catalogue = nom_produit.isin(code_marketing_catalogue.index)
    from_prediction = nom_produit.map(code_marketing_map).where(~known_in_catalogue)
    return raw.combine_first(from_catalogue).combine_first(from_prediction)


def select_catalogue_edition(
    df_articles: pd.DataFrame,
    session_cible: str,
) -> str | None:
    """Édition de référence pour le catalogue, STRICTEMENT scopée à l'édition cible.

    Renvoie ``session_cible`` si elle porte au moins un produit avec code marketing,
    sinon ``None`` (catalogue vide). **Aucun repli sur une édition antérieure** :
    décision produit — tant que le référentiel produits du lake n'est pas alimenté pour
    l'édition cible, le salon n'affiche aucun produit. Un repli N-1 réutiliserait les
    GUID Klipso (``produit_id_kli``) de l'édition précédente, ce qui rattacherait le
    catalogue de l'édition antérieure au nouveau salon à l'import.

    Le périmètre est déjà restreint au salon par ``fetch_articles`` (référentiel
    ``dwh.dim_salon_v2``) : toutes les éditions de ``df_articles`` sont du même salon.
    """
    cm_ok = df_articles["code_marketing"].replace("", None).notna()
    # WORKAROUND(session_nom_gc-null): repli session_nom + comparaison normalisée (casse).
    # ROLLBACK : `session_col = df_articles["session_nom_gc"]` + égalité stricte.
    session_col = _normalized_session(_session_key_series(df_articles))
    match = (session_col == _normalized_session(session_cible)).fillna(False)
    if (match & cm_ok).any():
        return session_cible
    return None


#: Interim file listing the target-edition products withdrawn in Klipso (ticket #46),
#: read by the back import to deactivate products already in the database.
RETIRED_PRODUCTS_CSV = "catalogue_produits_retires.csv"
RETIRED_PRODUCTS_COLUMNS: tuple[str, ...] = ("produit_code_kli", "produit_id_kli")


def _klipso_retired_mask(df_articles: pd.DataFrame) -> pd.Series:
    """``True`` for a product flagged invisible front AND back in Klipso.

    The flag is computed by the datalake query (``klipso_retire``). A missing column
    (older raw extract) or a missing value means "not withdrawn": a product is never
    hidden on a guess."""
    col = _find_column(df_articles, "klipso_retire")
    if col is None:
        return pd.Series(False, index=df_articles.index)
    values = pd.to_numeric(df_articles[col], errors="coerce").fillna(0)
    return values.astype(int) == 1


def split_catalogue_edition(
    df_articles: pd.DataFrame,
    session_cible: str,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Target-edition catalogue, and the target-edition products withdrawn in Klipso.

    Catalogue = rows of the target edition with a code marketing, minus the products
    flagged invisible front AND back (ticket #46). Invisible front only or back only
    stays in the catalogue. Withdrawn = every target-edition row flagged front AND back,
    with or without a code marketing, so the import can deactivate them."""
    # WORKAROUND(session_nom_gc-null): same fallback + normalisation as select_catalogue_edition.
    # ROLLBACK: `(df_articles["session_nom_gc"] == session_cible)`.
    session_key = _normalized_session(_session_key_series(df_articles))
    in_edition = (session_key == _normalized_session(session_cible)).fillna(False)
    has_code = df_articles["code_marketing"].replace("", None).notna()
    retired = _klipso_retired_mask(df_articles)
    catalogue = df_articles[in_edition & has_code & ~retired].copy()
    withdrawn = df_articles[in_edition & retired].copy()
    return catalogue, withdrawn


def _retired_products_frame(df_withdrawn: pd.DataFrame) -> pd.DataFrame:
    """Keys of the withdrawn products, one row per product code."""
    out = _normalize_catalogue_columns(df_withdrawn) if not df_withdrawn.empty else df_withdrawn
    frame = pd.DataFrame(
        {c: out[c] if c in out.columns else pd.Series(dtype=object) for c in RETIRED_PRODUCTS_COLUMNS}
    )
    frame = frame[frame["produit_code_kli"].notna()]
    frame["produit_code_kli"] = frame["produit_code_kli"].astype(str).str.strip()
    frame = frame[frame["produit_code_kli"] != ""]
    return frame.drop_duplicates("produit_code_kli").reset_index(drop=True)


def run_extract(config: Config) -> None:
    config.ensure_dirs()
    session_cible = config.session_cible

    # 1-3. Extractions datalake (ventes / prospection / référentiel articles)
    conn = datalake.connect(config)
    try:
        df_ventes = datalake.fetch_ventes(conn, config)
        df_prospection = datalake.fetch_prospection(conn, config)
        df_articles = datalake.fetch_articles(conn, config)
        df_calypso = datalake.fetch_calypso(conn, config)
        dossier_ids = (
            df_calypso["dossier_id_kli"].astype(str).str.strip().tolist()
            if not df_calypso.empty and "dossier_id_kli" in df_calypso.columns
            else []
        )
        df_dossier_exp = datalake.fetch_dossier_exp_klipso(conn, dossier_ids)
    finally:
        conn.close()
    log.info(
        "Datalake : ventes=%d, prospection=%d, articles=%d, calypso=%d, dossier_exp_klipso=%d",
        len(df_ventes),
        len(df_prospection),
        len(df_articles),
        len(df_calypso),
        len(df_dossier_exp),
    )

    # Garde anti-vide : si une table essentielle est vide, le datalake est probablement
    # en plein rafraîchissement ETL (ex. job lancé à minuit UTC). On échoue ICI avec un
    # message clair plutôt que de laisser planter recommendation.py sur une colonne
    # absente (KeyError 'qty_globale') quelques étapes plus loin.
    empty = [
        name
        for name, df in (
            ("ventes", df_ventes),
            ("prospection", df_prospection),
            ("articles", df_articles),
        )
        if df.empty
    ]
    if empty:
        raise RuntimeError(
            f"Datalake incomplet (table(s) vide(s) : {', '.join(empty)}) — "
            "rafraîchissement ETL en cours ? Extraction abandonnée. "
            "Vérifier l'heure du job par rapport à la fenêtre de refresh du datalake."
        )

    df_ventes.to_csv(config.raw_path("ventes.csv"), index=False)
    df_prospection.to_csv(config.raw_path("prospection.csv"), index=False)
    df_articles.to_csv(config.raw_path("articles.csv"), index=False)

    # 4. Enrichissement du code marketing
    # Priorité : code marketing brut > référentiel produit du salon (df_articles, fait
    # autorité) > prédiction cross-salon (fallback, produits absents du référentiel
    # seulement). Voir enrich_code_marketing().
    codemarketing_path = config.codemarketing_csv
    if not codemarketing_path.is_file():
        raise FileNotFoundError(
            f"prediction_codemarketing.csv global introuvable : {codemarketing_path} "
            "(attendu sous data/input/prediction_codemarketing.csv — "
            "override via VAS_RECOMMENDER_CODEMARKETING_CSV)."
        )
    df_codemarketing = pd.read_csv(codemarketing_path)
    code_marketing_map = (
        df_codemarketing.drop_duplicates("nom_produit")
        .set_index("nom_produit")["code_marketing"]
    )

    df_ventes_interim = df_ventes.copy()
    df_ventes_interim["code_marketing_enriched"] = enrich_code_marketing(
        df_ventes_interim, df_articles, code_marketing_map
    )
    df_ventes_interim.to_csv(config.interim_path("ventes_interim.csv"), index=False)

    # 5. Catalogue VAS — STRICTEMENT scopé à l'édition cible (décision produit : pas de
    # repli N-1). Une nouvelle édition peut ne pas encore exister dans le référentiel
    # produits du lake : le filtre cible donne alors 0 ligne → catalogue vide → import
    # Postgres à 0 produit. C'est volontaire ; l'import et le provisioning des groupes
    # (`allowEmpty`) tolèrent un catalogue vide. Les ventes/historique restent scopés sur
    # la cible en 5c.
    edition_catalogue = select_catalogue_edition(df_articles, session_cible)
    if edition_catalogue is None:
        log.warning(
            "Édition cible %r absente du référentiel produits (aucun produit avec code "
            "marketing) — catalogue vide, pas de repli sur l'édition antérieure.",
            session_cible,
        )
    # Products invisible front AND back in Klipso: dropped from the catalogue (hence from
    # recommendations and scores), listed apart so the import deactivates them (#46).
    df_catalogue_26, df_retires = split_catalogue_edition(df_articles, session_cible)
    df_retires_out = _retired_products_frame(df_retires)
    df_retires_out.to_csv(config.interim_path(RETIRED_PRODUCTS_CSV), index=False)
    log.info(
        "Produits retirés dans Klipso (invisibles front + back) sur l'édition cible : %d "
        "(exclus du catalogue, à masquer à l'import)",
        len(df_retires_out),
    )

    # 5b. Stock : base = datalake, surchargé au niveau produit par le CSV métier si présent.
    # Le datalake porte un `stock` partiellement renseigné ; le CSV optionnel (per-session)
    # corrige/complète par produit. Le `stock_disponible` du datalake est vide → on l'écarte
    # (recalculé en 5c). Le CSV apporte aussi des colonnes nouvelles (marge, objectifs, …).
    df_catalogue_26 = df_catalogue_26.drop(columns=["stock_disponible"], errors="ignore")
    enrichissement_path = config.catalogue_enrichissement_csv
    if enrichissement_path.exists():
        df_enrichissement = pd.read_csv(enrichissement_path, encoding="utf-8-sig")
        df_catalogue_26 = merge_catalogue_enrichissement(df_catalogue_26, df_enrichissement)
        log.info(
            "Enrichissement catalogue depuis %s (%d colonnes ; stock CSV prioritaire, datalake en repli)",
            enrichissement_path.name,
            len(df_enrichissement.columns) - 1,
        )
    else:
        log.info(
            "Pas de CSV d'enrichissement (%s) — stock issu du datalake uniquement.",
            enrichissement_path,
        )
    # Colonne stock numérique garantie (NaN si ni datalake ni CSV) → pas de KeyError en 5c.
    if "stock" not in df_catalogue_26.columns:
        df_catalogue_26["stock"] = pd.NA
    df_catalogue_26["stock"] = pd.to_numeric(df_catalogue_26["stock"], errors="coerce")

    # 5c. stock_disponible = stock - ventes réelles de la session par produit
    vendu_26 = (
        df_ventes[df_ventes["SESSION"] == session_cible]
        .groupby("Id klipso du produit")["Quantité commandée"]
        .sum()
        .rename("quantite_vendu_silmo_26")
        .reset_index()
        .rename(columns={"Id klipso du produit": "produit_code_kli"})
    )
    df_catalogue_26 = df_catalogue_26.merge(vendu_26, on="produit_code_kli", how="left")
    df_catalogue_26["quantite_vendu_silmo_26"] = df_catalogue_26["quantite_vendu_silmo_26"].fillna(0)
    df_catalogue_26["stock_disponible"] = df_catalogue_26["stock"] - df_catalogue_26["quantite_vendu_silmo_26"]

    df_catalogue_26 = _normalize_catalogue_columns(df_catalogue_26)
    df_catalogue_26.to_csv(config.interim_path("catalogue_vas_26.csv"), index=False)

    # 6. Exposants cible
    df_exposants_cible = df_prospection[
        (df_prospection["Session"] == session_cible)
        & (df_prospection["Etat de prospection"].isin(STATUS_EXPOSANTS_CIBLES))
        & _not_marked_for_deletion(df_prospection)
    ].copy()

    deleted_ids = deleted_sf_account_ids(df_prospection, session_cible)
    pd.DataFrame({"ID SF compte": deleted_ids}).to_csv(
        config.interim_path("comptes_a_supprimer.csv"), index=False
    )
    log.info("Comptes SF marqués à supprimer (édition cible) : %d", len(deleted_ids))

    # CA/surface de stand *demandés* par l'exposant au niveau de l'opportunité Salesforce
    # (indépendant de toute commande déjà enregistrée) — repli pour les comptes pas encore
    # inscrits dans le calcul de potentiel_vas (priorisation.py).
    for _src, _dst in (("CA", "ca_demandee"), ("Surface", "surface_demandee")):
        if _src in df_exposants_cible.columns:
            df_exposants_cible[_dst] = pd.to_numeric(df_exposants_cible[_src], errors="coerce")
        else:
            df_exposants_cible[_dst] = pd.NA

    df_26 = df_ventes_interim[df_ventes_interim["SESSION"] == session_cible]

    ca_hors_vas = (
        df_26[df_26["code_marketing_enriched"].isna()]
        .groupby("Compte")["CA commandé HT"]
        .sum()
        .rename("ca_hors_vas")
    )
    ca_vas = (
        df_26[df_26["code_marketing_enriched"].notna()]
        .groupby("Compte")["CA commandé HT"]
        .sum()
        .rename("ca_vas")
    )
    surface_stand_nu = (
        df_26[df_26["code analytique du produit"] == CODE_STAND_NU]
        .groupby("Compte")["Quantité commandée"]
        .sum()
        .rename("surface_stand_nu")
    )

    # Éditions sœurs (autres villes) à exclure de l'historique — configurable par
    # session (groups-config.json:historyExcludePatterns ; défaut legacy SILMO).
    exclude_regex = history_exclude_regex(config)
    not_edition_soeur = (
        ~df_ventes_interim["SESSION"].str.contains(exclude_regex, case=False, na=False)
        if exclude_regex
        else pd.Series(True, index=df_ventes_interim.index)
    )

    df_hist_stand = df_ventes_interim[
        (df_ventes_interim["SESSION"] != session_cible)
        & (df_ventes_interim["code analytique du produit"].isin({CODE_STAND_NU, CODE_STAND_NU_LEGACY}))
        & not_edition_soeur
    ].copy()
    df_hist_stand = _with_edition_year(df_hist_stand)
    # Surface réelle si qty > 1 ; sinon extraire du nom ("12 m²", "6m²"...).
    surface_from_qty = df_hist_stand["Quantité commandée"].where(
        df_hist_stand["Quantité commandée"] > 1
    )
    surface_from_name = (
        df_hist_stand["Nom du produit"].str.extract(r"(\d+)\s*m", expand=False).astype(float)
    )
    df_hist_stand["surface"] = surface_from_qty.fillna(surface_from_name)
    stand_nu_hist_agg = (
        df_hist_stand.groupby(["Compte", "annee"])["surface"].sum(min_count=1).reset_index()
    )
    idx_max = stand_nu_hist_agg.groupby("Compte")["annee"].idxmax()
    stand_nu_prec = stand_nu_hist_agg.loc[idx_max].rename(
        columns={"surface": "surface_stand_nu_prec"}
    )

    df_hist_ca = df_ventes_interim[
        (df_ventes_interim["SESSION"] != session_cible)
        & not_edition_soeur
    ].copy()
    df_hist_ca = _with_edition_year(df_hist_ca)
    df_hist_ca["_ca_hors_vas"] = df_hist_ca["CA commandé HT"].where(
        df_hist_ca["code_marketing_enriched"].isna(), 0
    )
    df_hist_ca["_ca_vas"] = df_hist_ca["CA commandé HT"].where(
        df_hist_ca["code_marketing_enriched"].notna(), 0
    )
    ca_hist_agg = (
        df_hist_ca.groupby(["Compte", "annee"])
        .agg(ca_hors_vas_prec=("_ca_hors_vas", "sum"), ca_vas_prec=("_ca_vas", "sum"))
        .reset_index()
    )
    idx_max_ca = ca_hist_agg.groupby("Compte")["annee"].idxmax()
    ca_prec = ca_hist_agg.loc[idx_max_ca].rename(columns={"annee": "annee_participation_prec"})

    df_exposants_cible = (
        df_exposants_cible
        .merge(ca_hors_vas, on="Compte", how="left")
        .merge(ca_vas, on="Compte", how="left")
        .merge(surface_stand_nu, on="Compte", how="left")
        .merge(stand_nu_prec[["Compte", "surface_stand_nu_prec"]], on="Compte", how="left")
        .merge(
            ca_prec[["Compte", "ca_hors_vas_prec", "ca_vas_prec", "annee_participation_prec"]],
            on="Compte",
            how="left",
        )
    )
    df_exposants_cible[["ca_hors_vas", "ca_vas", "surface_stand_nu"]] = df_exposants_cible[
        ["ca_hors_vas", "ca_vas", "surface_stand_nu"]
    ].fillna(0)

    df_exposants_cible = enrich_exposants_cible_profile_columns(
        df_exposants_cible,
        df_ventes=df_ventes,
        df_calypso=df_calypso,
        df_dossier_exp=df_dossier_exp,
        session_cible=session_cible,
        session_code_analytique=config.session_code_analytique,
    )
    with_calypso = int((df_exposants_cible["Identifiant dossier Calypso"].astype(str).str.strip() != "").sum())
    with_klipso_societe = int(
        (df_exposants_cible["Id société Klipso"].astype(str).str.strip() != "").sum()
    )
    with_klipso_contact = int(
        (
            df_exposants_cible["Id contact participation Klipso"]
            .astype(str)
            .str.strip()
            != ""
        ).sum()
    )
    with_editions = int((df_exposants_cible["Nb éditions"].astype(str).str.strip() != "").sum())
    with_fidelity = int((df_exposants_cible["Fidélité"].astype(str).str.strip() != "").sum())
    log.info(
        "Profil exposant cible : %d dossier(s) Calypso, %d société(s) Klipso, "
        "%d contact(s) participation Klipso, %d nb éditions, %d fidélité(s) renseigné(s)",
        with_calypso,
        with_klipso_societe,
        with_klipso_contact,
        with_editions,
        with_fidelity,
    )

    # Contrat CSV prospection (consommé par le back → Exhibitor.prospectionState /
    # requestedSurfaceSqm). `Etat de prospection` provient du SELECT * de la vue ; on
    # garantit aussi `Surface demandée`, que Salesforce n'expose pas encore dans tous les
    # cas — colonne vide alors (dégradation gracieuse → null côté back).
    for prospection_col in ("Etat de prospection", "Surface demandée"):
        if prospection_col not in df_exposants_cible.columns:
            df_exposants_cible[prospection_col] = ""

    df_exposants_cible.to_csv(config.interim_path("exposants_cible.csv"), index=False)

    # 7. Historique ventes des exposants cible
    comptes_cible = df_exposants_cible["Compte"].unique()
    df_historiques_ventes = df_ventes_interim[
        df_ventes_interim["Compte"].isin(comptes_cible)
        & df_ventes_interim["code_marketing_enriched"].notna()
    ]
    df_historiques_ventes.to_csv(
        config.interim_path("historiques_ventes_exposants_cible.csv"), index=False
    )
    log.info(
        "Extract terminé : %d exposants cible, %d lignes d'historique (interim → %s)",
        len(df_exposants_cible),
        len(df_historiques_ventes),
        config.interim_dir,
    )
