export type SalesTeamMember = {
  id: string;
  email: string;
  name: string;
  isComexposium: boolean;
};

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * Commerciaux affichés sur la page Équipe commerciale, tous issus de la session active :
 * - recherche : tous les commerciaux de la session dont le nom ou l'e-mail correspond ;
 * - « Afficher plus » : les commerciaux Comexposium puis, à la suite, les régies de la session ;
 * - par défaut : les commerciaux Comexposium.
 * L'objectif ne filtre plus la liste : il vaut 0 tant qu'il n'est pas saisi en admin.
 */
export function selectSalesTeamMembers<T extends SalesTeamMember>(
  members: readonly T[],
  options: { search: string | null; showAll: boolean },
): T[] {
  const search = options.search?.trim() ?? "";
  if (search.length > 0) {
    const needle = normalizeForSearch(search);
    return members.filter(
      (member) =>
        normalizeForSearch(member.name).includes(needle) ||
        normalizeForSearch(member.email).includes(needle),
    );
  }
  if (options.showAll) {
    return [
      ...members.filter((member) => member.isComexposium),
      ...members.filter((member) => !member.isComexposium),
    ];
  }
  return members.filter((member) => member.isComexposium);
}
