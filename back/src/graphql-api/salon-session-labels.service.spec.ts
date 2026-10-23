import type { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import {
  SALON_SESSION_LABELS_SQL,
  SalonSessionLabelsService,
} from './salon-session-labels.service';

function createService(rows: Array<{ label: string }>) {
  const runQuery = jest.fn().mockResolvedValue(rows);
  const svc = new SalonSessionLabelsService({
    runQuery,
  } as unknown as DatalakeSqlService);
  return { svc, runQuery };
}

describe('SalonSessionLabelsService', () => {
  it('renvoie les libellés du salon issus de dim_salon_v2', async () => {
    const { svc, runQuery } = createService([
      { label: 'INTERMAT 2024' },
      { label: 'INTERMAT 2027' },
    ]);

    const json = await svc.loadLabelsJson('AINTM27', 'INTERMAT 2027');

    expect(JSON.parse(json)).toEqual(['INTERMAT 2024', 'INTERMAT 2027']);
    expect(runQuery).toHaveBeenCalledWith(
      SALON_SESSION_LABELS_SQL,
      expect.any(Function),
    );
    expect(SALON_SESSION_LABELS_SQL).toContain('[dwh].[dim_salon_v2]');
  });

  it('rattache une session sans salon_nom via le préfixe + 2 chiffres (ASIAL28 → SIAL)', () => {
    // Exact code first, then the most recent sibling with the same prefix.
    expect(SALON_SESSION_LABELS_SQL).toContain(
      "LIKE LEFT(p.code, LEN(p.code) - 2) + N'[0-9][0-9]'",
    );
    expect(SALON_SESSION_LABELS_SQL).toContain('s.salon_nom IS NOT NULL');
    expect(SALON_SESSION_LABELS_SQL).toMatch(
      /ORDER BY\s+CASE WHEN LTRIM\(RTRIM\(s\.session_code_analytique\)\) = p\.code THEN 0 ELSE 1 END/,
    );
  });

  it('inclut toujours la session courante, même inconnue du référentiel', async () => {
    const { svc } = createService([]);

    const json = await svc.loadLabelsJson('ABOGUS27', 'NOUVEAU SALON 2027');

    expect(JSON.parse(json)).toEqual(['NOUVEAU SALON 2027']);
  });

  it('ne requête pas le lake sans code analytique', async () => {
    const { svc, runQuery } = createService([{ label: 'X 2026' }]);

    const json = await svc.loadLabelsJson('  ', 'SIAL PARIS 2026');

    expect(JSON.parse(json)).toEqual(['SIAL PARIS 2026']);
    expect(runQuery).not.toHaveBeenCalled();
  });

  it('met en cache les libellés par code analytique', async () => {
    const { svc, runQuery } = createService([{ label: 'SIAL PARIS 2024' }]);

    await svc.loadLabelsJson('ASIAL26', 'SIAL PARIS 2026');
    await svc.loadLabelsJson('ASIAL26', 'SIAL PARIS 2026');

    expect(runQuery).toHaveBeenCalledTimes(1);
  });
});
