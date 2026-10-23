export type PromptPlaceholderEntry = {
  key: string;
  category:
    | 'salon'
    | 'exposant'
    | 'algo'
    | 'sales'
    | 'catalogue'
    | 'sortie'
    | 'briefs';
  description: string;
};

/** Catalogue de référence — aligné sur back/docs/prompt_doc2.md (section Variables). */
export const PROMPT_PLACEHOLDERS: PromptPlaceholderEntry[] = [
  {
    key: 'salon.nom',
    category: 'salon',
    description:
      'Nom court du salon, résolu depuis la session en cours (ex. « Silmo », « Sial », « Rétromobile »…)',
  },
  {
    key: 'salon.nom_complet',
    category: 'salon',
    description:
      'Nom complet affiché, résolu depuis la session en cours (ex. « Rétromobile Paris 2027 »)',
  },
  {
    key: 'salon.annee',
    category: 'salon',
    description: 'Millésime de la session, ex. « 2026 »',
  },
  {
    key: 'salon.secteur',
    category: 'salon',
    description:
      "Secteur / marché du salon, résolu depuis la session en cours (ex. « mondial de l'optique » pour Silmo)",
  },
  {
    key: 'exposant.nom',
    category: 'exposant',
    description: 'Raison sociale normalisée',
  },
  {
    key: 'exposant.pays',
    category: 'exposant',
    description: 'Pays affilié (nom lisible, ex. « France », pas le code ISO)',
  },
  {
    key: 'exposant.domaine',
    category: 'exposant',
    description:
      "Domaine d'activité exposant (libellé métier taxonomie, ex. « Lunettes »)",
  },
  {
    key: 'exposant.surface_stand_n',
    category: 'exposant',
    description: 'Surface de stand (m²), édition courante du salon',
  },
  {
    key: 'exposant.delta_surface_y1',
    category: 'exposant',
    description:
      '% vs la dernière participation connue ({exposant.annee_prec}) — pas forcément N-1',
  },
  {
    key: 'exposant.annee_prec',
    category: 'exposant',
    description:
      "Année de la dernière participation connue (ex. « 2022 »). Peut être antérieure à N-1 si l'exposant a manqué une ou plusieurs éditions — ne jamais supposer N-1 en dur.",
  },
  {
    key: 'exposant.signal_surface_instruction',
    category: 'exposant',
    description:
      'Instruction déjà tranchée (mentionner ou non la surface en étape diagnostic du Brief 3, avec la formulation exacte si oui) — le seuil des 10 % est appliqué en code, pas par le LLM.',
  },
  {
    key: 'exposant.ca_stand_n',
    category: 'exposant',
    description:
      '€ HT du salon, édition courante (stand + prestations techniques)',
  },
  {
    key: 'exposant.anciennete_salon',
    category: 'exposant',
    description: "Nb d'éditions du salon participées",
  },
  {
    key: 'exposant.fidelite_salon',
    category: 'exposant',
    description:
      'Fidélité au salon (libellé métier taxonomie, ex. « Ultra fidèle »). Indépendante de la fidélité VAS.',
  },
  {
    key: 'exposant.ca_vas_n_1',
    category: 'exposant',
    description:
      'CA VAS du salon lors de la dernière participation connue ({exposant.annee_prec}) — pas forcément N-1',
  },
  {
    key: 'exposant.ca_vas_n',
    category: 'exposant',
    description: 'CA VAS du salon, édition courante, déjà engagé',
  },
  {
    key: 'exposant.potentiel_vas',
    category: 'exposant',
    description: 'Potentiel restant (sortie algo de priorisation)',
  },
  {
    key: 'exposant.contact_principal',
    category: 'exposant',
    description:
      'Nom + fonction du contact Salesforce (utilisé Brief 3 uniquement)',
  },
  {
    key: 'exposant.contact_principal_email',
    category: 'exposant',
    description:
      'Email du contact principal (destinataire du mail de relance). Peut être vide.',
  },
  {
    key: 'exposant.contact_principal_civilite_nom',
    category: 'exposant',
    description:
      "Salutation du contact principal (nom d'affichage ; civilité non inventée).",
  },
  {
    key: 'exposant.contact_nom_affichage',
    category: 'exposant',
    description: "Nom d'affichage du contact principal (prénom + nom).",
  },
  {
    key: 'exposant.objectifs_declares',
    category: 'exposant',
    description:
      'Sous-familles VAS cochées à la DP Klipso. Champ déclaratif, peut être vide.',
  },
  {
    key: 'catalogue.descriptif',
    category: 'catalogue',
    description:
      'Descriptif de chaque produit actif du catalogue (liste) : catégorie, descriptif technique, KPI. Source de vérité pour le pitch produit — remplace le catalogue VAS joint en fichier.',
  },
  {
    key: 'catalogue.stock',
    category: 'catalogue',
    description: 'Stock initial de chaque produit actif du catalogue (liste)',
  },
  {
    key: 'catalogue.stock_disponible',
    category: 'catalogue',
    description:
      'Stock disponible de chaque produit actif du catalogue (liste)',
  },
  {
    key: 'algo.reco_historique',
    category: 'algo',
    description: 'Reconductions / paniers récurrents de cet exposant',
  },
  {
    key: 'algo.reco_best_sellers',
    category: 'algo',
    description:
      'Produits les plus achetés par les exposants du salon (historique pluriannuel)',
  },
  {
    key: 'algo.reco_coup_de_coeur',
    category: 'algo',
    description:
      "Sélection de top produits par sous-famille curatée par les équipes du salon (stub n.c. tant que l'algo n'est pas livré)",
  },
  {
    key: 'algo.reco_complementaires',
    category: 'algo',
    description:
      "Produits qui complètent le profil d'achat — logique digital/physique conditionnelle",
  },
  {
    key: 'sales.produits_selectionnes',
    category: 'sales',
    description:
      'Produits sélectionnés par le commercial : libellé exact + dimension + rang. Structure le Brief 3.',
  },
  {
    key: 'sales.prenom_nom',
    category: 'sales',
    description:
      'Prénom + nom du commercial signataire (utilisé pour la signature du mail de relance).',
  },
  {
    key: 'briefs.brief1',
    category: 'briefs',
    description:
      'Brief 1 (priorisation) déjà généré — injecté dans le prompt pitch pour le Brief 3.',
  },
  {
    key: 'briefs.brief2',
    category: 'briefs',
    description:
      'Brief 2 (actualités) déjà généré — injecté dans le prompt pitch pour le Brief 3.',
  },
  {
    key: 'actualites_verifiees',
    category: 'briefs',
    description:
      'Brief 2 uniquement : liste des articles déjà vérifiés (titre, date faisant foi, URL, extrait) à résumer. Injectée par la plateforme — si le placeholder est retiré, les articles sont ajoutés en fin de prompt.',
  },
  {
    key: 'sortie.langue',
    category: 'sortie',
    description:
      'Langue de rédaction : locale interface pour les prompts contexte (briefs 1 et 2) ; pays exposant pour le prompt pitch (français si code ISO FR, sinon anglais)',
  },
];
