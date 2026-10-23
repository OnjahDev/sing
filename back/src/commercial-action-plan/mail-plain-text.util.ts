/**
 * Convertit le markdown léger que le LLM peut produire en texte brut.
 *
 * Le corps (et l'objet) du mail de relance sont destinés à un `mailto:` / client
 * mail qui n'interprète pas le markdown : `**gras**`, titres `#`, liens `[]()`…
 * s'afficheraient littéralement. On normalise donc en texte brut, en convertissant
 * les puces markdown (`-`, `*`, `+`) en puces « • » lisibles.
 */
export function mailMarkdownToPlainText(text: string): string {
  return (
    text
      // Liens [libellé](url) -> "libellé (url)"
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
      // Gras : **x** / __x__ -> x
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      // Italique : *x* -> x (paires uniquement, sur une même ligne)
      .replace(/\*([^*\n]+)\*/g, '$1')
      // Code inline `x` -> x
      .replace(/`([^`]+)`/g, '$1')
      // Titres en début de ligne : "## Titre" -> "Titre"
      .replace(/^#{1,6}[ \t]+/gm, '')
      // Puces markdown en début de ligne : "- " / "* " / "+ " -> "• "
      .replace(/^[ \t]*[-*+][ \t]+/gm, '• ')
  );
}
