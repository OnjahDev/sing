import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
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

export enum AppRole {
  Admin = 'ADMIN',
  Manager = 'MANAGER',
  Sales = 'SALES'
}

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

export enum BudgetTier {
  High = 'HIGH',
  Low = 'LOW',
  Medium = 'MEDIUM'
}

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

export enum ExhibitorFidelity {
  Churned = 'CHURNED',
  LoyalFormerExhibitor = 'LOYAL_FORMER_EXHIBITOR',
  New = 'NEW',
  UltraLoyal = 'ULTRA_LOYAL'
}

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
export enum ExhibitorPrioritizedSortField {
  AnneeParticipationPrec = 'ANNEE_PARTICIPATION_PREC',
  CaHorsVas = 'CA_HORS_VAS',
  CaHorsVasPrec = 'CA_HORS_VAS_PREC',
  CaVas = 'CA_VAS',
  CaVasPrec = 'CA_VAS_PREC',
  CompanyName = 'COMPANY_NAME',
  Country = 'COUNTRY',
  IncrementVas = 'INCREMENT_VAS',
  PotentielVas = 'POTENTIEL_VAS',
  ProspectionState = 'PROSPECTION_STATE',
  SfStatus = 'SF_STATUS',
  SurfaceDelta = 'SURFACE_DELTA',
  SurfaceStandNu = 'SURFACE_STAND_NU',
  SurfaceStandNuPrec = 'SURFACE_STAND_NU_PREC'
}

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
export enum ExhibitorSfStatus {
  ContactedNoDecision = 'CONTACTED_NO_DECISION',
  ContactedNoResponse = 'CONTACTED_NO_RESPONSE',
  Intention = 'INTENTION',
  Interest = 'INTEREST',
  /** Statut Salesforce indisponible. */
  Na = 'NA',
  NotContacted = 'NOT_CONTACTED',
  Option = 'OPTION',
  /** Refus de la VAS par l'exposant. */
  Refused = 'REFUSED',
  VasPurchased = 'VAS_PURCHASED',
  Waitlist = 'WAITLIST',
  /** Exposant désisté. */
  Withdrawn = 'WITHDRAWN'
}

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

export enum KlipsoBasketExportStrategy {
  Recreate = 'RECREATE',
  Update = 'UPDATE'
}

export enum KlipsoExportState {
  ModifiedSincePush = 'MODIFIED_SINCE_PUSH',
  NeverPushed = 'NEVER_PUSHED',
  Pushed = 'PUSHED'
}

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

export enum LlmAttachmentLanguage {
  En = 'EN',
  Fr = 'FR'
}

export enum LlmMode {
  Live = 'LIVE',
  Mock = 'MOCK'
}

/** Palier de modèle Mistral, mappé sur mistral-{small,medium,large}-latest. */
export enum LlmModelTier {
  Large = 'LARGE',
  Medium = 'MEDIUM',
  Small = 'SMALL'
}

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

export enum ProductType {
  Media = 'MEDIA',
  Other = 'OTHER',
  Service = 'SERVICE',
  Sponsorship = 'SPONSORSHIP',
  Stand = 'STAND'
}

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

export enum PromptType {
  System = 'SYSTEM',
  UserBrief1 = 'USER_BRIEF1',
  UserBrief2 = 'USER_BRIEF2',
  UserMail = 'USER_MAIL',
  UserPitch = 'USER_PITCH'
}

/** Filtre prospect/inscrit du catalogue comptes (onglets Tout / Prospects / Inscrits). */
export enum ProspectScope {
  All = 'ALL',
  Inscrits = 'INSCRITS',
  Prospects = 'PROSPECTS'
}

/**
 * État de prospection Salesforce : avancement de l'inscription du compte au salon.
 * Distinct du « Statut VAS » même si les libellés prospect coïncident. `INSCRIT_ENREGISTRE`
 * est le seul état « inscrit » ; les sept autres sont des états « prospect ».
 */
export enum ProspectionState {
  ContactedNoDecision = 'CONTACTED_NO_DECISION',
  ContactedNoResponse = 'CONTACTED_NO_RESPONSE',
  InscritEnregistre = 'INSCRIT_ENREGISTRE',
  Intention = 'INTENTION',
  Interest = 'INTEREST',
  NotContacted = 'NOT_CONTACTED',
  Option = 'OPTION',
  Waitlist = 'WAITLIST'
}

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

export enum SessionSetupStep {
  Groups = 'GROUPS',
  Import = 'IMPORT',
  Reco = 'RECO',
  Taxonomy = 'TAXONOMY'
}

export type SessionSetupStepResult = {
  __typename?: 'SessionSetupStepResult';
  message?: Maybe<Scalars['String']['output']>;
  /** Progression live de l'étape (0-100), surtout pour le calcul des recommandations. */
  percent?: Maybe<Scalars['Float']['output']>;
  status: SessionSetupStepStatus;
  step: SessionSetupStep;
};

export enum SessionSetupStepStatus {
  Completed = 'COMPLETED',
  Failed = 'FAILED',
  Pending = 'PENDING',
  Running = 'RUNNING',
  Skipped = 'SKIPPED'
}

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

export enum SortDirection {
  Asc = 'ASC',
  Desc = 'DESC'
}

export enum TaxonomyDimension {
  ActivityCategory = 'ACTIVITY_CATEGORY',
  ActivityDomain = 'ACTIVITY_DOMAIN',
  Implantation = 'IMPLANTATION'
}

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

export enum VasLineFilter {
  All = 'ALL',
  NonVasOnly = 'NON_VAS_ONLY',
  VasOnly = 'VAS_ONLY'
}

export type WithIndex<TObject> = TObject & Record<string, any>;
export type ResolversObject<TObject> = WithIndex<TObject>;

export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping of union types */
export type ResolversUnionTypes<_RefType extends Record<string, unknown>> = ResolversObject<{
  ExhibitorRecommendedItem:
    | ( ExhibitorRecommendedGroupItem )
    | ( ExhibitorRecommendedProductItem )
  ;
  VasCatalogTreeItem:
    | ( Product )
    | ( ProductGroup )
  ;
}>;


