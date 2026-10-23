export type KlipsoUpdateStrategy = 'recreate' | 'update';

/**
 * Réglages Klipso portés par l'environnement.
 *
 * Aucune credential n'y figure : l'unique identifiant Gaia est le jeton Basic de la
 * session (`ExpoSession.klipsoBasicToken`), saisi dans la popup « Configurer » en
 * même temps que son instance. Comexposium délivre un compte par instance, donc une
 * credential d'environnement servirait forcément une instance pour laquelle elle n'a
 * pas été émise.
 */
export type KlipsoConfig = {
  baseDomain: string;
  clientApp: string;
  savePanier: boolean;
  updateStrategy: KlipsoUpdateStrategy;
};

export type GaiaPlannedCall = {
  step: number;
  name: string;
  method: 'POST';
  url: string;
  headers: Record<string, string>;
  body: unknown;
  note?: string;
};

export type GaiaInstanceContext = {
  instance: string;
  eventId: string;
  baseDomain: string;
  /** Jeton HTTP Basic (base64 login:password) propre à la session, si configuré. */
  basicToken?: string | null;
  /**
   * Devise de facturation envoyée à Gaia (`DevFact`) — `klipso.evenement.DevisesFact`
   * de l'évènement, avec repli sur `EUR` (Gaia fait de même quand le champ est vide,
   * confirmé par LENI, ticket #50738). Concrètement USD pour Vinexpo Americas.
   */
  devFact: string;
};

export type KlipsoBasketExportLineSnapshot = {
  productId: string;
  gaiaLigneId?: string | null;
  code: string;
  nameFr: string;
  nameEn?: string;
  basePrice: string;
  currency: string;
  /** Quantité exportée (Qte1). Absente sur les anciens snapshots → traitée comme 1. */
  quantity?: number;
};

export type GaiaApiResponse<T> = {
  isValid?: boolean;
  data?: T;
  error?: {
    message?: string;
    type?: string;
  };
};

export type GaiaPanierLigne = {
  Id?: string;
  IdProduit?: string;
  Qte1?: number;
  IdDossierExp?: string;
  Pu?: number;
  TotHT?: number;
};

export type GaiaPanier = {
  Id?: string;
  NoPanier?: string;
  Etat?: string;
  TotHT?: number;
  DevFact?: string;
  /**
   * Lignes du panier **dans la réponse** de `Basket/Valorize`.
   *
   * Attention à l'asymétrie : la requête envoie les lignes sous `Lignes`, la réponse
   * les rend sous `SetPanierLignePanier`. Lire `Lignes` en retour donne toujours
   * `undefined` (mesuré sur `cmxpsilmotest` le 17/09/2026).
   *
   * L'enjeu n'est pas cosmétique : en écriture réelle (`savePanier: true`), Gaia
   * **ignore les identifiants de ligne qu'on lui envoie** et assigne les siens, qu'il
   * ne rend que par cette clé. En simulation il se contente de renvoyer les nôtres,
   * ce qui masquait la différence. Sans cette clé, on mémorise des identifiants qui
   * n'existent pas chez Gaia et toute mise à jour ultérieure des lignes échoue en
   * `EntityNotExist`.
   */
  SetPanierLignePanier?: GaiaPanierLigne[];
};

export type KlipsoExportState =
  | 'NEVER_PUSHED'
  | 'PUSHED'
  | 'MODIFIED_SINCE_PUSH';
