export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTime: { input: any; output: any; }
  JSON: { input: any; output: any; }
};

export type AppPrompt = {
  __typename?: 'AppPrompt';
  content: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  description?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** Prompt seedé depuis back/prompts/*.md : éditable, jamais supprimable. */
  isDefault: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
  sessionId: Scalars['ID']['output'];
  type: PromptType;
  updatedAt: Scalars['DateTime']['output'];
};

export type AppRole =
  | 'ADMIN'
  | 'MANAGER'
  | 'SALES';

export type AppSettings = {
  __typename?: 'AppSettings';
  activeSystemPromptId: Scalars['ID']['output'];
  activeUserBrief1PromptId: Scalars['ID']['output'];
  activeUserBrief2PromptId: Scalars['ID']['output'];
  activeUserMailPromptId: Scalars['ID']['output'];
  activeUserPitchPromptId: Scalars['ID']['output'];
  llmMode: LlmMode;
  /** Température du modèle (chat principal). null = non définie (défaut API Mistral). */
  modelTemperature?: Maybe<Scalars['Float']['output']>;
  /** Palier de modèle utilisé pour les appels LLM. */
  modelTier: LlmModelTier;
  /** Température de l'agent de recherche web. */
  searchTemperature: Scalars['Float']['output'];
};

export type BudgetTier =
  | 'HIGH'
  | 'LOW'
  | 'MEDIUM';

/** Ligne de panier envoyée lors de l'enregistrement : produit + quantité souhaitée. */
export type CartItemInput = {
  productId: Scalars['ID']['input'];
  quantity: Scalars['Int']['input'];
};

export type CommercialActionPlan = {
  __typename?: 'CommercialActionPlan';
  content: CommercialActionPlanContent;
  createdAt: Scalars['DateTime']['output'];
  exhibitorId: Scalars['ID']['output'];
  id: Scalars['ID']['output'];
  /** Dernier export Klipso réussi lié à ce brief, ou null. */
  klipsoExport?: Maybe<KlipsoBasketExport>;
  /** Nom personnalisé du brief, éditable par l'utilisateur. `null` → libellé par défaut côté UI. */
  name?: Maybe<Scalars['String']['output']>;
  products: Array<CommercialActionPlanProduct>;
  salespersonId: Scalars['ID']['output'];
  version: Scalars['Int']['output'];
};

export type CommercialActionPlanBrief3 = {
  __typename?: 'CommercialActionPlanBrief3';
  callAngle: Scalars['String']['output'];
  contact: Scalars['String']['output'];
  productPitches: Array<CommercialActionPlanProductPitch>;
};

export type CommercialActionPlanContent = {
  __typename?: 'CommercialActionPlanContent';
  brief1: Scalars['String']['output'];
  brief2: Scalars['String']['output'];
  brief3: CommercialActionPlanBrief3;
  exhibitor: CommercialActionPlanParty;
  generatedAt: Scalars['DateTime']['output'];
  locale: Scalars['String']['output'];
  salesperson: CommercialActionPlanParty;
  schemaVersion: Scalars['Int']['output'];
};