/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = ResolversObject<{
  AppPrompt: ResolverTypeWrapper<AppPrompt>;
  AppRole: AppRole;
  AppSettings: ResolverTypeWrapper<AppSettings>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  BudgetTier: BudgetTier;
  CartItemInput: CartItemInput;
  CommercialActionPlan: ResolverTypeWrapper<CommercialActionPlan>;
  CommercialActionPlanBrief3: ResolverTypeWrapper<CommercialActionPlanBrief3>;
  CommercialActionPlanContent: ResolverTypeWrapper<CommercialActionPlanContent>;
  CommercialActionPlanParty: ResolverTypeWrapper<CommercialActionPlanParty>;
  CommercialActionPlanProduct: ResolverTypeWrapper<CommercialActionPlanProduct>;
  CommercialActionPlanProductPitch: ResolverTypeWrapper<CommercialActionPlanProductPitch>;
  CreateExpoSessionInput: CreateExpoSessionInput;
  DatalakeSessionOption: ResolverTypeWrapper<DatalakeSessionOption>;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  Exhibitor: ResolverTypeWrapper<Exhibitor>;
  ExhibitorBriefSet: ResolverTypeWrapper<ExhibitorBriefSet>;
  ExhibitorConnection: ResolverTypeWrapper<ExhibitorConnection>;
  ExhibitorEdge: ResolverTypeWrapper<ExhibitorEdge>;
  ExhibitorFidelity: ExhibitorFidelity;
  ExhibitorFilterOptions: ResolverTypeWrapper<ExhibitorFilterOptions>;
  ExhibitorFinancialProfile: ResolverTypeWrapper<ExhibitorFinancialProfile>;
  ExhibitorLineItem: ResolverTypeWrapper<ExhibitorLineItem>;
  ExhibitorLineItemConnection: ResolverTypeWrapper<ExhibitorLineItemConnection>;
  ExhibitorLineItemEdge: ResolverTypeWrapper<ExhibitorLineItemEdge>;
  ExhibitorNonVasEditionBlock: ResolverTypeWrapper<ExhibitorNonVasEditionBlock>;
  ExhibitorPrioritizedFilter: ExhibitorPrioritizedFilter;
  ExhibitorPrioritizedSortField: ExhibitorPrioritizedSortField;
  ExhibitorPrioritizedSortInput: ExhibitorPrioritizedSortInput;
  ExhibitorRecommendedGroupItem: ResolverTypeWrapper<ExhibitorRecommendedGroupItem>;
  ExhibitorRecommendedItem: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['ExhibitorRecommendedItem']>;
  ExhibitorRecommendedItemsResult: ResolverTypeWrapper<Omit<ExhibitorRecommendedItemsResult, 'items'> & { items: Array<ResolversTypes['ExhibitorRecommendedItem']> }>;
  ExhibitorRecommendedProductItem: ResolverTypeWrapper<ExhibitorRecommendedProductItem>;
  ExhibitorScoredProductConnection: ResolverTypeWrapper<ExhibitorScoredProductConnection>;
  ExhibitorScoredProductEdge: ResolverTypeWrapper<ExhibitorScoredProductEdge>;
  ExhibitorSessionRollup: ResolverTypeWrapper<ExhibitorSessionRollup>;
  ExhibitorSessionRollupConnection: ResolverTypeWrapper<ExhibitorSessionRollupConnection>;
  ExhibitorSessionRollupEdge: ResolverTypeWrapper<ExhibitorSessionRollupEdge>;
  ExhibitorSfStatus: ExhibitorSfStatus;
  ExpoSession: ResolverTypeWrapper<ExpoSession>;
  ExpoSessionSetupState: ResolverTypeWrapper<ExpoSessionSetupState>;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Image: ResolverTypeWrapper<Image>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  JSON: ResolverTypeWrapper<Scalars['JSON']['output']>;
  KlipsoBasketExport: ResolverTypeWrapper<KlipsoBasketExport>;
  KlipsoBasketExportBriefLink: ResolverTypeWrapper<KlipsoBasketExportBriefLink>;
  KlipsoBasketExportLine: ResolverTypeWrapper<KlipsoBasketExportLine>;
  KlipsoBasketExportResult: ResolverTypeWrapper<KlipsoBasketExportResult>;
  KlipsoBasketExportStrategy: KlipsoBasketExportStrategy;
  KlipsoExportState: KlipsoExportState;
  LlmAttachment: ResolverTypeWrapper<LlmAttachment>;
  LlmAttachmentLanguage: LlmAttachmentLanguage;
  LlmMode: LlmMode;
  LlmModelTier: LlmModelTier;
  Me: ResolverTypeWrapper<Me>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  PageInfo: ResolverTypeWrapper<PageInfo>;
  Product: ResolverTypeWrapper<Product>;
  ProductAudienceSegment: ResolverTypeWrapper<ProductAudienceSegment>;
  ProductCatalogAdmin: ResolverTypeWrapper<ProductCatalogAdmin>;
  ProductCatalogAdminConnection: ResolverTypeWrapper<ProductCatalogAdminConnection>;
  ProductCatalogAdminEdge: ResolverTypeWrapper<ProductCatalogAdminEdge>;
  ProductConnection: ResolverTypeWrapper<ProductConnection>;
  ProductEdge: ResolverTypeWrapper<ProductEdge>;
  ProductGroup: ResolverTypeWrapper<ProductGroup>;
  ProductScoreGeneration: ResolverTypeWrapper<ProductScoreGeneration>;
  ProductScoreGenerationConnection: ResolverTypeWrapper<ProductScoreGenerationConnection>;
  ProductScoreGenerationEdge: ResolverTypeWrapper<ProductScoreGenerationEdge>;
  ProductType: ProductType;
  PromptCatalog: ResolverTypeWrapper<PromptCatalog>;
  PromptPlaceholder: ResolverTypeWrapper<PromptPlaceholder>;
  PromptPreviewVariable: ResolverTypeWrapper<PromptPreviewVariable>;
  PromptTemplate: ResolverTypeWrapper<PromptTemplate>;
  PromptType: PromptType;
  ProspectScope: ProspectScope;
  ProspectionState: ProspectionState;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  RecoJob: ResolverTypeWrapper<RecoJob>;
  RecoJobConnection: ResolverTypeWrapper<RecoJobConnection>;
  RecoJobEdge: ResolverTypeWrapper<RecoJobEdge>;
  RecommendationCart: ResolverTypeWrapper<RecommendationCart>;
  RecommendationCartItem: ResolverTypeWrapper<RecommendationCartItem>;
  RecommendationCartWithdrawnProduct: ResolverTypeWrapper<RecommendationCartWithdrawnProduct>;
  RelanceEmailDraft: ResolverTypeWrapper<RelanceEmailDraft>;
  Salesperson: ResolverTypeWrapper<Salesperson>;
  SalespersonCommercialObjective: ResolverTypeWrapper<SalespersonCommercialObjective>;
  SalespersonConnection: ResolverTypeWrapper<SalespersonConnection>;
  SalespersonEdge: ResolverTypeWrapper<SalespersonEdge>;
  SalespersonExhibitorScoreConnection: ResolverTypeWrapper<SalespersonExhibitorScoreConnection>;
  SalespersonExhibitorScoreEdge: ResolverTypeWrapper<SalespersonExhibitorScoreEdge>;
  SessionCommercialObjective: ResolverTypeWrapper<SessionCommercialObjective>;
  SessionRevenue: ResolverTypeWrapper<SessionRevenue>;
  SessionSetupStatus: ResolverTypeWrapper<SessionSetupStatus>;
  SessionSetupStep: SessionSetupStep;
  SessionSetupStepResult: ResolverTypeWrapper<SessionSetupStepResult>;
  SessionSetupStepStatus: SessionSetupStepStatus;
  SessionSfTaskSummary: ResolverTypeWrapper<SessionSfTaskSummary>;
  SessionVasAverageBasket: ResolverTypeWrapper<SessionVasAverageBasket>;
  SessionVasPenetration: ResolverTypeWrapper<SessionVasPenetration>;
  SfTask: ResolverTypeWrapper<SfTask>;
  SfTaskConnection: ResolverTypeWrapper<SfTaskConnection>;
  SfTaskDeletionJob: ResolverTypeWrapper<SfTaskDeletionJob>;
  SfTaskDeletionPreview: ResolverTypeWrapper<SfTaskDeletionPreview>;
  SfTaskEdge: ResolverTypeWrapper<SfTaskEdge>;
  SfTaskStatusCount: ResolverTypeWrapper<SfTaskStatusCount>;
  SfTaskSyncPreview: ResolverTypeWrapper<SfTaskSyncPreview>;
  SortDirection: SortDirection;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  TaxonomyDimension: TaxonomyDimension;
  TaxonomyTerm: ResolverTypeWrapper<TaxonomyTerm>;
  UpdateExpoSessionInput: UpdateExpoSessionInput;
  VasCatalogTreeCategory: ResolverTypeWrapper<Omit<VasCatalogTreeCategory, 'subFamilies'> & { subFamilies: Array<ResolversTypes['VasCatalogTreeSubFamily']> }>;
  VasCatalogTreeItem: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['VasCatalogTreeItem']>;
  VasCatalogTreeSubFamily: ResolverTypeWrapper<Omit<VasCatalogTreeSubFamily, 'subSubFamilies'> & { subSubFamilies: Array<ResolversTypes['VasCatalogTreeSubSubFamily']> }>;
  VasCatalogTreeSubSubFamily: ResolverTypeWrapper<Omit<VasCatalogTreeSubSubFamily, 'items'> & { items: Array<ResolversTypes['VasCatalogTreeItem']> }>;
  VasLineFilter: VasLineFilter;
}>;

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = ResolversObject<{
  AppPrompt: AppPrompt;
  AppSettings: AppSettings;
  Boolean: Scalars['Boolean']['output'];
  CartItemInput: CartItemInput;
  CommercialActionPlan: CommercialActionPlan;
  CommercialActionPlanBrief3: CommercialActionPlanBrief3;
  CommercialActionPlanContent: CommercialActionPlanContent;
  CommercialActionPlanParty: CommercialActionPlanParty;
  CommercialActionPlanProduct: CommercialActionPlanProduct;
  CommercialActionPlanProductPitch: CommercialActionPlanProductPitch;
  CreateExpoSessionInput: CreateExpoSessionInput;
  DatalakeSessionOption: DatalakeSessionOption;
  DateTime: Scalars['DateTime']['output'];
  Exhibitor: Exhibitor;
  ExhibitorBriefSet: ExhibitorBriefSet;
  ExhibitorConnection: ExhibitorConnection;
  ExhibitorEdge: ExhibitorEdge;
  ExhibitorFilterOptions: ExhibitorFilterOptions;
  ExhibitorFinancialProfile: ExhibitorFinancialProfile;
  ExhibitorLineItem: ExhibitorLineItem;
  ExhibitorLineItemConnection: ExhibitorLineItemConnection;
  ExhibitorLineItemEdge: ExhibitorLineItemEdge;
  ExhibitorNonVasEditionBlock: ExhibitorNonVasEditionBlock;
  ExhibitorPrioritizedFilter: ExhibitorPrioritizedFilter;
  ExhibitorPrioritizedSortInput: ExhibitorPrioritizedSortInput;
  ExhibitorRecommendedGroupItem: ExhibitorRecommendedGroupItem;
  ExhibitorRecommendedItem: ResolversUnionTypes<ResolversParentTypes>['ExhibitorRecommendedItem'];
  ExhibitorRecommendedItemsResult: Omit<ExhibitorRecommendedItemsResult, 'items'> & { items: Array<ResolversParentTypes['ExhibitorRecommendedItem']> };
  ExhibitorRecommendedProductItem: ExhibitorRecommendedProductItem;
  ExhibitorScoredProductConnection: ExhibitorScoredProductConnection;
  ExhibitorScoredProductEdge: ExhibitorScoredProductEdge;
  ExhibitorSessionRollup: ExhibitorSessionRollup;
  ExhibitorSessionRollupConnection: ExhibitorSessionRollupConnection;
  ExhibitorSessionRollupEdge: ExhibitorSessionRollupEdge;
  ExpoSession: ExpoSession;
  ExpoSessionSetupState: ExpoSessionSetupState;
  Float: Scalars['Float']['output'];
  ID: Scalars['ID']['output'];
  Image: Image;
  Int: Scalars['Int']['output'];
  JSON: Scalars['JSON']['output'];
  KlipsoBasketExport: KlipsoBasketExport;
  KlipsoBasketExportBriefLink: KlipsoBasketExportBriefLink;
  KlipsoBasketExportLine: KlipsoBasketExportLine;
  KlipsoBasketExportResult: KlipsoBasketExportResult;
  LlmAttachment: LlmAttachment;
  Me: Me;
  Mutation: Record<PropertyKey, never>;
  PageInfo: PageInfo;
  Product: Product;
  ProductAudienceSegment: ProductAudienceSegment;
  ProductCatalogAdmin: ProductCatalogAdmin;
  ProductCatalogAdminConnection: ProductCatalogAdminConnection;
  ProductCatalogAdminEdge: ProductCatalogAdminEdge;
  ProductConnection: ProductConnection;
  ProductEdge: ProductEdge;
  ProductGroup: ProductGroup;
  ProductScoreGeneration: ProductScoreGeneration;
  ProductScoreGenerationConnection: ProductScoreGenerationConnection;
  ProductScoreGenerationEdge: ProductScoreGenerationEdge;
  PromptCatalog: PromptCatalog;
  PromptPlaceholder: PromptPlaceholder;
  PromptPreviewVariable: PromptPreviewVariable;
  PromptTemplate: PromptTemplate;
  Query: Record<PropertyKey, never>;
  RecoJob: RecoJob;
  RecoJobConnection: RecoJobConnection;
  RecoJobEdge: RecoJobEdge;
  RecommendationCart: RecommendationCart;
  RecommendationCartItem: RecommendationCartItem;
  RecommendationCartWithdrawnProduct: RecommendationCartWithdrawnProduct;
  RelanceEmailDraft: RelanceEmailDraft;
  Salesperson: Salesperson;
  SalespersonCommercialObjective: SalespersonCommercialObjective;
  SalespersonConnection: SalespersonConnection;
  SalespersonEdge: SalespersonEdge;
  SalespersonExhibitorScoreConnection: SalespersonExhibitorScoreConnection;
  SalespersonExhibitorScoreEdge: SalespersonExhibitorScoreEdge;
  SessionCommercialObjective: SessionCommercialObjective;
  SessionRevenue: SessionRevenue;
  SessionSetupStatus: SessionSetupStatus;
  SessionSetupStepResult: SessionSetupStepResult;
  SessionSfTaskSummary: SessionSfTaskSummary;
  SessionVasAverageBasket: SessionVasAverageBasket;
  SessionVasPenetration: SessionVasPenetration;
  SfTask: SfTask;
  SfTaskConnection: SfTaskConnection;
  SfTaskDeletionJob: SfTaskDeletionJob;
  SfTaskDeletionPreview: SfTaskDeletionPreview;
  SfTaskEdge: SfTaskEdge;
  SfTaskStatusCount: SfTaskStatusCount;
  SfTaskSyncPreview: SfTaskSyncPreview;
  String: Scalars['String']['output'];
  TaxonomyTerm: TaxonomyTerm;
  UpdateExpoSessionInput: UpdateExpoSessionInput;
  VasCatalogTreeCategory: Omit<VasCatalogTreeCategory, 'subFamilies'> & { subFamilies: Array<ResolversParentTypes['VasCatalogTreeSubFamily']> };
  VasCatalogTreeItem: ResolversUnionTypes<ResolversParentTypes>['VasCatalogTreeItem'];
  VasCatalogTreeSubFamily: Omit<VasCatalogTreeSubFamily, 'subSubFamilies'> & { subSubFamilies: Array<ResolversParentTypes['VasCatalogTreeSubSubFamily']> };
  VasCatalogTreeSubSubFamily: Omit<VasCatalogTreeSubSubFamily, 'items'> & { items: Array<ResolversParentTypes['VasCatalogTreeItem']> };
}>;

