"""Configuration centrale du moteur ``vas_recommender``.

Regroupe les deux préoccupations transverses que les scripts ``datascience/`` mélangent :
les **chemins I/O** et l'**accès datalake**. Aucun secret en dur — les credentials du
datalake sont lus depuis l'environnement, avec les mêmes noms que le back NestJS
(``DATALAKE_SQL_*``), de sorte qu'un seul jeu de variables sert les deux services.

Le moteur frappe le datalake dans **tous** les modes (comme le back) : il n'y a pas de
flag de bascule local/datalake. Seuls les chemins varient par environnement.
"""

from __future__ import annotations

import os
import re
import unicodedata
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping, TypedDict

log = logging.getLogger(__name__)

# --- Constantes métier partagées (extract + priorisation) -------------------
DEFAULT_SESSION_CIBLE = "SILMO PARIS 2026"
DEFAULT_SESSION_CODE_ANALYTIQUE = "ASILMO26"
CODE_STAND_NU = "BOS01"
CODE_STAND_NU_LEGACY = "BOS02"  # ancien code utilisé dans les éditions antérieures
STATUS_EXPOSANTS_CIBLES = [
    "Inscrit enregistré",
    "Non contacté",
    "Contacté sans réponse",
    "Contacté sans décision",
    "Intérêt",
    "Intention",
    "Option",
    "Liste d'attente",
]
#: Demi-vie (années) du poids de récence des **scores produits** (recommendation) :
#: l'importance d'une édition est divisée par 2 tous les ``HALF_LIFE`` ans.
HALF_LIFE = 2
#: Demi-vie (années) de la **médiane pondérée du ratio VAS** (priorisation). Plus douce
#: que ``HALF_LIFE`` : on veut un benchmark qui vise le régime récent (palier 2021+ pour
#: SILMO) sans se réduire à la seule dernière édition. Cf. analyse docs/analyses.
MEDIAN_HALF_LIFE = 3
#: Éditions sœurs (autres villes) exclues de l'historique par défaut (legacy SILMO :
#: Istanbul / Singapore, marchés non comparables). Surchargeable par session via la clé
#: ``historyExcludePatterns`` de ``groups-config.json`` (cf. :func:`load_groups_config`).
DEFAULT_HISTORY_EXCLUDE_PATTERNS = ["ISTANBUL", "SINGAPORE"]
#: Sous-sous-familles « hors salon » (communication digitale utilisable avant/après salon).
#: Les ``code_marketing`` de la logique ``hors_salon`` en sont **dérivés** depuis le
#: catalogue (cf. :func:`vas_recommender.recommendation.run_recommendation`). Surchargeable
#: par session via la clé ``horsSalonSousSousFamilles`` de ``groups-config.json``.
DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES = [
    "Campagnes Digitales de Contenu",
    "Catalogue digital",
    "Campagnes digitales de Display",
]

# --- Variables d'environnement ----------------------------------------------
ENV_DATA_DIR = "VAS_RECOMMENDER_DATA_DIR"
ENV_INPUT_DIR = "VAS_RECOMMENDER_INPUT_DIR"
ENV_CODEMARKETING_CSV = "VAS_RECOMMENDER_CODEMARKETING_CSV"
ENV_CATALOGUE_ENRICHISSEMENT_CSV = "VAS_RECOMMENDER_CATALOGUE_ENRICHISSEMENT_CSV"
ENV_SESSION = "VAS_RECOMMENDER_SESSION"
ENV_SESSION_CODE_ANALYTIQUE = "VAS_RECOMMENDER_SESSION_CODE_ANALYTIQUE"
ENV_SALON_NAME = "VAS_RECOMMENDER_SALON_NAME"
ENV_KEEP_GENERATIONS = "VAS_RECOMMENDER_KEEP_GENERATIONS"
ENV_GROUPS_CONFIG = "VAS_RECOMMENDER_GROUPS_CONFIG"

#: Nom du sous-dossier (sous ``data_dir``) qui contient une génération par run.
GENERATED_DIRNAME = "generated"
#: Nombre de générations conservées par défaut (les plus récentes ; cf. ``prune_generations``).
DEFAULT_KEEP_GENERATIONS = 3

