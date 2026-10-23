/**
 * Pré-filtre d'URL en amont de la couche `verify` : écarte les liens qui ne sont
 * manifestement PAS des articles HTML (PDF, documents bureautiques, archives, médias
 * binaires) d'après l'extension du chemin.
 *
 * Motivation : les sources sectorielles découvertes (sites de salon, fédérations,
 * musées) renvoient beaucoup de **PDF** (plans d'expo, listes d'exposants, magazines
 * archivés). Ils passent le garde-fou nom (le nom de l'exposant figure dans la liste)
 * mais ne sont pas des actualités exploitables. Les filtrer ici évite un fetch inutile
 * et le bruit qu'ils introduisent — sans dépendre du seul `content-type` au fetch.
 */

/** Extensions de fichiers non-article (documents, archives, médias). */
const NON_ARTICLE_EXTENSIONS = new Set([
  // documents
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'rtf',
  'odt',
  'ods',
  'odp',
  // archives
  'zip',
  'rar',
  '7z',
  'gz',
  'tar',
  // images
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'svg',
  'bmp',
  'tiff',
  'ico',
  // audio / vidéo
  'mp3',
  'wav',
  'mp4',
  'avi',
  'mov',
  'wmv',
  'mkv',
  'webm',
]);

/**
 * Vrai si l'URL pointe vraisemblablement vers une page HTML exploitable (donc à
 * vérifier). Faux pour un document/binaire identifié par son extension. Une URL sans
 * extension (ou non parsable) est considérée fetchable : on laisse `verify` trancher
 * sur le `content-type` réel.
 */
export function isFetchableArticleUrl(url: string): boolean {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return true; // non parsable → laisser verify/canonicalize décider
  }
  const lastSegment = pathname.split('/').pop() ?? '';
  const dotIndex = lastSegment.lastIndexOf('.');
  if (dotIndex <= 0) {
    return true; // pas d'extension → page HTML présumée
  }
  const extension = lastSegment.slice(dotIndex + 1).toLowerCase();
  return !NON_ARTICLE_EXTENSIONS.has(extension);
}

/**
 * Domaines jamais retenus comme article, même joignables et bien datés. LinkedIn
 * (profils personnels, pages entreprise) présente un risque élevé d'homonymie — un
 * profil « Yamaha » peut être un salarié ou une entité sans rapport avec l'exposant
 * réel — et n'est de toute façon pas un article journalistique vérifiable.
 */
const BLOCKED_ARTICLE_DOMAINS = new Set(['linkedin.com']);

/**
 * Vrai si l'URL appartient à un domaine toujours écarté (cf.
 * {@link BLOCKED_ARTICLE_DOMAINS}), quel que soit le sous-domaine (ex. `uk.linkedin.com`,
 * `fr.linkedin.com`).
 */
export function isBlockedArticleDomain(url: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false; // non parsable → laisser verify/canonicalize décider
  }
  for (const domain of BLOCKED_ARTICLE_DOMAINS) {
    if (hostname === domain || hostname.endsWith(`.${domain}`)) {
      return true;
    }
  }
  return false;
}