export type AppPromptResolvers<ContextType = any, ParentType extends ResolversParentTypes['AppPrompt'] = ResolversParentTypes['AppPrompt']> = ResolversObject<{
  content?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isDefault?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['PromptType'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
}>;

export type AppSettingsResolvers<ContextType = any, ParentType extends ResolversParentTypes['AppSettings'] = ResolversParentTypes['AppSettings']> = ResolversObject<{
  activeSystemPromptId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  activeUserBrief1PromptId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  activeUserBrief2PromptId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  activeUserMailPromptId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  activeUserPitchPromptId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  llmMode?: Resolver<ResolversTypes['LlmMode'], ParentType, ContextType>;
  modelTemperature?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  modelTier?: Resolver<ResolversTypes['LlmModelTier'], ParentType, ContextType>;
  searchTemperature?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
}>;

export type CommercialActionPlanResolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlan'] = ResolversParentTypes['CommercialActionPlan']> = ResolversObject<{
  content?: Resolver<ResolversTypes['CommercialActionPlanContent'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  exhibitorId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  klipsoExport?: Resolver<Maybe<ResolversTypes['KlipsoBasketExport']>, ParentType, ContextType>;
  name?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  products?: Resolver<Array<ResolversTypes['CommercialActionPlanProduct']>, ParentType, ContextType>;
  salespersonId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type CommercialActionPlanBrief3Resolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlanBrief3'] = ResolversParentTypes['CommercialActionPlanBrief3']> = ResolversObject<{
  callAngle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  contact?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productPitches?: Resolver<Array<ResolversTypes['CommercialActionPlanProductPitch']>, ParentType, ContextType>;
}>;

export type CommercialActionPlanContentResolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlanContent'] = ResolversParentTypes['CommercialActionPlanContent']> = ResolversObject<{
  brief1?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  brief2?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  brief3?: Resolver<ResolversTypes['CommercialActionPlanBrief3'], ParentType, ContextType>;
  exhibitor?: Resolver<ResolversTypes['CommercialActionPlanParty'], ParentType, ContextType>;
  generatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  salesperson?: Resolver<ResolversTypes['CommercialActionPlanParty'], ParentType, ContextType>;
  schemaVersion?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type CommercialActionPlanPartyResolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlanParty'] = ResolversParentTypes['CommercialActionPlanParty']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type CommercialActionPlanProductResolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlanProduct'] = ResolversParentTypes['CommercialActionPlanProduct']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type CommercialActionPlanProductPitchResolvers<ContextType = any, ParentType extends ResolversParentTypes['CommercialActionPlanProductPitch'] = ResolversParentTypes['CommercialActionPlanProductPitch']> = ResolversObject<{
  argument?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type DatalakeSessionOptionResolvers<ContextType = any, ParentType extends ResolversParentTypes['DatalakeSessionOption'] = ResolversParentTypes['DatalakeSessionOption']> = ResolversObject<{
  dataLakeSessionLabel?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  displayName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  isManaged?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  managedSessionId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  salonName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  suggestedCodeAnalytique?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  year?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export interface DateTimeScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export type ExhibitorResolvers<ContextType = any, ParentType extends ResolversParentTypes['Exhibitor'] = ResolversParentTypes['Exhibitor']> = ResolversObject<{
  activityCategory?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  activityDomain?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  affiliatedCountry?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  anneeParticipationPrec?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  caHorsVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  caHorsVasPrec?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  caVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  caVasPrec?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  calypsoDossierId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  companyName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  contactEmail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  contactFirstName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  contactJobTitle?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  contactLastName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  country?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  fidelity?: Resolver<ResolversTypes['ExhibitorFidelity'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  implantationSectors?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  incrementVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  managedByAgency?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  nbEditions?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  opportunityOwnerEmail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  opportunityOwnerName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  potentielVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  prioRank?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  prospectionState?: Resolver<Maybe<ResolversTypes['ProspectionState']>, ParentType, ContextType>;
  registrationDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  requestedSurfaceSqm?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  salesRepEmail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  salesRepName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  salespersonId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  sfStatus?: Resolver<Maybe<ResolversTypes['ExhibitorSfStatus']>, ParentType, ContextType>;
  surfaceDelta?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  surfaceStandNu?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  surfaceStandNuPrec?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ExhibitorBriefSetResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorBriefSet'] = ResolversParentTypes['ExhibitorBriefSet']> = ResolversObject<{
  brief1?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  brief2?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  exhibitorId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  generatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ExhibitorConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorConnection'] = ResolversParentTypes['ExhibitorConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ExhibitorEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ExhibitorEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorEdge'] = ResolversParentTypes['ExhibitorEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Exhibitor'], ParentType, ContextType>;
  rank?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ExhibitorFilterOptionsResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorFilterOptions'] = ResolversParentTypes['ExhibitorFilterOptions']> = ResolversObject<{
  countries?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ExhibitorFinancialProfileResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorFinancialProfile'] = ResolversParentTypes['ExhibitorFinancialProfile']> = ResolversObject<{
  budgetTierCurrentEdition?: Resolver<ResolversTypes['BudgetTier'], ParentType, ContextType>;
  distinctSessionCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  exhibitorId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  fidelity?: Resolver<ResolversTypes['ExhibitorFidelity'], ParentType, ContextType>;
  hasHistoricalVasPurchase?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  participationObjective?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  totalRevenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ExhibitorLineItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorLineItem'] = ResolversParentTypes['ExhibitorLineItem']> = ResolversObject<{
  isVas?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  marketingCode?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  orderDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  orderedQuantity?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  productName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unitPrice?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ExhibitorLineItemConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorLineItemConnection'] = ResolversParentTypes['ExhibitorLineItemConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ExhibitorLineItemEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ExhibitorLineItemEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorLineItemEdge'] = ResolversParentTypes['ExhibitorLineItemEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['ExhibitorLineItem'], ParentType, ContextType>;
}>;

export type ExhibitorNonVasEditionBlockResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorNonVasEditionBlock'] = ResolversParentTypes['ExhibitorNonVasEditionBlock']> = ResolversObject<{
  nonVasLineCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  nonVasRevenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nonVasRevenueHtPrevious?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  previousSession?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  revenueYoYRatio?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  sessionCurrent?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ExhibitorRecommendedGroupItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorRecommendedGroupItem'] = ResolversParentTypes['ExhibitorRecommendedGroupItem']> = ResolversObject<{
  familyShort?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  group?: Resolver<ResolversTypes['ProductGroup'], ParentType, ContextType>;
  logic?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rank?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  score?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  scoredProductIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  sousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sousSousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ExhibitorRecommendedItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorRecommendedItem'] = ResolversParentTypes['ExhibitorRecommendedItem']> = ResolversObject<{
  __resolveType: TypeResolveFn<'ExhibitorRecommendedGroupItem' | 'ExhibitorRecommendedProductItem', ParentType, ContextType>;
}>;

export type ExhibitorRecommendedItemsResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorRecommendedItemsResult'] = ResolversParentTypes['ExhibitorRecommendedItemsResult']> = ResolversObject<{
  items?: Resolver<Array<ResolversTypes['ExhibitorRecommendedItem']>, ParentType, ContextType>;
  maxScore?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
}>;

export type ExhibitorRecommendedProductItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorRecommendedProductItem'] = ResolversParentTypes['ExhibitorRecommendedProductItem']> = ResolversObject<{
  familyShort?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  logic?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  product?: Resolver<ResolversTypes['Product'], ParentType, ContextType>;
  rank?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  score?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  sousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sousSousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ExhibitorScoredProductConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorScoredProductConnection'] = ResolversParentTypes['ExhibitorScoredProductConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ExhibitorScoredProductEdge']>, ParentType, ContextType>;
  maxScore?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ExhibitorScoredProductEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorScoredProductEdge'] = ResolversParentTypes['ExhibitorScoredProductEdge']> = ResolversObject<{
  codeMarketingEnriched?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  frequency?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  logic?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  product?: Resolver<ResolversTypes['Product'], ParentType, ContextType>;
  recency?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  score?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  sousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sousSousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type ExhibitorSessionRollupResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorSessionRollup'] = ResolversParentTypes['ExhibitorSessionRollup']> = ResolversObject<{
  lineCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  nonVasLineCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  nonVasRevenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  standSurfaceSqm?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  vasLineCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  vasRevenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ExhibitorSessionRollupConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorSessionRollupConnection'] = ResolversParentTypes['ExhibitorSessionRollupConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ExhibitorSessionRollupEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ExhibitorSessionRollupEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExhibitorSessionRollupEdge'] = ResolversParentTypes['ExhibitorSessionRollupEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['ExhibitorSessionRollup'], ParentType, ContextType>;
}>;