ENV_SQL_SERVER = "DATALAKE_SQL_SERVER"
ENV_SQL_DATABASE = "DATALAKE_SQL_DATABASE"
ENV_SQL_USER = "DATALAKE_SQL_USER"
ENV_SQL_PASSWORD = "DATALAKE_SQL_PASSWORD"
ENV_SQL_ENCRYPT = "DATALAKE_SQL_ENCRYPT"
ENV_SQL_TRUST = "DATALAKE_SQL_TRUST_SERVER_CERTIFICATE"

ODBC_DRIVER = "ODBC Driver 18 for SQL Server"


def slugify_session(name: str) -> str:
    """Slug de session (ex. « SILMO PARIS 2026 » → ``silmo-paris-2026``)."""
    normalized = unicodedata.normalize("NFD", name)
    without_accents = "".join(
        ch for ch in normalized if unicodedata.category(ch) != "Mn"
    )
    slug = re.sub(r"[^a-z0-9]+", "-", without_accents.lower()).strip("-")
    return re.sub(r"-{2,}", "-", slug)


_SESSION_YEAR_4_DIGITS = re.compile(r"(?<!\d)(\d{4})(?!\d)")
_SESSION_YEAR_2_DIGITS_TRAILING = re.compile(r"(?<!\d)(\d{2})\s*$")


def parse_session_year(label: object) -> int | None:
    """Millésime d'un libellé de session lake, ``None`` s'il est introuvable.

    Une année à 4 chiffres est prioritaire (« SILMO PARIS 2026 » → ``2026``) ; à défaut,
    2 chiffres en fin de libellé sont lus comme ``20xx`` : certaines éditions du lake
    n'ont pas d'année complète (« Wine Paris & Vinexpo Paris 23 » → ``2023``).
    """
    if not isinstance(label, str):
        return None
    match = _SESSION_YEAR_4_DIGITS.search(label)
    if match:
        return int(match.group(1))
    match = _SESSION_YEAR_2_DIGITS_TRAILING.search(label)
    if match:
        return 2000 + int(match.group(1))
    return None


def analytique_prefix(code_analytique: str) -> str:
    """Préfixe analytique pour le filtre datalake (ex. ``ASILMO26`` → ``ASILMO%``).

    Miroir de ``SessionService.analytiquePrefix`` côté back : on retire l'année
    finale (chiffres) puis on ajoute le wildcard ``%`` pour couvrir toutes les
    éditions du salon (l'historique est requis pour la récence / le nb d'éditions).
    """
    trimmed = (code_analytique or "").strip()
    if not trimmed:
        return "%"
    without_year = re.sub(r"\d+$", "", trimmed)
    return f"{without_year or trimmed}%"


class ConfigError(RuntimeError):
    """Configuration invalide (ex. credentials datalake manquants)."""


class GroupsConfig(TypedDict):
    nomGroupeMap: dict[str, str]
    #: Sous-sous-familles dont les ``code_marketing`` alimentent la logique ``hors_salon``.
    #: Absent → :data:`DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES` ; ``[]`` → hors salon désactivé.
    horsSalonSousSousFamilles: list[str]
    #: Éditions sœurs (autres villes) exclues de l'historique pour cette session.
    #: Absent → :data:`DEFAULT_HISTORY_EXCLUDE_PATTERNS` (comportement legacy SILMO).
    historyExcludePatterns: list[str]


_EMPTY_GROUPS_CONFIG: GroupsConfig = {
    "nomGroupeMap": {},
    "horsSalonSousSousFamilles": list(DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES),
    "historyExcludePatterns": list(DEFAULT_HISTORY_EXCLUDE_PATTERNS),
}