export type CommercialActionPlanParty = {
  __typename?: 'CommercialActionPlanParty';
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type CommercialActionPlanProduct = {
  __typename?: 'CommercialActionPlanProduct';
  /** Code Klipso du produit pour affichage en complément du nom. */
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  nameEn: Scalars['String']['output'];
  nameFr: Scalars['String']['output'];
  productId: Scalars['ID']['output'];
};

export type CommercialActionPlanProductPitch = {
  __typename?: 'CommercialActionPlanProductPitch';
  argument: Scalars['String']['output'];
  name: Scalars['String']['output'];
  productId: Scalars['ID']['output'];
};

export type CreateExpoSessionInput = {
  calypsoDossierBaseUrl?: InputMaybe<Scalars['String']['input']>;
  codeAnalytique: Scalars['String']['input'];
  dataLakeSessionLabel: Scalars['String']['input'];
  displayName: Scalars['String']['input'];
  gaiaEventId?: InputMaybe<Scalars['String']['input']>;
  /** Slug logique ; si absent, dérivé du libellé datalake. */
  id?: InputMaybe<Scalars['ID']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  klipsoInstance?: InputMaybe<Scalars['String']['input']>;
  newsMaxAgeDays?: InputMaybe<Scalars['Int']['input']>;
  newsMaxArticles?: InputMaybe<Scalars['Int']['input']>;
  newsMinConfidence?: InputMaybe<Scalars['Float']['input']>;
  newsModelTier?: InputMaybe<LlmModelTier>;
  newsNameStopwords?: InputMaybe<Array<Scalars['String']['input']>>;
  newsSearchDomains?: InputMaybe<Array<Scalars['String']['input']>>;
  previousSessionId?: InputMaybe<Scalars['ID']['input']>;
  salonName: Scalars['String']['input'];
  salonWebsiteUrl?: InputMaybe<Scalars['String']['input']>;
  sector?: InputMaybe<Scalars['String']['input']>;
  year: Scalars['Int']['input'];
};

export type DatalakeSessionOption = {
  __typename?: 'DatalakeSessionOption';
  dataLakeSessionLabel: Scalars['String']['output'];
  displayName: Scalars['String']['output'];
  isManaged: Scalars['Boolean']['output'];
  managedSessionId?: Maybe<Scalars['ID']['output']>;
  salonName: Scalars['String']['output'];
  suggestedCodeAnalytique?: Maybe<Scalars['String']['output']>;
  year: Scalars['Int']['output'];
};

export type Exhibitor = {
  __typename?: 'Exhibitor';
  activityCategory?: Maybe<Scalars['String']['output']>;
  activityDomain?: Maybe<Scalars['String']['output']>;
  /** Pays affilié (affichage prioritaire si renseigné). */
  affiliatedCountry?: Maybe<Scalars['String']['output']>;
  /** Année de la dernière participation historique. */
  anneeParticipationPrec?: Maybe<Scalars['Int']['output']>;
  /** CA commandé HT SILMO 2026 hors produits VAS (sérialisé). */
  caHorsVas?: Maybe<Scalars['String']['output']>;
  /** CA hors VAS dernière participation historique (sérialisé). */
  caHorsVasPrec?: Maybe<Scalars['String']['output']>;
  /** CA VAS HT SILMO 2026 (sérialisé). */
  caVas?: Maybe<Scalars['String']['output']>;
  /** CA VAS dernière participation historique (sérialisé). */
  caVasPrec?: Maybe<Scalars['String']['output']>;
  /** Identifiant dossier Calypso (V3EVT_DossierExp) — import `exposants_cible.csv`. */
  calypsoDossierId?: Maybe<Scalars['String']['output']>;
  companyName: Scalars['String']['output'];
  /** Contact exposant (email) — import `exposants_cible.csv`. */
  contactEmail?: Maybe<Scalars['String']['output']>;
  /** Contact exposant (prénom) — import `exposants_cible.csv`. */
  contactFirstName?: Maybe<Scalars['String']['output']>;
  /** Contact exposant (fonction) — import `exposants_cible.csv`. */
  contactJobTitle?: Maybe<Scalars['String']['output']>;
  /** Contact exposant (nom) — import `exposants_cible.csv`. */
  contactLastName?: Maybe<Scalars['String']['output']>;
  /** Code pays ISO 3166-1 alpha-2 (compte Salesforce / lake). */
  country?: Maybe<Scalars['String']['output']>;
  fidelity: ExhibitorFidelity;
  id: Scalars['ID']['output'];
  implantationSectors: Array<Scalars['String']['output']>;
  /** Marge de progression VAS = potentiel − CA VAS actuel (sérialisé). */
  incrementVas?: Maybe<Scalars['String']['output']>;
  /** Compte géré par régie/agent (owner externe ou commercial secondaire renseigné). */
  managedByAgency: Scalars['Boolean']['output'];
  /** Nombre d'éditions Silmo distinctes (historique ventes lake). */
  nbEditions?: Maybe<Scalars['Int']['output']>;
  /** Email du propriétaire opportunité SF (owner réel, distinct du commercial applicatif). */
  opportunityOwnerEmail?: Maybe<Scalars['String']['output']>;
  /** Nom du propriétaire opportunité SF (commercial régie si applicable). */
  opportunityOwnerName?: Maybe<Scalars['String']['output']>;
  /** Potentiel VAS estimé (sérialisé). */
  potentielVas?: Maybe<Scalars['String']['output']>;
  /** Rang d’import priorisation exposants (0-based, tri incrément VAS décroissant) pour la session courante. */
  prioRank?: Maybe<Scalars['Int']['output']>;
  /** État de prospection SF courant (avancement inscription salon). Null si indisponible (lake/import). */
  prospectionState?: Maybe<ProspectionState>;
  registrationDate?: Maybe<Scalars['String']['output']>;
  /** Surface de stand demandée (m², décimal sérialisé) — champ SF « Surface demandée ». Null si absent. */
  requestedSurfaceSqm?: Maybe<Scalars['String']['output']>;
  salesRepEmail?: Maybe<Scalars['String']['output']>;
  salesRepName?: Maybe<Scalars['String']['output']>;
  /** Commercial assigné (identifiant interne). */
  salespersonId?: Maybe<Scalars['ID']['output']>;
  /** Statut VAS. */
  sfStatus?: Maybe<ExhibitorSfStatus>;
  /** Écart de surface stand nu (m²), édition courante − précédente. */
  surfaceDelta?: Maybe<Scalars['String']['output']>;
  /** Surface stand nu SILMO 2026 en m² (sérialisé). */
  surfaceStandNu?: Maybe<Scalars['String']['output']>;
  /** Surface stand nu dernière participation historique en m² (sérialisé). */
  surfaceStandNuPrec?: Maybe<Scalars['String']['output']>;
};

export type ExhibitorBriefSet = {
  __typename?: 'ExhibitorBriefSet';
  brief1: Scalars['String']['output'];
  brief2: Scalars['String']['output'];
  exhibitorId: Scalars['ID']['output'];
  generatedAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  locale: Scalars['String']['output'];
};

export type ExhibitorConnection = {
  __typename?: 'ExhibitorConnection';
  edges: Array<ExhibitorEdge>;
  pageInfo: PageInfo;
};

export type ExhibitorEdge = {
  __typename?: 'ExhibitorEdge';
  cursor: Scalars['String']['output'];
  node: Exhibitor;
  /** Position 1-based dans la liste triée (priorité import puis sans prio). */
  rank: Scalars['Int']['output'];
};

export type ExhibitorFidelity =
  | 'CHURNED'
  | 'LOYAL_FORMER_EXHIBITOR'
  | 'NEW'
  | 'ULTRA_LOYAL';

export type ExhibitorFilterOptions = {
  __typename?: 'ExhibitorFilterOptions';
  /** Codes pays ISO 3166-1 alpha-2 distincts (affilié prioritaire). */
  countries: Array<Scalars['String']['output']>;
};

export type ExhibitorFinancialProfile = {
  __typename?: 'ExhibitorFinancialProfile';
  budgetTierCurrentEdition: BudgetTier;
  distinctSessionCount: Scalars['Int']['output'];
  exhibitorId: Scalars['ID']['output'];
  /** Fidélité lue sur la session courante dans le lake (sinon valeur par défaut). */
  fidelity: ExhibitorFidelity;
  hasHistoricalVasPurchase: Scalars['Boolean']['output'];
  /**
   * Objectif de participation déclaré par l'exposant sur la demande de participation
   * pour la session courante (colonne `[Objectif participation]` de `mvp_ai_vas_ventes`).
   * Valeur libre : `Business`, `Visibilité`, `Expérience` ou combinaisons.
   * `null` si non renseigné.
   */
  participationObjective?: Maybe<Scalars['String']['output']>;
  /** CA HT cumulé toutes sessions (décimal en chaîne). */
  totalRevenueHt: Scalars['String']['output'];
};

export type ExhibitorLineItem = {
  __typename?: 'ExhibitorLineItem';
  isVas: Scalars['Boolean']['output'];
  marketingCode?: Maybe<Scalars['String']['output']>;
  orderDate?: Maybe<Scalars['String']['output']>;
  /** Quantité commandée (lake `[Quantité commandée]`). */
  orderedQuantity: Scalars['Int']['output'];
  productName: Scalars['String']['output'];
  revenueHt: Scalars['String']['output'];
  unitPrice?: Maybe<Scalars['String']['output']>;
};

export type ExhibitorLineItemConnection = {
  __typename?: 'ExhibitorLineItemConnection';
  edges: Array<ExhibitorLineItemEdge>;
  pageInfo: PageInfo;
};

export type ExhibitorLineItemEdge = {
  __typename?: 'ExhibitorLineItemEdge';
  cursor: Scalars['String']['output'];
  node: ExhibitorLineItem;
};

export type ExhibitorNonVasEditionBlock = {
  __typename?: 'ExhibitorNonVasEditionBlock';
  nonVasLineCount: Scalars['Int']['output'];
  nonVasRevenueHt: Scalars['String']['output'];
  nonVasRevenueHtPrevious?: Maybe<Scalars['String']['output']>;
  previousSession?: Maybe<Scalars['String']['output']>;
  /** null si pas de N-1 ou CA précédent nul. */
  revenueYoYRatio?: Maybe<Scalars['Float']['output']>;
  sessionCurrent: Scalars['String']['output'];
};

export type ExhibitorPrioritizedFilter = {
  /** Codes pays ISO 3166-1 alpha-2 (affilié prioritaire) ; OR entre valeurs. */
  countries?: InputMaybe<Array<Scalars['String']['input']>>;
  maxAnneeParticipationPrec?: InputMaybe<Scalars['Int']['input']>;
  maxCaHorsVas?: InputMaybe<Scalars['String']['input']>;
  maxCaHorsVasPrec?: InputMaybe<Scalars['String']['input']>;
  maxCaVas?: InputMaybe<Scalars['String']['input']>;
  maxCaVasPrec?: InputMaybe<Scalars['String']['input']>;
  maxIncrementVas?: InputMaybe<Scalars['String']['input']>;
  maxPotentielVas?: InputMaybe<Scalars['String']['input']>;
  /** Seuil maximal (décimal sérialisé, m²). */
  maxSurfaceDelta?: InputMaybe<Scalars['String']['input']>;
  maxSurfaceStandNu?: InputMaybe<Scalars['String']['input']>;
  maxSurfaceStandNuPrec?: InputMaybe<Scalars['String']['input']>;
  minAnneeParticipationPrec?: InputMaybe<Scalars['Int']['input']>;
  minCaHorsVas?: InputMaybe<Scalars['String']['input']>;
  minCaHorsVasPrec?: InputMaybe<Scalars['String']['input']>;
  minCaVas?: InputMaybe<Scalars['String']['input']>;
  minCaVasPrec?: InputMaybe<Scalars['String']['input']>;
  minIncrementVas?: InputMaybe<Scalars['String']['input']>;
  minPotentielVas?: InputMaybe<Scalars['String']['input']>;
  /** Seuil minimal (décimal sérialisé, m²). */
  minSurfaceDelta?: InputMaybe<Scalars['String']['input']>;
  minSurfaceStandNu?: InputMaybe<Scalars['String']['input']>;
  minSurfaceStandNuPrec?: InputMaybe<Scalars['String']['input']>;
  /**
   * Périmètre prospect/inscrit (filtre serveur). `ALL`/absent = aucun filtre.
   * Tant que l'état de prospection n'est pas importé (null), un compte est traité
   * comme inscrit (le catalogue ne contient aujourd'hui que des comptes inscrits).
   */
  prospectScope?: InputMaybe<ProspectScope>;
  /** États de prospection Salesforce ; OR entre valeurs. */
  prospectionStates?: InputMaybe<Array<ProspectionState>>;
  /** Statuts VAS Salesforce ; `NA` = statut non renseigné. */
  sfStatuses?: InputMaybe<Array<ExhibitorSfStatus>>;
};

/** Colonne triable du tableau exposants priorisés (hors colonne rang affiché). */
export type ExhibitorPrioritizedSortField =
  | 'ANNEE_PARTICIPATION_PREC'
  | 'CA_HORS_VAS'
  | 'CA_HORS_VAS_PREC'
  | 'CA_VAS'
  | 'CA_VAS_PREC'
  | 'COMPANY_NAME'
  | 'COUNTRY'
  | 'INCREMENT_VAS'
  | 'POTENTIEL_VAS'
  | 'PROSPECTION_STATE'
  | 'SF_STATUS'
  | 'SURFACE_DELTA'
  | 'SURFACE_STAND_NU'
  | 'SURFACE_STAND_NU_PREC';

export type ExhibitorPrioritizedSortInput = {
  direction: SortDirection;
  field: ExhibitorPrioritizedSortField;
};

export type ExhibitorRecommendedGroupItem = {
  __typename?: 'ExhibitorRecommendedGroupItem';
  /** Grande catégorie catalogue (famille courte SILMO). */
  familyShort?: Maybe<Scalars['String']['output']>;
  group: ProductGroup;
  logic: Scalars['String']['output'];
  rank: Scalars['Int']['output'];
  score: Scalars['Float']['output'];
  scoredProductIds: Array<Scalars['ID']['output']>;
  sousFamille?: Maybe<Scalars['String']['output']>;
  sousSousFamille?: Maybe<Scalars['String']['output']>;
};

export type ExhibitorRecommendedItem = ExhibitorRecommendedGroupItem | ExhibitorRecommendedProductItem;

export type ExhibitorRecommendedItemsResult = {
  __typename?: 'ExhibitorRecommendedItemsResult';
  items: Array<ExhibitorRecommendedItem>;
  maxScore: Scalars['Float']['output'];
};

export type ExhibitorRecommendedProductItem = {
  __typename?: 'ExhibitorRecommendedProductItem';
  /** Grande catégorie catalogue (famille courte SILMO). */
  familyShort?: Maybe<Scalars['String']['output']>;
  logic: Scalars['String']['output'];
  product: Product;
  rank: Scalars['Int']['output'];
  score: Scalars['Float']['output'];
  sousFamille?: Maybe<Scalars['String']['output']>;
  sousSousFamille?: Maybe<Scalars['String']['output']>;
};

export type ExhibitorScoredProductConnection = {
  __typename?: 'ExhibitorScoredProductConnection';
  edges: Array<ExhibitorScoredProductEdge>;
  maxScore: Scalars['Float']['output'];
  pageInfo: PageInfo;
};

export type ExhibitorScoredProductEdge = {
  __typename?: 'ExhibitorScoredProductEdge';
  codeMarketingEnriched: Scalars['String']['output'];
  cursor: Scalars['String']['output'];
  frequency?: Maybe<Scalars['Float']['output']>;
  logic: Scalars['String']['output'];
  product: Product;
  recency?: Maybe<Scalars['Int']['output']>;
  score: Scalars['Float']['output'];
  sousFamille?: Maybe<Scalars['String']['output']>;
  sousSousFamille?: Maybe<Scalars['String']['output']>;
};

export type ExhibitorSessionRollup = {
  __typename?: 'ExhibitorSessionRollup';
  lineCount: Scalars['Int']['output'];
  nonVasLineCount: Scalars['Int']['output'];
  /** CA HT non-VAS pour la session (lignes sans code marketing). */
  nonVasRevenueHt: Scalars['String']['output'];
  revenueHt: Scalars['String']['output'];
  session: Scalars['String']['output'];
  /** Surface de stand nu (m²) achetée pour la session (codes BOS01/BOS02). null si aucun stand. */
  standSurfaceSqm?: Maybe<Scalars['String']['output']>;
  vasLineCount: Scalars['Int']['output'];
  /** CA HT VAS pour la session (lignes avec code marketing). */
  vasRevenueHt: Scalars['String']['output'];
};

export type ExhibitorSessionRollupConnection = {
  __typename?: 'ExhibitorSessionRollupConnection';
  edges: Array<ExhibitorSessionRollupEdge>;
  pageInfo: PageInfo;
};

export type ExhibitorSessionRollupEdge = {
  __typename?: 'ExhibitorSessionRollupEdge';
  cursor: Scalars['String']['output'];
  node: ExhibitorSessionRollup;
};

/** Statut VAS Salesforce. */
export type ExhibitorSfStatus =
  | 'CONTACTED_NO_DECISION'
  | 'CONTACTED_NO_RESPONSE'
  | 'INTENTION'
  | 'INTEREST'
  /** Statut Salesforce indisponible. */
  | 'NA'
  | 'NOT_CONTACTED'
  | 'OPTION'
  /** Refus de la VAS par l'exposant. */
  | 'REFUSED'
  | 'VAS_PURCHASED'
  | 'WAITLIST'
  /** Exposant désisté. */
  | 'WITHDRAWN';

export type ExpoSession = {
  __typename?: 'ExpoSession';
  /** URL de base Calypso des dossiers exposants (chemin propre au salon). Null → lien Calypso masqué. */
  calypsoDossierBaseUrl?: Maybe<Scalars['String']['output']>;
  codeAnalytique: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  dataLakeSessionLabel: Scalars['String']['output'];
  displayName: Scalars['String']['output'];
  /** GUID X-GAIA-EventId (header X-GAIA-EventId sur les appels Gaia). */
  gaiaEventId?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  /** Indique si un jeton Basic Gaia est configuré pour ce salon (le secret n'est jamais renvoyé). */
  klipsoBasicTokenConfigured: Scalars['Boolean']['output'];
  /** Instance Gaia/Klipso (ex. cmxpsilmo) — construit l'URL API Gaia. */
  klipsoInstance?: Maybe<Scalars['String']['output']>;
  /** Brief 2 — fenêtre de fraîcheur des articles, en jours. */
  newsMaxAgeDays: Scalars['Int']['output'];
  /** Brief 2 — nombre maximum d'actualités retenues par brief. */
  newsMaxArticles: Scalars['Int']['output'];
  /** Brief 2 — seuil de confiance minimal du classifieur de pertinence (0–1). */
  newsMinConfidence: Scalars['Float']['output'];
  /** Palier de modèle LLM dédié au Brief 2 (override du palier global). Null → MEDIUM. */
  newsModelTier?: Maybe<LlmModelTier>;
  /** Brief 2 — stopwords additionnels du salon (sectoriels), ajoutés au socle universel global. */
  newsNameStopwords: Array<Scalars['String']['output']>;
  /** Brief 2 — presse pro ciblée pour la recherche d'actualités (allowlist par salon). */
  newsSearchDomains: Array<Scalars['String']['output']>;
  previousSessionId?: Maybe<Scalars['ID']['output']>;
  salonName: Scalars['String']['output'];
  /** Site web officiel du salon (ex. https://www.silmoparis.com) — dérive le User-Agent du bot de recherche d'actus. */
  salonWebsiteUrl?: Maybe<Scalars['String']['output']>;
  /** Secteur / marché du salon, injecté dans les prompts via {salon.secteur}. */
  sector?: Maybe<Scalars['String']['output']>;
  /** Brief 2 — horodatage de la dernière tentative de découverte auto des sources du secteur. Non nul = déjà tenté (le bouton « relancer la découverte » devient visible). */
  sectorSourcesDiscoveredAt?: Maybe<Scalars['DateTime']['output']>;
  /** Ce salon est-il autorisé à pousser des tâches Salesforce ? Pure permission : ne déclenche rien par elle-même, elle ouvre la synchro du prochain recalcul. */
  sfTaskSyncEnabled: Scalars['Boolean']['output'];
  /** Horodatage de la dernière bascule de l'autorisation ci-dessus. */
  sfTaskSyncEnabledAt?: Maybe<Scalars['DateTime']['output']>;
  /** E-mail de l'administrateur qui a effectué cette dernière bascule. */
  sfTaskSyncEnabledBy?: Maybe<Scalars['String']['output']>;
  updatedAt: Scalars['DateTime']['output'];
  year: Scalars['Int']['output'];
};

/**
 * État d'initialisation d'une session partagé entre tous les utilisateurs : dérivé du
 * RecoJob (source de vérité serveur), donc identique quel que soit l'utilisateur qui a
 * déclenché l'ajout.
 */
export type ExpoSessionSetupState = {
  __typename?: 'ExpoSessionSetupState';
  displayName: Scalars['String']['output'];
  /** Vrai tant que le calcul/import est en cours (job PENDING/RUNNING). */
  running: Scalars['Boolean']['output'];
  sessionId: Scalars['ID']['output'];
  steps: Array<SessionSetupStepResult>;
};

export type Image = {
  __typename?: 'Image';
  id: Scalars['ID']['output'];
  storageKey: Scalars['String']['output'];
  url: Scalars['String']['output'];
};

export type KlipsoBasketExport = {
  __typename?: 'KlipsoBasketExport';
  currency?: Maybe<Scalars['String']['output']>;
  etat?: Maybe<Scalars['String']['output']>;
  exportedAt: Scalars['DateTime']['output'];
  gaiaPanierId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  klipsoUrl?: Maybe<Scalars['String']['output']>;
  lines: Array<KlipsoBasketExportLine>;
  linkedBrief?: Maybe<KlipsoBasketExportBriefLink>;
  noPanier?: Maybe<Scalars['String']['output']>;
  salespersonName?: Maybe<Scalars['String']['output']>;
  simulated: Scalars['Boolean']['output'];
  totalAmount?: Maybe<Scalars['String']['output']>;
};

/** Brief d'appel associé à un export Klipso. */
export type KlipsoBasketExportBriefLink = {
  __typename?: 'KlipsoBasketExportBriefLink';
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  name?: Maybe<Scalars['String']['output']>;
};

export type KlipsoBasketExportLine = {
  __typename?: 'KlipsoBasketExportLine';
  basePrice: Scalars['String']['output'];
  code: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  gaiaLigneId?: Maybe<Scalars['ID']['output']>;
  name: Scalars['String']['output'];
  productId: Scalars['ID']['output'];
};

export type KlipsoBasketExportResult = {
  __typename?: 'KlipsoBasketExportResult';
  export: KlipsoBasketExport;
  message?: Maybe<Scalars['String']['output']>;
  skipped: Scalars['Boolean']['output'];
};

export type KlipsoBasketExportStrategy =
  | 'RECREATE'
  | 'UPDATE';

export type KlipsoExportState =
  | 'MODIFIED_SINCE_PUSH'
  | 'NEVER_PUSHED'
  | 'PUSHED';

/** Pièce jointe uploadée sur Mistral (Files API) et rattachée à la génération du plan. */
export type LlmAttachment = {
  __typename?: 'LlmAttachment';
  bytes?: Maybe<Scalars['Int']['output']>;
  createdAt: Scalars['DateTime']['output'];
  /** Si true, le fichier est attaché (document_url) à l'appel LLM de génération. */
  enabled: Scalars['Boolean']['output'];
  filename: Scalars['String']['output'];
  /** Vrai si la version OCR-isée est déjà en cache (téléchargement immédiat). */
  hasOcrCache: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  /** Langue du contenu (FR/EN) — utilisée à la génération LLM, pas pour filtrer la liste admin. */
  language: LlmAttachmentLanguage;
  mimetype?: Maybe<Scalars['String']['output']>;
};

export type LlmAttachmentLanguage =
  | 'EN'
  | 'FR';

export type LlmMode =
  | 'LIVE'
  | 'MOCK';

/** Palier de modèle Mistral, mappé sur mistral-{small,medium,large}-latest. */
export type LlmModelTier =
  | 'LARGE'
  | 'MEDIUM'
  | 'SMALL';

export type Me = {
  __typename?: 'Me';
  email: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  role?: Maybe<AppRole>;
  salesperson?: Maybe<Salesperson>;
};

export type Mutation = {
  __typename?: 'Mutation';
  /** Crée un prompt LLM (ADMIN). Toujours non-default. */
  createAppPrompt: AppPrompt;
  /** Crée une session salon × année (MANAGER ou ADMIN). Les identifiants Gaia (login / mot de passe / jeton) se posent ensuite via updateSession (ADMIN). */
  createSession: ExpoSession;
  /** Supprime un prompt (ADMIN). Refusé si isDefault. Si actif, bascule sur le default. Scopé au salon. */
  deleteAppPrompt: Scalars['Boolean']['output'];
  deleteCommercialActionPlan: Scalars['Boolean']['output'];
  /** Supprime une pièce jointe (admin/manager), côté plateforme et côté Mistral. */
  deleteLlmAttachment: Scalars['Boolean']['output'];
  /** Supprime une session (ADMIN). Échoue si des données y sont rattachées. */
  deleteSession: Scalars['Boolean']['output'];
  /** Démarre la suppression des tâches Salesforce d'un salon (ADMIN). Rend la main immédiatement ; suivre la progression via sfTaskDeletionJobs. Refusé tant que la synchro du salon est active. */
  deleteSessionSfTasks: SfTaskDeletionJob;
  /** Le commercial a lu le message des produits retirés de la vente dans Klipso : il est effacé (#50). */
  dismissRecommendationCartWithdrawnProducts: RecommendationCart;
  /** Génère (ou réutilise le cache) le brief 1 d'un exposant. Si `force` est vrai, force la régénération. */
  ensureExhibitorBrief1: ExhibitorBriefSet;
  /** Génère (ou réutilise le cache) le brief 2 d'un exposant. Si `force` est vrai, force la régénération. */
  ensureExhibitorBrief2: ExhibitorBriefSet;
  /** Génère (ou réutilise le cache) les briefs 1 et 2 d'un exposant. Idempotent. Si `force` est vrai, force la régénération des deux. */
  ensureExhibitorBriefSet: ExhibitorBriefSet;
  /** Provisionne une étape d'initialisation de session (recommender, taxonomie ou groupes). */
  ensureExpoSessionSetupStep: SessionSetupStepResult;
  /** Exporte les produits d'un brief d'appel vers Klipso (panier lié au brief). */
  exportCommercialActionPlanToKlipso: KlipsoBasketExportResult;
  exportRecommendationCartToKlipso: KlipsoBasketExportResult;
  /** Génère un plan d'action commercial depuis le panier (LLM mocké pour l'instant). */
  generateCommercialActionPlan: CommercialActionPlan;
  /** Génère le brouillon d'un mail de relance commercial à partir d'un brief d'appel généré. Non persisté. */
  generateRelanceEmail: RelanceEmailDraft;
  /** Relance la découverte auto des sources fiables du secteur (ADMIN) : recherche large + curation LLM, écrit les domaines dans newsSearchDomains. Opération longue. */
  rediscoverSectorSources: ExpoSession;
  /** Renomme un plan d'action commercial. Vide ou null → réinitialise au libellé par défaut. */
  renameCommercialActionPlan: CommercialActionPlan;
  /** Sélectionne le prompt actif pour un type donné (ADMIN). */
  setActiveAppPrompt: AppSettings;
  /** Active/désactive l'envoi d'une pièce jointe à l'appel LLM (admin/manager). */
  setLlmAttachmentEnabled: LlmAttachment;
  /** Langue du contenu de la pièce jointe (FR/EN), pour l'aligner sur la génération LLM. */
  setLlmAttachmentLanguage: LlmAttachment;
  /** Bascule le mode LLM global MOCK ↔ LIVE (ADMIN). */
  setLlmMode: AppSettings;
  /**
   * Met à jour les réglages LLM dynamiques (ADMIN) : palier de modèle, température
   * modèle (null = non définie, on n'envoie alors aucune température à l'API) et
   * température de l'agent de recherche web. Atomique (un seul Save côté UI).
   */
  setLlmModelSettings: AppSettings;
  setRecommendationCart: RecommendationCart;
  /** Active ou désactive une session dans l'app (ADMIN). Retirer révoque au passage l'autorisation de synchro Salesforce, sans supprimer les tâches déjà créées. */
  setSessionActive: ExpoSession;
  /**
   * Autorise (ou non) ce salon à pousser des tâches Salesforce (ADMIN).
   * PURE PERMISSION : ne crée et ne supprime aucune tâche. Activer ouvre la synchro du
   * prochain recalcul (cron 5h UTC ou « Recalculer ») ; désactiver la referme.
   */
  setSessionSfTaskSyncEnabled: ExpoSession;
  /** Déclenche un calcul de recommandations pour une session (admin/manager). Erreur 409 si un job est déjà en cours pour cette session. */
  triggerRecoComputation: RecoJob;
  /** Modifie un prompt LLM (ADMIN). Default éditable, jamais supprimable. Scopé au salon. */
  updateAppPrompt: AppPrompt;
  updateProductCatalogSetting: ProductCatalogAdmin;
  /** Met à jour une session (ADMIN). */
  updateSession: ExpoSession;
  /** Paramètre l'objectif commercial HT d'un commercial pour une session (admin/manager). */
  upsertSalespersonCommercialObjective: SalespersonCommercialObjective;
  /** Paramètre l'objectif commercial HT pour une session (admin/manager). */
  upsertSessionCommercialObjective: SessionCommercialObjective;
};


export type MutationCreateAppPromptArgs = {
  content: Scalars['String']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  name: Scalars['String']['input'];
  sessionId: Scalars['ID']['input'];
  type: PromptType;
};


export type MutationCreateSessionArgs = {
  input: CreateExpoSessionInput;
};


export type MutationDeleteAppPromptArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationDeleteCommercialActionPlanArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationDeleteLlmAttachmentArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationDeleteSessionArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteSessionSfTasksArgs = {
  sessionId: Scalars['ID']['input'];
};


export type MutationDismissRecommendationCartWithdrawnProductsArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationEnsureExhibitorBrief1Args = {
  exhibitorId: Scalars['ID']['input'];
  force?: InputMaybe<Scalars['Boolean']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type MutationEnsureExhibitorBrief2Args = {
  exhibitorId: Scalars['ID']['input'];
  force?: InputMaybe<Scalars['Boolean']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type MutationEnsureExhibitorBriefSetArgs = {
  exhibitorId: Scalars['ID']['input'];
  force?: InputMaybe<Scalars['Boolean']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type MutationEnsureExpoSessionSetupStepArgs = {
  sessionId: Scalars['ID']['input'];
  step: SessionSetupStep;
};


export type MutationExportCommercialActionPlanToKlipsoArgs = {
  exportStrategy?: InputMaybe<KlipsoBasketExportStrategy>;
  planId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
  simulate?: InputMaybe<Scalars['Boolean']['input']>;
};


export type MutationExportRecommendationCartToKlipsoArgs = {
  exhibitorId: Scalars['ID']['input'];
  exportStrategy?: InputMaybe<KlipsoBasketExportStrategy>;
  sessionId: Scalars['ID']['input'];
  simulate?: InputMaybe<Scalars['Boolean']['input']>;
};


export type MutationGenerateCommercialActionPlanArgs = {
  cartId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationGenerateRelanceEmailArgs = {
  planId: Scalars['ID']['input'];
};


export type MutationRediscoverSectorSourcesArgs = {
  sessionId: Scalars['ID']['input'];
};


export type MutationRenameCommercialActionPlanArgs = {
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type MutationSetActiveAppPromptArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
  type: PromptType;
};


export type MutationSetLlmAttachmentEnabledArgs = {
  enabled: Scalars['Boolean']['input'];
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationSetLlmAttachmentLanguageArgs = {
  id: Scalars['ID']['input'];
  language: LlmAttachmentLanguage;
  sessionId: Scalars['ID']['input'];
};


export type MutationSetLlmModeArgs = {
  mode: LlmMode;
  sessionId: Scalars['ID']['input'];
};


export type MutationSetLlmModelSettingsArgs = {
  modelTemperature?: InputMaybe<Scalars['Float']['input']>;
  modelTier: LlmModelTier;
  searchTemperature: Scalars['Float']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationSetRecommendationCartArgs = {
  exhibitorId: Scalars['ID']['input'];
  items: Array<CartItemInput>;
  sessionId: Scalars['ID']['input'];
};


export type MutationSetSessionActiveArgs = {
  id: Scalars['ID']['input'];
  isActive: Scalars['Boolean']['input'];
};


export type MutationSetSessionSfTaskSyncEnabledArgs = {
  enabled: Scalars['Boolean']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationTriggerRecoComputationArgs = {
  sessionId: Scalars['ID']['input'];
};


export type MutationUpdateAppPromptArgs = {
  content?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  id: Scalars['ID']['input'];
  name?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type MutationUpdateProductCatalogSettingArgs = {
  availableForAnalysis?: InputMaybe<Scalars['Boolean']['input']>;
  availableForSalonPriorities?: InputMaybe<Scalars['Boolean']['input']>;
  productId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationUpdateSessionArgs = {
  id: Scalars['ID']['input'];
  input: UpdateExpoSessionInput;
};


export type MutationUpsertSalespersonCommercialObjectiveArgs = {
  revenueTargetHt: Scalars['String']['input'];
  salespersonId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type MutationUpsertSessionCommercialObjectiveArgs = {
  revenueTargetHt: Scalars['String']['input'];
  sessionId: Scalars['ID']['input'];
};

export type PageInfo = {
  __typename?: 'PageInfo';
  endCursor?: Maybe<Scalars['String']['output']>;
  hasNextPage: Scalars['Boolean']['output'];
};

export type Product = {
  __typename?: 'Product';
  basePrice: Scalars['String']['output'];
  code: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  /** Date limite de commande VAS, ISO « YYYY-MM-DD » (Klipso x_DatelimitecommandeVAS). */
  dateLimiteCommandeVas?: Maybe<Scalars['String']['output']>;
  descriptionEn?: Maybe<Scalars['String']['output']>;
  descriptionFr?: Maybe<Scalars['String']['output']>;
  /** Famille catalogue SILMO (ex. « Communication et Promotion »). */
  familyShort?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  image?: Maybe<Image>;
  /** KPI digitaux VAS, texte libre (Klipso x_KPIdigitaux). */
  kpiDigitaux?: Maybe<Scalars['String']['output']>;
  /** Marge interne VAS, texte libre (Klipso x_MargeinterneVAS). */
  margeInterneVas?: Maybe<Scalars['String']['output']>;
  nameEn: Scalars['String']['output'];
  nameFr: Scalars['String']['output'];
  primaryImageUrl?: Maybe<Scalars['String']['output']>;
  productGroup?: Maybe<ProductGroup>;
  /** Quantité maximale commandable par ligne (Klipso produit.QteMaxi ; null = pas de plafond). */
  qteMaxi?: Maybe<Scalars['Int']['output']>;
  /** Stock total recensé (null = non géré). */
  stock?: Maybe<Scalars['Int']['output']>;
  /** Stock disponible = stock - ventes de l'édition (null = illimité / non géré). */
  stockDisponible?: Maybe<Scalars['Int']['output']>;
  type: ProductType;
};

export type ProductAudienceSegment = {
  __typename?: 'ProductAudienceSegment';
  budgetTier: BudgetTier;
  fidelity: ExhibitorFidelity;
  rankInSegment: Scalars['Int']['output'];
  segmentRevenueHt: Scalars['String']['output'];
};

export type ProductCatalogAdmin = {
  __typename?: 'ProductCatalogAdmin';
  availableForAnalysis: Scalars['Boolean']['output'];
  availableForSalonPriorities: Scalars['Boolean']['output'];
  code: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  nameEn: Scalars['String']['output'];
  nameFr: Scalars['String']['output'];
  /** Sous-famille (métadonnées reco, dernière génération de scores). */
  sousFamille?: Maybe<Scalars['String']['output']>;
  /** Sous-sous-famille (métadonnées reco, dernière génération de scores). */
  sousSousFamille?: Maybe<Scalars['String']['output']>;
  /** Stock disponible (null = illimité). */
  stockDisponible?: Maybe<Scalars['Int']['output']>;
};

export type ProductCatalogAdminConnection = {
  __typename?: 'ProductCatalogAdminConnection';
  edges: Array<ProductCatalogAdminEdge>;
  pageInfo: PageInfo;
};

export type ProductCatalogAdminEdge = {
  __typename?: 'ProductCatalogAdminEdge';
  cursor: Scalars['String']['output'];
  node: ProductCatalogAdmin;
};

export type ProductConnection = {
  __typename?: 'ProductConnection';
  edges: Array<ProductEdge>;
  pageInfo: PageInfo;
};

export type ProductEdge = {
  __typename?: 'ProductEdge';
  cursor: Scalars['String']['output'];
  node: Product;
};

export type ProductGroup = {
  __typename?: 'ProductGroup';
  descriptionEn?: Maybe<Scalars['String']['output']>;
  descriptionFr?: Maybe<Scalars['String']['output']>;
  familyShort?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  image?: Maybe<Image>;
  key: Scalars['String']['output'];
  nameEn?: Maybe<Scalars['String']['output']>;
  nameFr: Scalars['String']['output'];
  products: Array<Product>;
  sousFamille?: Maybe<Scalars['String']['output']>;
  sousSousFamille?: Maybe<Scalars['String']['output']>;
};

export type ProductScoreGeneration = {
  __typename?: 'ProductScoreGeneration';
  createdAt: Scalars['DateTime']['output'];
  /** Libellé session lake (ex. SILMO PARIS 2026). */
  dataLakeSession: Scalars['String']['output'];
  exhibitorCount: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  recommendationCount: Scalars['Int']['output'];
  sessionId: Scalars['ID']['output'];
};

export type ProductScoreGenerationConnection = {
  __typename?: 'ProductScoreGenerationConnection';
  edges: Array<ProductScoreGenerationEdge>;
  pageInfo: PageInfo;
};

export type ProductScoreGenerationEdge = {
  __typename?: 'ProductScoreGenerationEdge';
  cursor: Scalars['String']['output'];
  node: ProductScoreGeneration;
};

export type ProductType =
  | 'MEDIA'
  | 'OTHER'
  | 'SERVICE'
  | 'SPONSORSHIP'
  | 'STAND';

export type PromptCatalog = {
  __typename?: 'PromptCatalog';
  placeholders: Array<PromptPlaceholder>;
  prompts: Array<PromptTemplate>;
};

export type PromptPlaceholder = {
  __typename?: 'PromptPlaceholder';
  category: Scalars['String']['output'];
  description: Scalars['String']['output'];
  key: Scalars['String']['output'];
};

export type PromptPreviewVariable = {
  __typename?: 'PromptPreviewVariable';
  key: Scalars['String']['output'];
  resolved: Scalars['Boolean']['output'];
  value: Scalars['String']['output'];
};

export type PromptTemplate = {
  __typename?: 'PromptTemplate';
  content: Scalars['String']['output'];
  description: Scalars['String']['output'];
  filename: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
};

export type PromptType =
  | 'SYSTEM'
  | 'USER_BRIEF1'
  | 'USER_BRIEF2'
  | 'USER_MAIL'
  | 'USER_PITCH';

/** Filtre prospect/inscrit du catalogue comptes (onglets Tout / Prospects / Inscrits). */
export type ProspectScope =
  | 'ALL'
  | 'INSCRITS'
  | 'PROSPECTS';

/**
 * État de prospection Salesforce : avancement de l'inscription du compte au salon.
 * Distinct du « Statut VAS » même si les libellés prospect coïncident. `INSCRIT_ENREGISTRE`
 * est le seul état « inscrit » ; les sept autres sont des états « prospect ».
 */
export type ProspectionState =
  | 'CONTACTED_NO_DECISION'
  | 'CONTACTED_NO_RESPONSE'
  | 'INSCRIT_ENREGISTRE'
  | 'INTENTION'
  | 'INTEREST'
  | 'NOT_CONTACTED'
  | 'OPTION'
  | 'WAITLIST';

export type Query = {
  __typename?: 'Query';
  /** Initialisations de session en cours (ou récemment terminées) — état partagé entre tous les utilisateurs du panneau de gestion. */
  activeExpoSessionSetups: Array<ExpoSessionSetupState>;
  /** Prompts LLM persistés (admin/manager). Filtrable par type. */
  appPrompts: Array<AppPrompt>;
  /** Réglages applicatifs (admin/manager) : mode LLM global + prompts actifs par session. */
  appSettings: AppSettings;
  /** Sessions disponibles dans le datalake (année courante et futures) — admin/manager. */
  availableDatalakeSessions: Array<DatalakeSessionOption>;
  commercialActionPlans: Array<CommercialActionPlan>;
  exhibitor?: Maybe<Exhibitor>;
  /** Briefs 1 et 2 déjà générés pour l'exposant (lecture seule, sans appel LLM). */
  exhibitorBriefSet?: Maybe<ExhibitorBriefSet>;
  /** Bloc non-VAS édition courante + N-1 (DataLake). */
  exhibitorCurrentEditionNonVas: ExhibitorNonVasEditionBlock;
  /** Valeurs distinctes pour les filtres de colonnes (pays, etc.). */
  exhibitorFilterOptions: ExhibitorFilterOptions;
  /** Résumé financier exposant (DataLake) pour une session donnée. */
  exhibitorFinancialProfile: ExhibitorFinancialProfile;
  /** Produits recommandés regroupés par ProductGroup (même score dans une section). */
  exhibitorRecommendedItems: ExhibitorRecommendedItemsResult;
  exhibitorScoredProducts: ExhibitorScoredProductConnection;
  /** Tous les produits recommandés (non paginé), pour regroupement par origine. */
  exhibitorScoredProductsAll: ExhibitorScoredProductConnection;
  /** Lignes d’achat pour une session (DataLake), paginé. */
  exhibitorSessionLineItems: ExhibitorLineItemConnection;
  /** Historique d’achat agrégé par session (DataLake), paginé. */
  exhibitorSessionPurchaseRollups: ExhibitorSessionRollupConnection;
  exhibitors: ExhibitorConnection;
  health: Scalars['String']['output'];
  klipsoBasketExports: Array<KlipsoBasketExport>;
  /** Pièces jointes LLM d'un salon (admin/manager). L'upload se fait via POST /api/admin/attachments. */
  llmAttachments: Array<LlmAttachment>;
  me?: Maybe<Me>;
  product?: Maybe<Product>;
  /** Segments audience produit VAS (import Postgres rollup par session). */
  productAudienceSegments: Array<ProductAudienceSegment>;
  /** Catalogue produits pour paramétrage admin (manager/admin). */
  productCatalogAdmin: ProductCatalogAdminConnection;
  products: ProductConnection;
  /** Placeholders disponibles dans les prompts (variables {clé}) — admin/manager. */
  promptPlaceholders: Array<PromptPlaceholder>;
  /** Valeurs des placeholders résolues pour un exposant donné (preview admin/manager). */
  promptPreviewVariables: Array<PromptPreviewVariable>;
  /** Catalogue des prompts LLM et placeholders (admin/manager), lecture seule. */
  prompts: PromptCatalog;
  /** Jobs de calcul de recommandations (admin/manager). */
  recoJobs: RecoJobConnection;
  recommendationCart: RecommendationCart;
  salespeople: SalespersonConnection;
  salesperson?: Maybe<Salesperson>;
  /** Objectifs commerciaux HT par commercial pour une session (admin). */
  salespersonCommercialObjectives: Array<SalespersonCommercialObjective>;
  salespersonExhibitors: SalespersonExhibitorScoreConnection;
  /** Détail d'une session par son identifiant logique (slug). */
  session: ExpoSession;
  /** Objectif commercial HT paramétré pour une session (admin). */
  sessionCommercialObjective: SessionCommercialObjective;
  /** CA commandé HT agrégé pour une session lake (`[SESSION]` dans mvp_ai_vas_ventes). */
  sessionRevenue: SessionRevenue;
  /** Commerciaux affectés (principal ou secondaire) à au moins un exposant de la session (featured sur la page équipe et objectifs). Nom historique conservé. */
  sessionSecondarySalespeople: Array<Salesperson>;
  /** Résumé de l'état des artefacts d'initialisation d'une session (recommender, taxonomie, groupes). */
  sessionSetupStatus: SessionSetupStatus;
  /** Panier moyen CA VAS parmi les exposants acheteurs VAS (moyenne par compte). */
  sessionVasAverageBasket: SessionVasAverageBasket;
  /** Taux de pénétration VAS (ratio 0–1 : exposants avec ligne VAS / exposants distincts). */
  sessionVasPenetration: SessionVasPenetration;
  /** Sessions salon × année gérées par l'app (admin/manager). */
  sessions: Array<ExpoSession>;
  /** Salons retirés de l'app qui ont encore des tâches Salesforce vivantes — ADMIN. */
  sessionsWithOrphanSfTasks: Array<SessionSfTaskSummary>;
  /** Suppressions de tâches Salesforce en cours ou récemment terminées — état partagé (admin/manager). */
  sfTaskDeletionJobs: Array<SfTaskDeletionJob>;
  /** Inventaire des tâches Salesforce d'un salon avant suppression (interroge Salesforce) — ADMIN. */
  sfTaskDeletionPreview: SfTaskDeletionPreview;
  /** Ce que produira l'autorisation de synchro Salesforce au prochain recalcul (compté en base, sans appel Salesforce) — admin/manager. */
  sfTaskSyncPreview: SfTaskSyncPreview;
  sfTasks: SfTaskConnection;
  /** Arborescence catalogue VAS (catégorie → sous-familles → groupes/produits). */
  vasCatalogTree: Array<VasCatalogTreeCategory>;
};


export type QueryAppPromptsArgs = {
  sessionId: Scalars['ID']['input'];
  type?: InputMaybe<PromptType>;
};


export type QueryAppSettingsArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QueryCommercialActionPlansArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorBriefSetArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorCurrentEditionNonVasArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorFilterOptionsArgs = {
  salespersonId?: InputMaybe<Scalars['ID']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorFinancialProfileArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorRecommendedItemsArgs = {
  exhibitorId: Scalars['ID']['input'];
  productScoreGenerationId?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorScoredProductsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  exhibitorId: Scalars['ID']['input'];
  first?: InputMaybe<Scalars['Int']['input']>;
  productScoreGenerationId?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorScoredProductsAllArgs = {
  exhibitorId: Scalars['ID']['input'];
  productScoreGenerationId?: InputMaybe<Scalars['ID']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorSessionLineItemsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  exhibitorId: Scalars['ID']['input'];
  first?: InputMaybe<Scalars['Int']['input']>;
  session?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
  vasFilter?: InputMaybe<VasLineFilter>;
};


export type QueryExhibitorSessionPurchaseRollupsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  exhibitorId: Scalars['ID']['input'];
  first?: InputMaybe<Scalars['Int']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryExhibitorsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<ExhibitorPrioritizedFilter>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
  sort?: InputMaybe<ExhibitorPrioritizedSortInput>;
};


export type QueryKlipsoBasketExportsArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryLlmAttachmentsArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QueryProductArgs = {
  id: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryProductAudienceSegmentsArgs = {
  productId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QueryProductCatalogAdminArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryProductsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryPromptPreviewVariablesArgs = {
  exhibitorId: Scalars['ID']['input'];
};


export type QueryPromptsArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QueryRecoJobsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryRecommendationCartArgs = {
  exhibitorId: Scalars['ID']['input'];
  sessionId: Scalars['ID']['input'];
};


export type QuerySalespeopleArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
};


export type QuerySalespersonArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySalespersonCommercialObjectivesArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySalespersonExhibitorsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<ExhibitorPrioritizedFilter>;
  first?: InputMaybe<Scalars['Int']['input']>;
  salespersonId: Scalars['ID']['input'];
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
  sort?: InputMaybe<ExhibitorPrioritizedSortInput>;
};


export type QuerySessionArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySessionCommercialObjectiveArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySessionRevenueArgs = {
  sessionId: Scalars['ID']['input'];
  vasOnly?: InputMaybe<Scalars['Boolean']['input']>;
};


export type QuerySessionSecondarySalespeopleArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySessionSetupStatusArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySessionVasAverageBasketArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySessionVasPenetrationArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySessionsArgs = {
  activeOnly?: InputMaybe<Scalars['Boolean']['input']>;
};


export type QuerySfTaskDeletionPreviewArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySfTaskSyncPreviewArgs = {
  sessionId: Scalars['ID']['input'];
};


export type QuerySfTasksArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: InputMaybe<Scalars['Int']['input']>;
  search?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
};


export type QueryVasCatalogTreeArgs = {
  category?: InputMaybe<Scalars['String']['input']>;
  sessionId: Scalars['ID']['input'];
  subFamily?: InputMaybe<Scalars['String']['input']>;
  subSubFamily?: InputMaybe<Scalars['String']['input']>;
};

/** Job de calcul de recommandations (déclenché par cron ou action admin). */
export type RecoJob = {
  __typename?: 'RecoJob';
  createdAt: Scalars['DateTime']['output'];
  error?: Maybe<Scalars['String']['output']>;
  exhibitorCount?: Maybe<Scalars['Int']['output']>;
  finishedAt?: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  importedAt?: Maybe<Scalars['DateTime']['output']>;
  message?: Maybe<Scalars['String']['output']>;
  percent: Scalars['Int']['output'];
  phase?: Maybe<Scalars['String']['output']>;
  /** URL de téléchargement du CSV priorisation (si DONE). */
  priorisationDownloadUrl?: Maybe<Scalars['String']['output']>;
  productScoreGenerationId?: Maybe<Scalars['ID']['output']>;
  recommendationCount?: Maybe<Scalars['Int']['output']>;
  /** URL de téléchargement du CSV recommandations (si DONE). */
  recommendationsDownloadUrl?: Maybe<Scalars['String']['output']>;
  sessionId: Scalars['ID']['output'];
  sfSyncFinishedAt?: Maybe<Scalars['DateTime']['output']>;
  sfSyncMessage?: Maybe<Scalars['String']['output']>;
  sfSyncStartedAt?: Maybe<Scalars['DateTime']['output']>;
  /** PENDING | RUNNING | DONE | ERROR | SKIPPED — sync tâches SF post-import. */
  sfSyncStatus?: Maybe<Scalars['String']['output']>;
  sfTasksCreated?: Maybe<Scalars['Int']['output']>;
  sfTasksSkipped?: Maybe<Scalars['Int']['output']>;
  sfTasksUpdated?: Maybe<Scalars['Int']['output']>;
  startedAt?: Maybe<Scalars['DateTime']['output']>;
  /** PENDING | RUNNING | DONE | ERROR */
  status: Scalars['String']['output'];
  /** CRON | ADMIN */
  triggeredBy: Scalars['String']['output'];
};

export type RecoJobConnection = {
  __typename?: 'RecoJobConnection';
  edges: Array<RecoJobEdge>;
  pageInfo: PageInfo;
};

export type RecoJobEdge = {
  __typename?: 'RecoJobEdge';
  cursor: Scalars['String']['output'];
  node: RecoJob;
};

export type RecommendationCart = {
  __typename?: 'RecommendationCart';
  exhibitorId: Scalars['ID']['output'];
  id: Scalars['ID']['output'];
  items: Array<RecommendationCartItem>;
  klipsoExportState: KlipsoExportState;
  lastKlipsoExport?: Maybe<KlipsoBasketExport>;
  salespersonId: Scalars['ID']['output'];
  updatedAt: Scalars['DateTime']['output'];
  /** Produits retirés automatiquement car retirés de la vente dans Klipso (#50), jusqu'à ce que le commercial ferme le message. */
  withdrawnProducts: Array<RecommendationCartWithdrawnProduct>;
};

export type RecommendationCartItem = {
  __typename?: 'RecommendationCartItem';
  id: Scalars['ID']['output'];
  product: Product;
  /** Quantité de ce produit dans le panier (>= 1). */
  quantity: Scalars['Int']['output'];
};

/** Produit retiré par l'import du matin parce que Klipso l'a retiré de la vente (invisible front + back). */
export type RecommendationCartWithdrawnProduct = {
  __typename?: 'RecommendationCartWithdrawnProduct';
  code: Scalars['String']['output'];
  nameEn: Scalars['String']['output'];
  nameFr: Scalars['String']['output'];
  productId: Scalars['ID']['output'];
  /** Quantité qui était au panier (0 si le produit n'était que dans un brief). */
  quantity: Scalars['Int']['output'];
  removedAt: Scalars['DateTime']['output'];
  /** Nombre de briefs pas encore envoyés à Klipso dont le produit a été retiré. */
  removedFromBriefCount: Scalars['Int']['output'];
  removedFromCart: Scalars['Boolean']['output'];
};

/** Brouillon de mail de relance commercial (objet + corps générés par IA), à composer dans la messagerie du commercial via mailto. */
export type RelanceEmailDraft = {
  __typename?: 'RelanceEmailDraft';
  body: Scalars['String']['output'];
  /** Locale de rédaction du mail (fr-FR / en-GB), déduite du pays exposant. */
  locale: Scalars['String']['output'];
  /** Email du destinataire (null si l'exposant n'a pas de contact renseigné). */
  recipientEmail?: Maybe<Scalars['String']['output']>;
  recipientName: Scalars['String']['output'];
  subject: Scalars['String']['output'];
};

export type Salesperson = {
  __typename?: 'Salesperson';
  assignedExhibitorCount: Scalars['Int']['output'];
  email: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  /** Commercial Comexposium (e-mail @comexposium.com) ; faux pour une régie (Promosalons, Salonifrancesi, IEC…). */
  isComexposium: Scalars['Boolean']['output'];
  name: Scalars['String']['output'];
};

/**
 * Objectif de CA commercial paramétré pour un commercial et une session (`[SESSION]` du lake),
 * persisté côté Postgres et configurable depuis l'onglet admin « Objectifs commerciaux ».
 */
export type SalespersonCommercialObjective = {
  __typename?: 'SalespersonCommercialObjective';
  currency: Scalars['String']['output'];
  /** CA VAS réalisé HT sur le portefeuille du commercial (session courante). */
  revenueAchievedHt: Scalars['String']['output'];
  /** Objectif HT (chaîne décimale, alignée sur `SessionRevenue.revenueHt`). */
  revenueTargetHt: Scalars['String']['output'];
  salesperson: Salesperson;
  session: Scalars['String']['output'];
  sessionId: Scalars['ID']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type SalespersonConnection = {
  __typename?: 'SalespersonConnection';
  edges: Array<SalespersonEdge>;
  pageInfo: PageInfo;
};

export type SalespersonEdge = {
  __typename?: 'SalespersonEdge';
  cursor: Scalars['String']['output'];
  node: Salesperson;
};

export type SalespersonExhibitorScoreConnection = {
  __typename?: 'SalespersonExhibitorScoreConnection';
  edges: Array<SalespersonExhibitorScoreEdge>;
  maxScore: Scalars['Float']['output'];
  pageInfo: PageInfo;
};

export type SalespersonExhibitorScoreEdge = {
  __typename?: 'SalespersonExhibitorScoreEdge';
  cursor: Scalars['String']['output'];
  exhibitor: Exhibitor;
  /** Position 1-based dans la liste triée (priorité import puis sans prio). */
  rank: Scalars['Int']['output'];
  score: Scalars['Float']['output'];
};

/**
 * Objectif de CA commercial paramétré pour une session (`[SESSION]` du lake),
 * persisté côté Postgres et configurable depuis l'onglet admin « Objectifs commerciaux ».
 */
export type SessionCommercialObjective = {
  __typename?: 'SessionCommercialObjective';
  currency: Scalars['String']['output'];
  /** Objectif HT (chaîne décimale, alignée sur `SessionRevenue.revenueHt`). */
  revenueTargetHt: Scalars['String']['output'];
  /** Libellé session lake (ex. SILMO PARIS 2026). */
  session: Scalars['String']['output'];
  sessionId: Scalars['ID']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type SessionRevenue = {
  __typename?: 'SessionRevenue';
  currency: Scalars['String']['output'];
  /** Somme CA HT (chaîne décimale, ex. \"1234567.89\"), aligné catalogue produit. */
  revenueHt: Scalars['String']['output'];
  session: Scalars['String']['output'];
  /** Vrai si le total ne inclut que les lignes avec code marketing VAS. */
  vasOnly: Scalars['Boolean']['output'];
};

export type SessionSetupStatus = {
  __typename?: 'SessionSetupStatus';
  groups: Scalars['Boolean']['output'];
  recommender: Scalars['Boolean']['output'];
  taxonomy: Scalars['Boolean']['output'];
};

export type SessionSetupStep =
  | 'GROUPS'
  | 'IMPORT'
  | 'RECO'
  | 'TAXONOMY';

export type SessionSetupStepResult = {
  __typename?: 'SessionSetupStepResult';
  message?: Maybe<Scalars['String']['output']>;
  /** Progression live de l'étape (0-100), surtout pour le calcul des recommandations. */
  percent?: Maybe<Scalars['Float']['output']>;
  status: SessionSetupStepStatus;
  step: SessionSetupStep;
};

export type SessionSetupStepStatus =
  | 'COMPLETED'
  | 'FAILED'
  | 'PENDING'
  | 'RUNNING'
  | 'SKIPPED';

/** Salon retiré de l'app conservant des tâches Salesforce vivantes. */
export type SessionSfTaskSummary = {
  __typename?: 'SessionSfTaskSummary';
  displayName: Scalars['String']['output'];
  sessionId: Scalars['ID']['output'];
  taskCount: Scalars['Int']['output'];
};

export type SessionVasAverageBasket = {
  __typename?: 'SessionVasAverageBasket';
  /** Panier moyen HT (chaîne décimale). */
  averageBasketHt: Scalars['String']['output'];
  currency: Scalars['String']['output'];
  session: Scalars['String']['output'];
};

export type SessionVasPenetration = {
  __typename?: 'SessionVasPenetration';
  /** Ratio 0–1 (ex. \"0.37500000\") pour affichage pourcentage côté client. */
  penetrationRate: Scalars['String']['output'];
  session: Scalars['String']['output'];
};

export type SfTask = {
  __typename?: 'SfTask';
  createdAt: Scalars['DateTime']['output'];
  exhibitor: Exhibitor;
  id: Scalars['ID']['output'];
  /** Date de la dernière génération de scores reflétée sur la tâche. */
  lastProductScoreGenerationAt: Scalars['DateTime']['output'];
  lastProductScoreGenerationId: Scalars['ID']['output'];
  salesperson?: Maybe<Salesperson>;
  sfTaskId: Scalars['ID']['output'];
  sfTaskUrl?: Maybe<Scalars['String']['output']>;
  status: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type SfTaskConnection = {
  __typename?: 'SfTaskConnection';
  edges: Array<SfTaskEdge>;
  pageInfo: PageInfo;
};

/** Progression d'une suppression de tâches Salesforce (état partagé, pollé par le front). */
export type SfTaskDeletionJob = {
  __typename?: 'SfTaskDeletionJob';
  deleted: Scalars['Int']['output'];
  /** Simulation : `deleted` compte ce qui AURAIT été supprimé, rien ne l'a été. */
  dryRun: Scalars['Boolean']['output'];
  error?: Maybe<Scalars['String']['output']>;
  finishedAt?: Maybe<Scalars['DateTime']['output']>;
  id: Scalars['ID']['output'];
  processed: Scalars['Int']['output'];
  sessionId: Scalars['ID']['output'];
  /** Tâches conservées : créées par un humain, ou refusées par Salesforce. */
  skipped: Scalars['Int']['output'];
  startedAt: Scalars['DateTime']['output'];
  /** RUNNING, DONE ou ERROR. */
  status: Scalars['String']['output'];
  total: Scalars['Int']['output'];
};

/** Inventaire réel côté Salesforce avant suppression. */
export type SfTaskDeletionPreview = {
  __typename?: 'SfTaskDeletionPreview';
  /** Connues en base mais absentes de Salesforce (déjà supprimées à la main). */
  alreadyAbsent: Scalars['Int']['output'];
  byStatus: Array<SfTaskStatusCount>;
  /** Supprimables : créées par l'utilisateur d'intégration VAS. */
  deletable: Scalars['Int']['output'];
  /** SF_TASK_SYNC_DRY_RUN actif (staging) : la suppression sera simulée, rien ne partira de l'org Salesforce. */
  dryRun: Scalars['Boolean']['output'];
  /** Créées par quelqu'un d'autre : jamais supprimées. */
  foreign: Scalars['Int']['output'];
  /** Parmi les supprimables, celles qu'un commercial a déjà travaillées. */
  handledBySalesRep: Scalars['Int']['output'];
  /** Tâches connues en base pour ce salon (hors tâches simulées en dry-run). */
  localTaskCount: Scalars['Int']['output'];
  presentInSalesforce: Scalars['Int']['output'];
  salesforceConfigured: Scalars['Boolean']['output'];
  sessionId: Scalars['ID']['output'];
  /** La suppression est refusée tant que c'est vrai (le prochain recalcul recréerait tout). */
  syncEnabled: Scalars['Boolean']['output'];
};

export type SfTaskEdge = {
  __typename?: 'SfTaskEdge';
  cursor: Scalars['String']['output'];
  node: SfTask;
};

export type SfTaskStatusCount = {
  __typename?: 'SfTaskStatusCount';
  count: Scalars['Int']['output'];
  status: Scalars['String']['output'];
};

/** Ce que l'autorisation de synchro produira au prochain recalcul (compté en base). */
export type SfTaskSyncPreview = {
  __typename?: 'SfTaskSyncPreview';
  /** Exposants du dernier calcul ayant un commercial rattaché — le périmètre de la synchro. */
  eligibleExhibitorCount: Scalars['Int']['output'];
  enabled: Scalars['Boolean']['output'];
  /** Toutes les tâches connues pour ce salon, éligibles ou non. */
  existingTaskCount: Scalars['Int']['output'];
  /** Faux en dev/CI : la synchro ne pousserait rien même autorisée. */
  salesforceConfigured: Scalars['Boolean']['output'];
  sessionId: Scalars['ID']['output'];
  /** Tâches qui seront CRÉÉES au prochain recalcul. C'est le chiffre à annoncer avant d'activer. */
  tasksToCreate: Scalars['Int']['output'];
  /** Tâches qui seront mises à jour (exposant ayant déjà une tâche). */
  tasksToUpdate: Scalars['Int']['output'];
};

export type SortDirection =
  | 'ASC'
  | 'DESC';

export type TaxonomyDimension =
  | 'ACTIVITY_CATEGORY'
  | 'ACTIVITY_DOMAIN'
  | 'IMPLANTATION';

export type TaxonomyTerm = {
  __typename?: 'TaxonomyTerm';
  code: Scalars['String']['output'];
  dimension: TaxonomyDimension;
  id: Scalars['ID']['output'];
  isActive: Scalars['Boolean']['output'];
  labelEn: Scalars['String']['output'];
  labelFr: Scalars['String']['output'];
  needsReview: Scalars['Boolean']['output'];
  sessionId: Scalars['ID']['output'];
  sortOrder: Scalars['Int']['output'];
};

export type UpdateExpoSessionInput = {
  calypsoDossierBaseUrl?: InputMaybe<Scalars['String']['input']>;
  codeAnalytique?: InputMaybe<Scalars['String']['input']>;
  dataLakeSessionLabel?: InputMaybe<Scalars['String']['input']>;
  displayName?: InputMaybe<Scalars['String']['input']>;
  gaiaEventId?: InputMaybe<Scalars['String']['input']>;
  isActive?: InputMaybe<Scalars['Boolean']['input']>;
  /** Login Gaia en clair. Écriture seule — le backend encode login:password en jeton Basic. */
  klipsoBasicLogin?: InputMaybe<Scalars['String']['input']>;
  /** Mot de passe Gaia en clair. Écriture seule — jamais renvoyé en lecture. */
  klipsoBasicPassword?: InputMaybe<Scalars['String']['input']>;
  /** Jeton HTTP Basic Gaia (base64 login:password). Écriture seule — jamais renvoyé en lecture. */
  klipsoBasicToken?: InputMaybe<Scalars['String']['input']>;
  klipsoInstance?: InputMaybe<Scalars['String']['input']>;
  newsMaxAgeDays?: InputMaybe<Scalars['Int']['input']>;
  newsMaxArticles?: InputMaybe<Scalars['Int']['input']>;
  newsMinConfidence?: InputMaybe<Scalars['Float']['input']>;
  newsModelTier?: InputMaybe<LlmModelTier>;
  newsNameStopwords?: InputMaybe<Array<Scalars['String']['input']>>;
  newsSearchDomains?: InputMaybe<Array<Scalars['String']['input']>>;
  previousSessionId?: InputMaybe<Scalars['ID']['input']>;
  salonName?: InputMaybe<Scalars['String']['input']>;
  salonWebsiteUrl?: InputMaybe<Scalars['String']['input']>;
  sector?: InputMaybe<Scalars['String']['input']>;
  year?: InputMaybe<Scalars['Int']['input']>;
};

export type VasCatalogTreeCategory = {
  __typename?: 'VasCatalogTreeCategory';
  familyShort: Scalars['String']['output'];
  groupCount: Scalars['Int']['output'];
  productCount: Scalars['Int']['output'];
  subFamilies: Array<VasCatalogTreeSubFamily>;
};

export type VasCatalogTreeItem = Product | ProductGroup;

export type VasCatalogTreeSubFamily = {
  __typename?: 'VasCatalogTreeSubFamily';
  name: Scalars['String']['output'];
  productCount: Scalars['Int']['output'];
  subSubFamilies: Array<VasCatalogTreeSubSubFamily>;
};

export type VasCatalogTreeSubSubFamily = {
  __typename?: 'VasCatalogTreeSubSubFamily';
  items: Array<VasCatalogTreeItem>;
  name: Scalars['String']['output'];
};

export type VasLineFilter =
  | 'ALL'
  | 'NON_VAS_ONLY'
  | 'VAS_ONLY';