export type ExpoSessionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExpoSession'] = ResolversParentTypes['ExpoSession']> = ResolversObject<{
  calypsoDossierBaseUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  codeAnalytique?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  dataLakeSessionLabel?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  displayName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  gaiaEventId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  klipsoBasicTokenConfigured?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  klipsoInstance?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  newsMaxAgeDays?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  newsMaxArticles?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  newsMinConfidence?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  newsModelTier?: Resolver<Maybe<ResolversTypes['LlmModelTier']>, ParentType, ContextType>;
  newsNameStopwords?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  newsSearchDomains?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  previousSessionId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  salonName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  salonWebsiteUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sector?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sectorSourcesDiscoveredAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  sfTaskSyncEnabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sfTaskSyncEnabledAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  sfTaskSyncEnabledBy?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  year?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type ExpoSessionSetupStateResolvers<ContextType = any, ParentType extends ResolversParentTypes['ExpoSessionSetupState'] = ResolversParentTypes['ExpoSessionSetupState']> = ResolversObject<{
  displayName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  running?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  steps?: Resolver<Array<ResolversTypes['SessionSetupStepResult']>, ParentType, ContextType>;
}>;

export type ImageResolvers<ContextType = any, ParentType extends ResolversParentTypes['Image'] = ResolversParentTypes['Image']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  storageKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  url?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export interface JsonScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['JSON'], any> {
  name: 'JSON';
}