def load_groups_config(config: "Config") -> GroupsConfig:
    """Charge groups-config.json (tolère l'absence — retourne maps vides)."""
    path = config.groups_config_file
    if not path.is_file():
        log.warning(
            "groups-config.json absent (%s) : libellés = nomenclature VAS, hors salon = défauts.",
            path,
        )
        return dict(_EMPTY_GROUPS_CONFIG)
    try:
        import json

        raw = json.loads(path.read_text(encoding="utf-8"))
        nom_map = raw.get("nomGroupeMap")
        hors = raw.get("horsSalonSousSousFamilles")
        exclude = raw.get("historyExcludePatterns")
        return {
            "nomGroupeMap": nom_map if isinstance(nom_map, dict) else {},
            # Clé absente → défaut ; clé présente (même []) → respectée telle quelle ([] = désactivé).
            "horsSalonSousSousFamilles": [c for c in hors if isinstance(c, str)]
            if isinstance(hors, list)
            else list(DEFAULT_HORS_SALON_SOUS_SOUS_FAMILLES),
            # Clé absente → défaut legacy ; clé présente (même []) → respectée telle quelle.
            "historyExcludePatterns": [c for c in exclude if isinstance(c, str)]
            if isinstance(exclude, list)
            else list(DEFAULT_HISTORY_EXCLUDE_PATTERNS),
        }
    except Exception as exc:  # noqa: BLE001 — dégradation gracieuse
        log.warning(
            "groups-config.json illisible (%s) : %s — fallback vide.",
            path,
            exc,
        )
        return dict(_EMPTY_GROUPS_CONFIG)


def history_exclude_regex(config: "Config") -> str:
    """Regex (alternation, motifs échappés) des éditions sœurs à retirer de
    l'historique pour cette session, ou ``""`` si aucune (cf.
    ``historyExcludePatterns`` de ``groups-config.json`` / défaut legacy SILMO).

    Partagé par ``extract`` et ``priorisation`` pour un filtre d'historique unique."""
    patterns = load_groups_config(config)["historyExcludePatterns"]
    return "|".join(re.escape(p) for p in patterns) if patterns else ""


@dataclass(frozen=True)
class DatalakeCredentials:
    """Paramètres de connexion ODBC au datalake Azure (lecture seule)."""

    server: str
    database: str
    user: str
    password: str
    encrypt: bool = True
    trust_server_certificate: bool = False
    driver: str = ODBC_DRIVER

    def connection_string(self) -> str:
        return (
            f"DRIVER={{{self.driver}}};"
            f"SERVER={self.server};"
            f"DATABASE={self.database};"
            f"UID={self.user};"
            f"PWD={self.password};"
            f"Encrypt={'yes' if self.encrypt else 'no'};"
            f"TrustServerCertificate={'yes' if self.trust_server_certificate else 'no'};"
        )


