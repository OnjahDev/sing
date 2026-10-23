import { Prisma } from '@prisma/client';
import {
  buildPrioFilterSql,
  buildProspectionStateFilterSql,
  buildSfStatusFilterSql,
  decodePrioListCursorV7,
  encodePrioListCursorV7,
  resolveExhibitorPrioritizedSort,
} from './exhibitor-prio-sql-list';
import type { ExhibitorPrioritizedFilter } from './exhibitor-prio-list';

describe('resolveExhibitorPrioritizedSort', () => {
  it('retourne le tri par défaut si sort absent', () => {
    expect(resolveExhibitorPrioritizedSort(null)).toEqual({ mode: 'default' });
  });

  it('retourne le tri champ si fourni', () => {
    expect(
      resolveExhibitorPrioritizedSort({
        field: 'COMPANY_NAME',
        direction: 'DESC',
      }),
    ).toEqual({
      mode: 'field',
      field: 'COMPANY_NAME',
      direction: 'DESC',
    });
  });
});

describe('curseur v7', () => {
  it('encode et décode avec le même tri', () => {
    const sort = {
      mode: 'field' as const,
      field: 'INCREMENT_VAS' as const,
      direction: 'ASC' as const,
    };
    const encoded = encodePrioListCursorV7({
      sort,
      listRank: 12,
      exhibitorId: 'ex-1',
    });
    expect(decodePrioListCursorV7(encoded, sort)).toEqual({
      sort,
      listRank: 12,
      exhibitorId: 'ex-1',
    });
  });

  it('rejette un curseur dont le tri ne correspond pas', () => {
    const encoded = encodePrioListCursorV7({
      sort: { mode: 'field', field: 'CA_VAS', direction: 'ASC' },
      listRank: 1,
      exhibitorId: 'ex-1',
    });
    expect(
      decodePrioListCursorV7(encoded, {
        mode: 'field',
        field: 'CA_VAS',
        direction: 'DESC',
      }),
    ).toBeNull();
  });
});

describe('buildSfStatusFilterSql', () => {
  it('retourne null sans statuts', () => {
    expect(buildSfStatusFilterSql(null)).toBeNull();
    expect(buildSfStatusFilterSql([])).toBeNull();
  });

  it('filtre NA seul (statut non renseigné)', () => {
    expect(buildSfStatusFilterSql(['NA'])).not.toBeNull();
  });

  it('filtre statuts enum sans NA', () => {
    expect(
      buildSfStatusFilterSql(['INTEREST', 'VAS_PURCHASED']),
    ).not.toBeNull();
  });

  it('combine NA et autres statuts', () => {
    expect(buildSfStatusFilterSql(['NA', 'INTEREST'])).not.toBeNull();
  });
});

describe('buildProspectionStateFilterSql', () => {
  it('retourne null sans états', () => {
    expect(buildProspectionStateFilterSql(null)).toBeNull();
    expect(buildProspectionStateFilterSql([])).toBeNull();
  });

  it('filtre un état de prospection unique', () => {
    expect(buildProspectionStateFilterSql(['INTEREST'])).not.toBeNull();
  });

  it('filtre plusieurs états (OR)', () => {
    expect(
      buildProspectionStateFilterSql(['INSCRIT_ENREGISTRE', 'OPTION']),
    ).not.toBeNull();
  });
});

function isEmptySql(fragment: Prisma.Sql): boolean {
  return fragment === Prisma.empty;
}

describe('buildPrioFilterSql', () => {
  it('retourne vide sans filtre', () => {
    expect(isEmptySql(buildPrioFilterSql(null))).toBe(true);
    expect(isEmptySql(buildPrioFilterSql({}))).toBe(true);
  });

  it('ajoute un filtre pays', () => {
    expect(isEmptySql(buildPrioFilterSql({ countries: ['fr', 'de'] }))).toBe(
      false,
    );
  });

  it('ajoute un filtre état de prospection', () => {
    expect(
      isEmptySql(buildPrioFilterSql({ prospectionStates: ['INTEREST'] })),
    ).toBe(false);
  });

  it('ajoute un filtre range min seul', () => {
    expect(isEmptySql(buildPrioFilterSql({ minCaVas: '1000' }))).toBe(false);
  });

  it('ajoute un filtre range max seul', () => {
    expect(isEmptySql(buildPrioFilterSql({ maxIncrementVas: '50000' }))).toBe(
      false,
    );
  });

  it('combine pays et range numérique', () => {
    const filter: ExhibitorPrioritizedFilter = {
      countries: ['FR'],
      minSurfaceDelta: '10',
      maxSurfaceDelta: '100',
      sfStatuses: ['INTEREST'],
    };
    expect(isEmptySql(buildPrioFilterSql(filter))).toBe(false);
  });
});