export type KlipsoBasketExportResolvers<ContextType = any, ParentType extends ResolversParentTypes['KlipsoBasketExport'] = ResolversParentTypes['KlipsoBasketExport']> = ResolversObject<{
  currency?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  etat?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  exportedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  gaiaPanierId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  klipsoUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  lines?: Resolver<Array<ResolversTypes['KlipsoBasketExportLine']>, ParentType, ContextType>;
  linkedBrief?: Resolver<Maybe<ResolversTypes['KlipsoBasketExportBriefLink']>, ParentType, ContextType>;
  noPanier?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  salespersonName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  simulated?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  totalAmount?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type KlipsoBasketExportBriefLinkResolvers<ContextType = any, ParentType extends ResolversParentTypes['KlipsoBasketExportBriefLink'] = ResolversParentTypes['KlipsoBasketExportBriefLink']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type KlipsoBasketExportLineResolvers<ContextType = any, ParentType extends ResolversParentTypes['KlipsoBasketExportLine'] = ResolversParentTypes['KlipsoBasketExportLine']> = ResolversObject<{
  basePrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  gaiaLigneId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type KlipsoBasketExportResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['KlipsoBasketExportResult'] = ResolversParentTypes['KlipsoBasketExportResult']> = ResolversObject<{
  export?: Resolver<ResolversTypes['KlipsoBasketExport'], ParentType, ContextType>;
  message?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  skipped?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type LlmAttachmentResolvers<ContextType = any, ParentType extends ResolversParentTypes['LlmAttachment'] = ResolversParentTypes['LlmAttachment']> = ResolversObject<{
  bytes?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  enabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  filename?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  hasOcrCache?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  language?: Resolver<ResolversTypes['LlmAttachmentLanguage'], ParentType, ContextType>;
  mimetype?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
}>;

export type MeResolvers<ContextType = any, ParentType extends ResolversParentTypes['Me'] = ResolversParentTypes['Me']> = ResolversObject<{
  email?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  role?: Resolver<Maybe<ResolversTypes['AppRole']>, ParentType, ContextType>;
  salesperson?: Resolver<Maybe<ResolversTypes['Salesperson']>, ParentType, ContextType>;
}>;

export type MutationResolvers<ContextType = any, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = ResolversObject<{
  createAppPrompt?: Resolver<ResolversTypes['AppPrompt'], ParentType, ContextType, RequireFields<MutationCreateAppPromptArgs, 'content' | 'name' | 'sessionId' | 'type'>>;
  createSession?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<MutationCreateSessionArgs, 'input'>>;
  deleteAppPrompt?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteAppPromptArgs, 'id' | 'sessionId'>>;
  deleteCommercialActionPlan?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteCommercialActionPlanArgs, 'id' | 'sessionId'>>;
  deleteLlmAttachment?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteLlmAttachmentArgs, 'id' | 'sessionId'>>;
  deleteSession?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteSessionArgs, 'id'>>;
  deleteSessionSfTasks?: Resolver<ResolversTypes['SfTaskDeletionJob'], ParentType, ContextType, RequireFields<MutationDeleteSessionSfTasksArgs, 'sessionId'>>;
  dismissRecommendationCartWithdrawnProducts?: Resolver<ResolversTypes['RecommendationCart'], ParentType, ContextType, RequireFields<MutationDismissRecommendationCartWithdrawnProductsArgs, 'exhibitorId' | 'sessionId'>>;
  ensureExhibitorBrief1?: Resolver<ResolversTypes['ExhibitorBriefSet'], ParentType, ContextType, RequireFields<MutationEnsureExhibitorBrief1Args, 'exhibitorId' | 'sessionId'>>;
  ensureExhibitorBrief2?: Resolver<ResolversTypes['ExhibitorBriefSet'], ParentType, ContextType, RequireFields<MutationEnsureExhibitorBrief2Args, 'exhibitorId' | 'sessionId'>>;
  ensureExhibitorBriefSet?: Resolver<ResolversTypes['ExhibitorBriefSet'], ParentType, ContextType, RequireFields<MutationEnsureExhibitorBriefSetArgs, 'exhibitorId' | 'sessionId'>>;
  ensureExpoSessionSetupStep?: Resolver<ResolversTypes['SessionSetupStepResult'], ParentType, ContextType, RequireFields<MutationEnsureExpoSessionSetupStepArgs, 'sessionId' | 'step'>>;
  exportCommercialActionPlanToKlipso?: Resolver<ResolversTypes['KlipsoBasketExportResult'], ParentType, ContextType, RequireFields<MutationExportCommercialActionPlanToKlipsoArgs, 'planId' | 'sessionId'>>;
  exportRecommendationCartToKlipso?: Resolver<ResolversTypes['KlipsoBasketExportResult'], ParentType, ContextType, RequireFields<MutationExportRecommendationCartToKlipsoArgs, 'exhibitorId' | 'sessionId'>>;
  generateCommercialActionPlan?: Resolver<ResolversTypes['CommercialActionPlan'], ParentType, ContextType, RequireFields<MutationGenerateCommercialActionPlanArgs, 'cartId' | 'sessionId'>>;
  generateRelanceEmail?: Resolver<ResolversTypes['RelanceEmailDraft'], ParentType, ContextType, RequireFields<MutationGenerateRelanceEmailArgs, 'planId'>>;
  rediscoverSectorSources?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<MutationRediscoverSectorSourcesArgs, 'sessionId'>>;
  renameCommercialActionPlan?: Resolver<ResolversTypes['CommercialActionPlan'], ParentType, ContextType, RequireFields<MutationRenameCommercialActionPlanArgs, 'id' | 'sessionId'>>;
  setActiveAppPrompt?: Resolver<ResolversTypes['AppSettings'], ParentType, ContextType, RequireFields<MutationSetActiveAppPromptArgs, 'id' | 'sessionId' | 'type'>>;
  setLlmAttachmentEnabled?: Resolver<ResolversTypes['LlmAttachment'], ParentType, ContextType, RequireFields<MutationSetLlmAttachmentEnabledArgs, 'enabled' | 'id' | 'sessionId'>>;
  setLlmAttachmentLanguage?: Resolver<ResolversTypes['LlmAttachment'], ParentType, ContextType, RequireFields<MutationSetLlmAttachmentLanguageArgs, 'id' | 'language' | 'sessionId'>>;
  setLlmMode?: Resolver<ResolversTypes['AppSettings'], ParentType, ContextType, RequireFields<MutationSetLlmModeArgs, 'mode' | 'sessionId'>>;
  setLlmModelSettings?: Resolver<ResolversTypes['AppSettings'], ParentType, ContextType, RequireFields<MutationSetLlmModelSettingsArgs, 'modelTier' | 'searchTemperature' | 'sessionId'>>;
  setRecommendationCart?: Resolver<ResolversTypes['RecommendationCart'], ParentType, ContextType, RequireFields<MutationSetRecommendationCartArgs, 'exhibitorId' | 'items' | 'sessionId'>>;
  setSessionActive?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<MutationSetSessionActiveArgs, 'id' | 'isActive'>>;
  setSessionSfTaskSyncEnabled?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<MutationSetSessionSfTaskSyncEnabledArgs, 'enabled' | 'sessionId'>>;
  triggerRecoComputation?: Resolver<ResolversTypes['RecoJob'], ParentType, ContextType, RequireFields<MutationTriggerRecoComputationArgs, 'sessionId'>>;
  updateAppPrompt?: Resolver<ResolversTypes['AppPrompt'], ParentType, ContextType, RequireFields<MutationUpdateAppPromptArgs, 'id' | 'sessionId'>>;
  updateProductCatalogSetting?: Resolver<ResolversTypes['ProductCatalogAdmin'], ParentType, ContextType, RequireFields<MutationUpdateProductCatalogSettingArgs, 'productId' | 'sessionId'>>;
  updateSession?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<MutationUpdateSessionArgs, 'id' | 'input'>>;
  upsertSalespersonCommercialObjective?: Resolver<ResolversTypes['SalespersonCommercialObjective'], ParentType, ContextType, RequireFields<MutationUpsertSalespersonCommercialObjectiveArgs, 'revenueTargetHt' | 'salespersonId' | 'sessionId'>>;
  upsertSessionCommercialObjective?: Resolver<ResolversTypes['SessionCommercialObjective'], ParentType, ContextType, RequireFields<MutationUpsertSessionCommercialObjectiveArgs, 'revenueTargetHt' | 'sessionId'>>;
}>;

export type PageInfoResolvers<ContextType = any, ParentType extends ResolversParentTypes['PageInfo'] = ResolversParentTypes['PageInfo']> = ResolversObject<{
  endCursor?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hasNextPage?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type ProductResolvers<ContextType = any, ParentType extends ResolversParentTypes['Product'] = ResolversParentTypes['Product']> = ResolversObject<{
  basePrice?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dateLimiteCommandeVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  descriptionEn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  descriptionFr?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  familyShort?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  image?: Resolver<Maybe<ResolversTypes['Image']>, ParentType, ContextType>;
  kpiDigitaux?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  margeInterneVas?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  primaryImageUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  productGroup?: Resolver<Maybe<ResolversTypes['ProductGroup']>, ParentType, ContextType>;
  qteMaxi?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  stock?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  stockDisponible?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  type?: Resolver<ResolversTypes['ProductType'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ProductAudienceSegmentResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductAudienceSegment'] = ResolversParentTypes['ProductAudienceSegment']> = ResolversObject<{
  budgetTier?: Resolver<ResolversTypes['BudgetTier'], ParentType, ContextType>;
  fidelity?: Resolver<ResolversTypes['ExhibitorFidelity'], ParentType, ContextType>;
  rankInSegment?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  segmentRevenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type ProductCatalogAdminResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductCatalogAdmin'] = ResolversParentTypes['ProductCatalogAdmin']> = ResolversObject<{
  availableForAnalysis?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  availableForSalonPriorities?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sousSousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  stockDisponible?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
}>;

export type ProductCatalogAdminConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductCatalogAdminConnection'] = ResolversParentTypes['ProductCatalogAdminConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ProductCatalogAdminEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ProductCatalogAdminEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductCatalogAdminEdge'] = ResolversParentTypes['ProductCatalogAdminEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['ProductCatalogAdmin'], ParentType, ContextType>;
}>;

export type ProductConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductConnection'] = ResolversParentTypes['ProductConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ProductEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ProductEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductEdge'] = ResolversParentTypes['ProductEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Product'], ParentType, ContextType>;
}>;

export type ProductGroupResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductGroup'] = ResolversParentTypes['ProductGroup']> = ResolversObject<{
  descriptionEn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  descriptionFr?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  familyShort?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  image?: Resolver<Maybe<ResolversTypes['Image']>, ParentType, ContextType>;
  key?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameEn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  nameFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  products?: Resolver<Array<ResolversTypes['Product']>, ParentType, ContextType>;
  sousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sousSousFamille?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
}>;

export type ProductScoreGenerationResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductScoreGeneration'] = ResolversParentTypes['ProductScoreGeneration']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  dataLakeSession?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  exhibitorCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  recommendationCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
}>;

export type ProductScoreGenerationConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductScoreGenerationConnection'] = ResolversParentTypes['ProductScoreGenerationConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['ProductScoreGenerationEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type ProductScoreGenerationEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProductScoreGenerationEdge'] = ResolversParentTypes['ProductScoreGenerationEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['ProductScoreGeneration'], ParentType, ContextType>;
}>;

export type PromptCatalogResolvers<ContextType = any, ParentType extends ResolversParentTypes['PromptCatalog'] = ResolversParentTypes['PromptCatalog']> = ResolversObject<{
  placeholders?: Resolver<Array<ResolversTypes['PromptPlaceholder']>, ParentType, ContextType>;
  prompts?: Resolver<Array<ResolversTypes['PromptTemplate']>, ParentType, ContextType>;
}>;

export type PromptPlaceholderResolvers<ContextType = any, ParentType extends ResolversParentTypes['PromptPlaceholder'] = ResolversParentTypes['PromptPlaceholder']> = ResolversObject<{
  category?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  key?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type PromptPreviewVariableResolvers<ContextType = any, ParentType extends ResolversParentTypes['PromptPreviewVariable'] = ResolversParentTypes['PromptPreviewVariable']> = ResolversObject<{
  key?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  resolved?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type PromptTemplateResolvers<ContextType = any, ParentType extends ResolversParentTypes['PromptTemplate'] = ResolversParentTypes['PromptTemplate']> = ResolversObject<{
  content?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  filename?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type QueryResolvers<ContextType = any, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = ResolversObject<{
  activeExpoSessionSetups?: Resolver<Array<ResolversTypes['ExpoSessionSetupState']>, ParentType, ContextType>;
  appPrompts?: Resolver<Array<ResolversTypes['AppPrompt']>, ParentType, ContextType, RequireFields<QueryAppPromptsArgs, 'sessionId'>>;
  appSettings?: Resolver<ResolversTypes['AppSettings'], ParentType, ContextType, RequireFields<QueryAppSettingsArgs, 'sessionId'>>;
  availableDatalakeSessions?: Resolver<Array<ResolversTypes['DatalakeSessionOption']>, ParentType, ContextType>;
  commercialActionPlans?: Resolver<Array<ResolversTypes['CommercialActionPlan']>, ParentType, ContextType, RequireFields<QueryCommercialActionPlansArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitor?: Resolver<Maybe<ResolversTypes['Exhibitor']>, ParentType, ContextType, RequireFields<QueryExhibitorArgs, 'id' | 'sessionId'>>;
  exhibitorBriefSet?: Resolver<Maybe<ResolversTypes['ExhibitorBriefSet']>, ParentType, ContextType, RequireFields<QueryExhibitorBriefSetArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorCurrentEditionNonVas?: Resolver<ResolversTypes['ExhibitorNonVasEditionBlock'], ParentType, ContextType, RequireFields<QueryExhibitorCurrentEditionNonVasArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorFilterOptions?: Resolver<ResolversTypes['ExhibitorFilterOptions'], ParentType, ContextType, RequireFields<QueryExhibitorFilterOptionsArgs, 'sessionId'>>;
  exhibitorFinancialProfile?: Resolver<ResolversTypes['ExhibitorFinancialProfile'], ParentType, ContextType, RequireFields<QueryExhibitorFinancialProfileArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorRecommendedItems?: Resolver<ResolversTypes['ExhibitorRecommendedItemsResult'], ParentType, ContextType, RequireFields<QueryExhibitorRecommendedItemsArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorScoredProducts?: Resolver<ResolversTypes['ExhibitorScoredProductConnection'], ParentType, ContextType, RequireFields<QueryExhibitorScoredProductsArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorScoredProductsAll?: Resolver<ResolversTypes['ExhibitorScoredProductConnection'], ParentType, ContextType, RequireFields<QueryExhibitorScoredProductsAllArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitorSessionLineItems?: Resolver<ResolversTypes['ExhibitorLineItemConnection'], ParentType, ContextType, RequireFields<QueryExhibitorSessionLineItemsArgs, 'exhibitorId' | 'sessionId' | 'vasFilter'>>;
  exhibitorSessionPurchaseRollups?: Resolver<ResolversTypes['ExhibitorSessionRollupConnection'], ParentType, ContextType, RequireFields<QueryExhibitorSessionPurchaseRollupsArgs, 'exhibitorId' | 'sessionId'>>;
  exhibitors?: Resolver<ResolversTypes['ExhibitorConnection'], ParentType, ContextType, RequireFields<QueryExhibitorsArgs, 'sessionId'>>;
  health?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  klipsoBasketExports?: Resolver<Array<ResolversTypes['KlipsoBasketExport']>, ParentType, ContextType, RequireFields<QueryKlipsoBasketExportsArgs, 'exhibitorId' | 'sessionId'>>;
  llmAttachments?: Resolver<Array<ResolversTypes['LlmAttachment']>, ParentType, ContextType, RequireFields<QueryLlmAttachmentsArgs, 'sessionId'>>;
  me?: Resolver<Maybe<ResolversTypes['Me']>, ParentType, ContextType>;
  product?: Resolver<Maybe<ResolversTypes['Product']>, ParentType, ContextType, RequireFields<QueryProductArgs, 'id' | 'sessionId'>>;
  productAudienceSegments?: Resolver<Array<ResolversTypes['ProductAudienceSegment']>, ParentType, ContextType, RequireFields<QueryProductAudienceSegmentsArgs, 'productId' | 'sessionId'>>;
  productCatalogAdmin?: Resolver<ResolversTypes['ProductCatalogAdminConnection'], ParentType, ContextType, RequireFields<QueryProductCatalogAdminArgs, 'sessionId'>>;
  products?: Resolver<ResolversTypes['ProductConnection'], ParentType, ContextType, RequireFields<QueryProductsArgs, 'sessionId'>>;
  promptPlaceholders?: Resolver<Array<ResolversTypes['PromptPlaceholder']>, ParentType, ContextType>;
  promptPreviewVariables?: Resolver<Array<ResolversTypes['PromptPreviewVariable']>, ParentType, ContextType, RequireFields<QueryPromptPreviewVariablesArgs, 'exhibitorId'>>;
  prompts?: Resolver<ResolversTypes['PromptCatalog'], ParentType, ContextType, RequireFields<QueryPromptsArgs, 'sessionId'>>;
  recoJobs?: Resolver<ResolversTypes['RecoJobConnection'], ParentType, ContextType, RequireFields<QueryRecoJobsArgs, 'sessionId'>>;
  recommendationCart?: Resolver<ResolversTypes['RecommendationCart'], ParentType, ContextType, RequireFields<QueryRecommendationCartArgs, 'exhibitorId' | 'sessionId'>>;
  salespeople?: Resolver<ResolversTypes['SalespersonConnection'], ParentType, ContextType, Partial<QuerySalespeopleArgs>>;
  salesperson?: Resolver<Maybe<ResolversTypes['Salesperson']>, ParentType, ContextType, RequireFields<QuerySalespersonArgs, 'id'>>;
  salespersonCommercialObjectives?: Resolver<Array<ResolversTypes['SalespersonCommercialObjective']>, ParentType, ContextType, RequireFields<QuerySalespersonCommercialObjectivesArgs, 'sessionId'>>;
  salespersonExhibitors?: Resolver<ResolversTypes['SalespersonExhibitorScoreConnection'], ParentType, ContextType, RequireFields<QuerySalespersonExhibitorsArgs, 'salespersonId' | 'sessionId'>>;
  session?: Resolver<ResolversTypes['ExpoSession'], ParentType, ContextType, RequireFields<QuerySessionArgs, 'id'>>;
  sessionCommercialObjective?: Resolver<ResolversTypes['SessionCommercialObjective'], ParentType, ContextType, RequireFields<QuerySessionCommercialObjectiveArgs, 'sessionId'>>;
  sessionRevenue?: Resolver<ResolversTypes['SessionRevenue'], ParentType, ContextType, RequireFields<QuerySessionRevenueArgs, 'sessionId' | 'vasOnly'>>;
  sessionSecondarySalespeople?: Resolver<Array<ResolversTypes['Salesperson']>, ParentType, ContextType, RequireFields<QuerySessionSecondarySalespeopleArgs, 'sessionId'>>;
  sessionSetupStatus?: Resolver<ResolversTypes['SessionSetupStatus'], ParentType, ContextType, RequireFields<QuerySessionSetupStatusArgs, 'sessionId'>>;
  sessionVasAverageBasket?: Resolver<ResolversTypes['SessionVasAverageBasket'], ParentType, ContextType, RequireFields<QuerySessionVasAverageBasketArgs, 'sessionId'>>;
  sessionVasPenetration?: Resolver<ResolversTypes['SessionVasPenetration'], ParentType, ContextType, RequireFields<QuerySessionVasPenetrationArgs, 'sessionId'>>;
  sessions?: Resolver<Array<ResolversTypes['ExpoSession']>, ParentType, ContextType, Partial<QuerySessionsArgs>>;
  sessionsWithOrphanSfTasks?: Resolver<Array<ResolversTypes['SessionSfTaskSummary']>, ParentType, ContextType>;
  sfTaskDeletionJobs?: Resolver<Array<ResolversTypes['SfTaskDeletionJob']>, ParentType, ContextType>;
  sfTaskDeletionPreview?: Resolver<ResolversTypes['SfTaskDeletionPreview'], ParentType, ContextType, RequireFields<QuerySfTaskDeletionPreviewArgs, 'sessionId'>>;
  sfTaskSyncPreview?: Resolver<ResolversTypes['SfTaskSyncPreview'], ParentType, ContextType, RequireFields<QuerySfTaskSyncPreviewArgs, 'sessionId'>>;
  sfTasks?: Resolver<ResolversTypes['SfTaskConnection'], ParentType, ContextType, RequireFields<QuerySfTasksArgs, 'sessionId'>>;
  vasCatalogTree?: Resolver<Array<ResolversTypes['VasCatalogTreeCategory']>, ParentType, ContextType, RequireFields<QueryVasCatalogTreeArgs, 'sessionId'>>;
}>;

export type RecoJobResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecoJob'] = ResolversParentTypes['RecoJob']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  error?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  exhibitorCount?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  finishedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  importedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  message?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  percent?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  phase?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  priorisationDownloadUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  productScoreGenerationId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  recommendationCount?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  recommendationsDownloadUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sfSyncFinishedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  sfSyncMessage?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sfSyncStartedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  sfSyncStatus?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sfTasksCreated?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  sfTasksSkipped?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  sfTasksUpdated?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  startedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  triggeredBy?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type RecoJobConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecoJobConnection'] = ResolversParentTypes['RecoJobConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['RecoJobEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type RecoJobEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecoJobEdge'] = ResolversParentTypes['RecoJobEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['RecoJob'], ParentType, ContextType>;
}>;

export type RecommendationCartResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecommendationCart'] = ResolversParentTypes['RecommendationCart']> = ResolversObject<{
  exhibitorId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  items?: Resolver<Array<ResolversTypes['RecommendationCartItem']>, ParentType, ContextType>;
  klipsoExportState?: Resolver<ResolversTypes['KlipsoExportState'], ParentType, ContextType>;
  lastKlipsoExport?: Resolver<Maybe<ResolversTypes['KlipsoBasketExport']>, ParentType, ContextType>;
  salespersonId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  withdrawnProducts?: Resolver<Array<ResolversTypes['RecommendationCartWithdrawnProduct']>, ParentType, ContextType>;
}>;

export type RecommendationCartItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecommendationCartItem'] = ResolversParentTypes['RecommendationCartItem']> = ResolversObject<{
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  product?: Resolver<ResolversTypes['Product'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type RecommendationCartWithdrawnProductResolvers<ContextType = any, ParentType extends ResolversParentTypes['RecommendationCartWithdrawnProduct'] = ResolversParentTypes['RecommendationCartWithdrawnProduct']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  quantity?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  removedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  removedFromBriefCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  removedFromCart?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type RelanceEmailDraftResolvers<ContextType = any, ParentType extends ResolversParentTypes['RelanceEmailDraft'] = ResolversParentTypes['RelanceEmailDraft']> = ResolversObject<{
  body?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  recipientEmail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  recipientName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  subject?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SalespersonResolvers<ContextType = any, ParentType extends ResolversParentTypes['Salesperson'] = ResolversParentTypes['Salesperson']> = ResolversObject<{
  assignedExhibitorCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  email?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isComexposium?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SalespersonCommercialObjectiveResolvers<ContextType = any, ParentType extends ResolversParentTypes['SalespersonCommercialObjective'] = ResolversParentTypes['SalespersonCommercialObjective']> = ResolversObject<{
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueAchievedHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueTargetHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  salesperson?: Resolver<ResolversTypes['Salesperson'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
}>;

export type SalespersonConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SalespersonConnection'] = ResolversParentTypes['SalespersonConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['SalespersonEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type SalespersonEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['SalespersonEdge'] = ResolversParentTypes['SalespersonEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Salesperson'], ParentType, ContextType>;
}>;

export type SalespersonExhibitorScoreConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SalespersonExhibitorScoreConnection'] = ResolversParentTypes['SalespersonExhibitorScoreConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['SalespersonExhibitorScoreEdge']>, ParentType, ContextType>;
  maxScore?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type SalespersonExhibitorScoreEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['SalespersonExhibitorScoreEdge'] = ResolversParentTypes['SalespersonExhibitorScoreEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  exhibitor?: Resolver<ResolversTypes['Exhibitor'], ParentType, ContextType>;
  rank?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  score?: Resolver<ResolversTypes['Float'], ParentType, ContextType>;
}>;

export type SessionCommercialObjectiveResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionCommercialObjective'] = ResolversParentTypes['SessionCommercialObjective']> = ResolversObject<{
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueTargetHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
}>;

export type SessionRevenueResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionRevenue'] = ResolversParentTypes['SessionRevenue']> = ResolversObject<{
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  revenueHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  vasOnly?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type SessionSetupStatusResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionSetupStatus'] = ResolversParentTypes['SessionSetupStatus']> = ResolversObject<{
  groups?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  recommender?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  taxonomy?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type SessionSetupStepResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionSetupStepResult'] = ResolversParentTypes['SessionSetupStepResult']> = ResolversObject<{
  message?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  percent?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['SessionSetupStepStatus'], ParentType, ContextType>;
  step?: Resolver<ResolversTypes['SessionSetupStep'], ParentType, ContextType>;
}>;

export type SessionSfTaskSummaryResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionSfTaskSummary'] = ResolversParentTypes['SessionSfTaskSummary']> = ResolversObject<{
  displayName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  taskCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type SessionVasAverageBasketResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionVasAverageBasket'] = ResolversParentTypes['SessionVasAverageBasket']> = ResolversObject<{
  averageBasketHt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  currency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SessionVasPenetrationResolvers<ContextType = any, ParentType extends ResolversParentTypes['SessionVasPenetration'] = ResolversParentTypes['SessionVasPenetration']> = ResolversObject<{
  penetrationRate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  session?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SfTaskResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTask'] = ResolversParentTypes['SfTask']> = ResolversObject<{
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  exhibitor?: Resolver<ResolversTypes['Exhibitor'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  lastProductScoreGenerationAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  lastProductScoreGenerationId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  salesperson?: Resolver<Maybe<ResolversTypes['Salesperson']>, ParentType, ContextType>;
  sfTaskId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sfTaskUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
}>;

export type SfTaskConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskConnection'] = ResolversParentTypes['SfTaskConnection']> = ResolversObject<{
  edges?: Resolver<Array<ResolversTypes['SfTaskEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
}>;

export type SfTaskDeletionJobResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskDeletionJob'] = ResolversParentTypes['SfTaskDeletionJob']> = ResolversObject<{
  deleted?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  dryRun?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  error?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  finishedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  processed?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  skipped?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  startedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type SfTaskDeletionPreviewResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskDeletionPreview'] = ResolversParentTypes['SfTaskDeletionPreview']> = ResolversObject<{
  alreadyAbsent?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  byStatus?: Resolver<Array<ResolversTypes['SfTaskStatusCount']>, ParentType, ContextType>;
  deletable?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  dryRun?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  foreign?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  handledBySalesRep?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  localTaskCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  presentInSalesforce?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  salesforceConfigured?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  syncEnabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
}>;

export type SfTaskEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskEdge'] = ResolversParentTypes['SfTaskEdge']> = ResolversObject<{
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['SfTask'], ParentType, ContextType>;
}>;

export type SfTaskStatusCountResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskStatusCount'] = ResolversParentTypes['SfTaskStatusCount']> = ResolversObject<{
  count?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type SfTaskSyncPreviewResolvers<ContextType = any, ParentType extends ResolversParentTypes['SfTaskSyncPreview'] = ResolversParentTypes['SfTaskSyncPreview']> = ResolversObject<{
  eligibleExhibitorCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  enabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  existingTaskCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  salesforceConfigured?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  tasksToCreate?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  tasksToUpdate?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type TaxonomyTermResolvers<ContextType = any, ParentType extends ResolversParentTypes['TaxonomyTerm'] = ResolversParentTypes['TaxonomyTerm']> = ResolversObject<{
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  dimension?: Resolver<ResolversTypes['TaxonomyDimension'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  labelEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  labelFr?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  needsReview?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sessionId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  sortOrder?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
}>;

export type VasCatalogTreeCategoryResolvers<ContextType = any, ParentType extends ResolversParentTypes['VasCatalogTreeCategory'] = ResolversParentTypes['VasCatalogTreeCategory']> = ResolversObject<{
  familyShort?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  groupCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  productCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  subFamilies?: Resolver<Array<ResolversTypes['VasCatalogTreeSubFamily']>, ParentType, ContextType>;
}>;

export type VasCatalogTreeItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['VasCatalogTreeItem'] = ResolversParentTypes['VasCatalogTreeItem']> = ResolversObject<{
  __resolveType: TypeResolveFn<'Product' | 'ProductGroup', ParentType, ContextType>;
}>;

export type VasCatalogTreeSubFamilyResolvers<ContextType = any, ParentType extends ResolversParentTypes['VasCatalogTreeSubFamily'] = ResolversParentTypes['VasCatalogTreeSubFamily']> = ResolversObject<{
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  subSubFamilies?: Resolver<Array<ResolversTypes['VasCatalogTreeSubSubFamily']>, ParentType, ContextType>;
}>;

export type VasCatalogTreeSubSubFamilyResolvers<ContextType = any, ParentType extends ResolversParentTypes['VasCatalogTreeSubSubFamily'] = ResolversParentTypes['VasCatalogTreeSubSubFamily']> = ResolversObject<{
  items?: Resolver<Array<ResolversTypes['VasCatalogTreeItem']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
}>;

export type Resolvers<ContextType = any> = ResolversObject<{
  AppPrompt?: AppPromptResolvers<ContextType>;
  AppSettings?: AppSettingsResolvers<ContextType>;
  CommercialActionPlan?: CommercialActionPlanResolvers<ContextType>;
  CommercialActionPlanBrief3?: CommercialActionPlanBrief3Resolvers<ContextType>;
  CommercialActionPlanContent?: CommercialActionPlanContentResolvers<ContextType>;
  CommercialActionPlanParty?: CommercialActionPlanPartyResolvers<ContextType>;
  CommercialActionPlanProduct?: CommercialActionPlanProductResolvers<ContextType>;
  CommercialActionPlanProductPitch?: CommercialActionPlanProductPitchResolvers<ContextType>;
  DatalakeSessionOption?: DatalakeSessionOptionResolvers<ContextType>;
  DateTime?: GraphQLScalarType;
  Exhibitor?: ExhibitorResolvers<ContextType>;
  ExhibitorBriefSet?: ExhibitorBriefSetResolvers<ContextType>;
  ExhibitorConnection?: ExhibitorConnectionResolvers<ContextType>;
  ExhibitorEdge?: ExhibitorEdgeResolvers<ContextType>;
  ExhibitorFilterOptions?: ExhibitorFilterOptionsResolvers<ContextType>;
  ExhibitorFinancialProfile?: ExhibitorFinancialProfileResolvers<ContextType>;
  ExhibitorLineItem?: ExhibitorLineItemResolvers<ContextType>;
  ExhibitorLineItemConnection?: ExhibitorLineItemConnectionResolvers<ContextType>;
  ExhibitorLineItemEdge?: ExhibitorLineItemEdgeResolvers<ContextType>;
  ExhibitorNonVasEditionBlock?: ExhibitorNonVasEditionBlockResolvers<ContextType>;
  ExhibitorRecommendedGroupItem?: ExhibitorRecommendedGroupItemResolvers<ContextType>;
  ExhibitorRecommendedItem?: ExhibitorRecommendedItemResolvers<ContextType>;
  ExhibitorRecommendedItemsResult?: ExhibitorRecommendedItemsResultResolvers<ContextType>;
  ExhibitorRecommendedProductItem?: ExhibitorRecommendedProductItemResolvers<ContextType>;
  ExhibitorScoredProductConnection?: ExhibitorScoredProductConnectionResolvers<ContextType>;
  ExhibitorScoredProductEdge?: ExhibitorScoredProductEdgeResolvers<ContextType>;
  ExhibitorSessionRollup?: ExhibitorSessionRollupResolvers<ContextType>;
  ExhibitorSessionRollupConnection?: ExhibitorSessionRollupConnectionResolvers<ContextType>;
  ExhibitorSessionRollupEdge?: ExhibitorSessionRollupEdgeResolvers<ContextType>;
  ExpoSession?: ExpoSessionResolvers<ContextType>;
  ExpoSessionSetupState?: ExpoSessionSetupStateResolvers<ContextType>;
  Image?: ImageResolvers<ContextType>;
  JSON?: GraphQLScalarType;
  KlipsoBasketExport?: KlipsoBasketExportResolvers<ContextType>;
  KlipsoBasketExportBriefLink?: KlipsoBasketExportBriefLinkResolvers<ContextType>;
  KlipsoBasketExportLine?: KlipsoBasketExportLineResolvers<ContextType>;
  KlipsoBasketExportResult?: KlipsoBasketExportResultResolvers<ContextType>;
  LlmAttachment?: LlmAttachmentResolvers<ContextType>;
  Me?: MeResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  PageInfo?: PageInfoResolvers<ContextType>;
  Product?: ProductResolvers<ContextType>;
  ProductAudienceSegment?: ProductAudienceSegmentResolvers<ContextType>;
  ProductCatalogAdmin?: ProductCatalogAdminResolvers<ContextType>;
  ProductCatalogAdminConnection?: ProductCatalogAdminConnectionResolvers<ContextType>;
  ProductCatalogAdminEdge?: ProductCatalogAdminEdgeResolvers<ContextType>;
  ProductConnection?: ProductConnectionResolvers<ContextType>;
  ProductEdge?: ProductEdgeResolvers<ContextType>;
  ProductGroup?: ProductGroupResolvers<ContextType>;
  ProductScoreGeneration?: ProductScoreGenerationResolvers<ContextType>;
  ProductScoreGenerationConnection?: ProductScoreGenerationConnectionResolvers<ContextType>;
  ProductScoreGenerationEdge?: ProductScoreGenerationEdgeResolvers<ContextType>;
  PromptCatalog?: PromptCatalogResolvers<ContextType>;
  PromptPlaceholder?: PromptPlaceholderResolvers<ContextType>;
  PromptPreviewVariable?: PromptPreviewVariableResolvers<ContextType>;
  PromptTemplate?: PromptTemplateResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  RecoJob?: RecoJobResolvers<ContextType>;
  RecoJobConnection?: RecoJobConnectionResolvers<ContextType>;
  RecoJobEdge?: RecoJobEdgeResolvers<ContextType>;
  RecommendationCart?: RecommendationCartResolvers<ContextType>;
  RecommendationCartItem?: RecommendationCartItemResolvers<ContextType>;
  RecommendationCartWithdrawnProduct?: RecommendationCartWithdrawnProductResolvers<ContextType>;
  RelanceEmailDraft?: RelanceEmailDraftResolvers<ContextType>;
  Salesperson?: SalespersonResolvers<ContextType>;
  SalespersonCommercialObjective?: SalespersonCommercialObjectiveResolvers<ContextType>;
  SalespersonConnection?: SalespersonConnectionResolvers<ContextType>;
  SalespersonEdge?: SalespersonEdgeResolvers<ContextType>;
  SalespersonExhibitorScoreConnection?: SalespersonExhibitorScoreConnectionResolvers<ContextType>;
  SalespersonExhibitorScoreEdge?: SalespersonExhibitorScoreEdgeResolvers<ContextType>;
  SessionCommercialObjective?: SessionCommercialObjectiveResolvers<ContextType>;
  SessionRevenue?: SessionRevenueResolvers<ContextType>;
  SessionSetupStatus?: SessionSetupStatusResolvers<ContextType>;
  SessionSetupStepResult?: SessionSetupStepResultResolvers<ContextType>;
  SessionSfTaskSummary?: SessionSfTaskSummaryResolvers<ContextType>;
  SessionVasAverageBasket?: SessionVasAverageBasketResolvers<ContextType>;
  SessionVasPenetration?: SessionVasPenetrationResolvers<ContextType>;
  SfTask?: SfTaskResolvers<ContextType>;
  SfTaskConnection?: SfTaskConnectionResolvers<ContextType>;
  SfTaskDeletionJob?: SfTaskDeletionJobResolvers<ContextType>;
  SfTaskDeletionPreview?: SfTaskDeletionPreviewResolvers<ContextType>;
  SfTaskEdge?: SfTaskEdgeResolvers<ContextType>;
  SfTaskStatusCount?: SfTaskStatusCountResolvers<ContextType>;
  SfTaskSyncPreview?: SfTaskSyncPreviewResolvers<ContextType>;
  TaxonomyTerm?: TaxonomyTermResolvers<ContextType>;
  VasCatalogTreeCategory?: VasCatalogTreeCategoryResolvers<ContextType>;
  VasCatalogTreeItem?: VasCatalogTreeItemResolvers<ContextType>;
  VasCatalogTreeSubFamily?: VasCatalogTreeSubFamilyResolvers<ContextType>;
  VasCatalogTreeSubSubFamily?: VasCatalogTreeSubSubFamilyResolvers<ContextType>;
}>;