@dataclass(frozen=True)
class Config:
    """Chemins + credentials résolus pour une exécution du pipeline.

    Deux racines distinctes :

    - ``input_dir`` : racine `data/input` ; les entrées fixes du moteur vivent sous
      ``input/sessions/<slug>/recommender/`` (scopées session).
    - ``work_dir`` : la **génération** courante
      (``data/recommender/<slug>/generated/<id>``) ; ``raw``, ``interim`` et
      ``processed`` en dérivent, de sorte qu'un run est entièrement isolé et
      reproductible.

    ``data_dir`` reste la racine commune (``data/``), d'où vivent ``input_dir``,
    ``jobs.json`` et le dossier ``recommender/<slug>/generated/`` (rétention).
    """

    data_dir: Path
    input_dir: Path
    work_dir: Path
    codemarketing_csv: Path
    catalogue_enrichissement_csv: Path
    keep_generations: int = DEFAULT_KEEP_GENERATIONS
    session_cible: str = DEFAULT_SESSION_CIBLE
    session_code_analytique: str = DEFAULT_SESSION_CODE_ANALYTIQUE
    #: Salon name (e.g. « SILMO ») sent by the back. Informative only: the datalake
    #: scope comes from ``session_code_analytique`` via ``dwh.dim_salon_v2``.
    salon_name: str | None = None
    datalake: DatalakeCredentials | None = None

    # --- scoping session (filtres datalake) -----------------------------------
    @property
    def session_year(self) -> int:
        """Millésime de la session cible (ex. « SILMO PARIS 2026 » → ``2026``).

        Sert de référence au calcul de récence (``session_year - annee_edition``)."""
        year = parse_session_year(self.session_cible)
        if year is None:
            raise ConfigError(
                f"Année introuvable dans la session « {self.session_cible} » : "
                "un millésime est attendu (ex. « SILMO PARIS 2026 » ou « … PARIS 26 »)."
            )
        return year

    @property
    def session_analytique_prefix(self) -> str:
        """Motif LIKE du code analytique pour le datalake (ex. ``ASILMO%``)."""
        return analytique_prefix(self.session_code_analytique)

    # --- chemins dérivés (tous sous work_dir : un run = un dossier autonome) ---
    @property
    def session_slug(self) -> str:
        return slugify_session(self.session_cible)

    @property
    def generated_dir(self) -> Path:
        return self.data_dir / "recommender" / self.session_slug / GENERATED_DIRNAME

    @property
    def session_input_dir(self) -> Path:
        return self.input_dir / "sessions" / self.session_slug

    @property
    def session_recommender_dir(self) -> Path:
        return self.session_input_dir / "recommender"

    @property
    def groups_config_file(self) -> Path:
        override = os.environ.get(ENV_GROUPS_CONFIG, "").strip()
        if override:
            return Path(override).expanduser().resolve()
        return self.session_input_dir / "groups-config.json"

    @property
    def code_marketing_labels_file(self) -> Path:
        """Card labels per code marketing, shared with the back (issue #47)."""
        return self.input_dir / "code_marketing_labels.csv"

    @property
    def raw_dir(self) -> Path:
        return self.work_dir / "raw"

    @property
    def interim_dir(self) -> Path:
        return self.work_dir / "interim"

    @property
    def processed_dir(self) -> Path:
        return self.work_dir / "processed"

    def raw_path(self, name: str) -> Path:
        return self.raw_dir / name

    def interim_path(self, name: str) -> Path:
        return self.interim_dir / name

    def processed_path(self, name: str) -> Path:
        return self.processed_dir / name

    def ensure_dirs(self) -> None:
        """Crée les répertoires de travail/sortie s'ils n'existent pas."""
        for directory in (self.raw_dir, self.interim_dir, self.processed_dir):
            directory.mkdir(parents=True, exist_ok=True)

    def require_datalake(self) -> DatalakeCredentials:
        if self.datalake is None:
            raise ConfigError(
                "Credentials datalake manquants : définir "
                f"{ENV_SQL_SERVER}/{ENV_SQL_DATABASE}/{ENV_SQL_USER}/{ENV_SQL_PASSWORD} "
                "dans l'environnement."
            )
        return self.datalake


def _credentials_from_env(env: Mapping[str, str]) -> DatalakeCredentials | None:
    server = (env.get(ENV_SQL_SERVER) or "").strip()
    database = (env.get(ENV_SQL_DATABASE) or "").strip()
    user = (env.get(ENV_SQL_USER) or "").strip()
    password = env.get(ENV_SQL_PASSWORD)
    # Miroir de parseDatalakeSqlConfig côté back : tout requis, mot de passe non vide.
    if not server or not database or not user or not password:
        return None
    encrypt = (env.get(ENV_SQL_ENCRYPT) or "true").strip().lower() != "false"
    trust = (env.get(ENV_SQL_TRUST) or "false").strip().lower() == "true"
    return DatalakeCredentials(
        server=server,
        database=database,
        user=user,
        password=password,
        encrypt=encrypt,
        trust_server_certificate=trust,
    )


#: Nom neutre (session-agnostique) du CSV d'enrichissement catalogue.
CATALOGUE_ENRICHISSEMENT_FILENAME = "input_catalogue_vas.csv"
#: Ancien nom marqué SILMO, conservé en fallback de transition (volume bind-monté).
CATALOGUE_ENRICHISSEMENT_FILENAME_LEGACY = "input_catalogue_vas_silmo_26.csv"


def _default_catalogue_enrichissement(session_recommender_dir: Path) -> Path:
    """Chemin par défaut du CSV d'enrichissement (per-session, sous le dossier de la
    session). Vise le nom neutre ; retombe sur le legacy SILMO s'il est le seul présent
    (sécurise la transition). Le fichier reste optionnel (extract dégrade si absent)."""
    neutral = session_recommender_dir / CATALOGUE_ENRICHISSEMENT_FILENAME
    legacy = session_recommender_dir / CATALOGUE_ENRICHISSEMENT_FILENAME_LEGACY
    if not neutral.exists() and legacy.exists():
        return legacy
    return neutral


