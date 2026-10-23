/** Grille 2 colonnes des cartes reco groupe/produit (identité | contenu droit). */
export const recommendedCardWideGridClassName =
  "@min-[64rem]/exhibitor-main:grid @min-[64rem]/exhibitor-main:flex-1 @min-[64rem]/exhibitor-main:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @min-[64rem]/exhibitor-main:items-start @min-[64rem]/exhibitor-main:gap-6";

/** Variante produit : la colonne actions remplit la cellule (hauteur + largeur). */
export const recommendedProductCardWideGridClassName =
  "@min-[64rem]/exhibitor-main:grid @min-[64rem]/exhibitor-main:flex-1 @min-[64rem]/exhibitor-main:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @min-[64rem]/exhibitor-main:items-stretch @min-[64rem]/exhibitor-main:gap-6";

/** Colonne gauche : badge catégorie, image et titre. */
export const recommendedCardIdentityColumnClassName =
  "flex min-w-0 flex-col gap-2";

/** Colonne actions (carte produit, layout large). */
export const recommendedProductCardActionsColumnClassName =
  "hidden min-h-0 w-full min-w-0 flex-col items-end justify-center self-stretch border-border/60 @min-[64rem]/exhibitor-main:flex @min-[64rem]/exhibitor-main:h-full @min-[64rem]/exhibitor-main:border-l @min-[64rem]/exhibitor-main:pl-6";