def build_config(
    *,
    data_dir: str | os.PathLike[str] | None = None,
    input_dir: str | os.PathLike[str] | None = None,
    work_dir: str | os.PathLike[str] | None = None,
    codemarketing_csv: str | os.PathLike[str] | None = None,
    catalogue_enrichissement_csv: str | os.PathLike[str] | None = None,
    keep_generations: int | None = None,
    session_cible: str | None = None,
    session_code_analytique: str | None = None,
    salon_name: str | None = None,
    env: Mapping[str, str] | None = None,
) -> Config:
    """Construit une ``Config`` depuis les arguments CLI puis l'environnement.

    Précédence : argument explicite > variable d'environnement > défaut.

    Sans ``work_dir`` explicite, le ``work_dir`` retombe sur ``data_dir`` (raw/interim/
    processed directement sous la racine) : c'est une **base** que les appelants (CLI
    ``run``, ``JobManager``) remplacent par une génération
    ``data/recommender/<slug>/generated/<id>``.
    """

    if env is None:
        # Charge un .env depuis le CWD (WorkingDirectory du service systemd en staging,
        # `cd vas_recommender` du one-shot) sans écraser les variables déjà présentes.
        # usecwd=True est crucial : sans lui, find_dotenv remonte depuis le dossier du
        # PACKAGE INSTALLÉ (/opt/vas_recommender/... en staging) et ne trouve jamais le
        # .env de /srv. N'échoue pas si absent (prod injecte l'env directement).
        from dotenv import find_dotenv, load_dotenv

        load_dotenv(find_dotenv(usecwd=True))
        env = os.environ

    data_dir_p = Path(data_dir or env.get(ENV_DATA_DIR) or "data").expanduser().resolve()
    input_dir_p = Path(
        input_dir or env.get(ENV_INPUT_DIR) or (data_dir_p / "input")
    ).expanduser().resolve()
    # Base : work_dir = data_dir tant qu'aucune génération n'est fixée (l'appelant remplace).
    work_dir_p = Path(work_dir).expanduser().resolve() if work_dir else data_dir_p

    session = session_cible or env.get(ENV_SESSION) or DEFAULT_SESSION_CIBLE
    session_code = (
        session_code_analytique
        or env.get(ENV_SESSION_CODE_ANALYTIQUE)
        or DEFAULT_SESSION_CODE_ANALYTIQUE
    )
    salon = (salon_name or env.get(ENV_SALON_NAME) or "").strip() or None
    session_slug = slugify_session(session)
    session_recommender_dir_p = (
        input_dir_p / "sessions" / session_slug / "recommender"
    )

    codemarketing_p = Path(
        codemarketing_csv
        or env.get(ENV_CODEMARKETING_CSV)
        or (input_dir_p / "prediction_codemarketing.csv")
    ).expanduser().resolve()

    _enrichissement_raw = catalogue_enrichissement_csv or env.get(
        ENV_CATALOGUE_ENRICHISSEMENT_CSV
    )
    catalogue_enrichissement_p = Path(
        _enrichissement_raw
        if _enrichissement_raw
        else _default_catalogue_enrichissement(session_recommender_dir_p)
    ).expanduser().resolve()

    keep = keep_generations
    if keep is None:
        _keep_raw = (env.get(ENV_KEEP_GENERATIONS) or "").strip()
        keep = int(_keep_raw) if _keep_raw else DEFAULT_KEEP_GENERATIONS

    return Config(
        data_dir=data_dir_p,
        input_dir=input_dir_p,
        work_dir=work_dir_p,
        codemarketing_csv=codemarketing_p,
        catalogue_enrichissement_csv=catalogue_enrichissement_p,
        keep_generations=keep,
        session_cible=session,
        session_code_analytique=session_code,
        salon_name=salon,
        datalake=_credentials_from_env(env),
    )
