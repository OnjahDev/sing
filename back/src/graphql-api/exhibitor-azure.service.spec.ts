import { ExhibitorAzureService } from './exhibitor-azure.service';
import type { DatalakeSqlService } from '../datalake-sql/datalake-sql.service';
import type { MarketingCodePredictionService } from './marketing-code-prediction.service';
import type { SalonSessionLabelsService } from './salon-session-labels.service';

function mockMarketingCodePredictions(
  json = '[]',
): MarketingCodePredictionService {
  return {
    loadPredictionsJson: jest.fn().mockResolvedValue(json),
    clearCache: jest.fn(),
  } as unknown as MarketingCodePredictionService;
}

function mockSalonSessions(
  json = '["SILMO PARIS 2026"]',
): SalonSessionLabelsService {
  return {
    loadLabelsJson: jest.fn().mockResolvedValue(json),
    bindLabelsJson: jest.fn(),
  } as unknown as SalonSessionLabelsService;
}

function createService(
  lake: DatalakeSqlService,
  salonSessions = mockSalonSessions(),
): ExhibitorAzureService {
  return new ExhibitorAzureService(
    lake,
    mockMarketingCodePredictions(),
    salonSessions,
  );
}

describe('ExhibitorAzureService', () => {
  it('agrège un profil financier à partir des lignes lake', async () => {
    const runQuery = jest
      .fn()
      // agg
      .mockResolvedValueOnce([
        {
          distinct_session_count: 3,
          distinct_session_count_excl_current: 2,
          total_revenue_ht: 150,
          has_hist_vas: 1,
        },
      ])
      // fidelity
      .mockResolvedValueOnce([{ fidelity_raw: 'Ultra fidèle' }])
      // tile
      .mockResolvedValueOnce([{ tile: 3 }])
      // participation objective
      .mockResolvedValueOnce([
        { participation_objective: 'Business, Visibilité' },
      ]);
    const lake = {
      runQuery,
    } as unknown as DatalakeSqlService;

    const svc = createService(lake);
    const r = await svc.getFinancialProfile(
      'ACME',
      'ASILMO26',
      'SILMO PARIS 2026',
      'id1',
    );

    expect(r.exhibitorId).toBe('id1');
    expect(r.distinctSessionCount).toBe(3);
    expect(r.editionsBeforeCurrent).toBe(2);
    expect(r.totalRevenueHt).toBe('150.00');
    expect(r.fidelity).toBe('ULTRA_LOYAL');
    expect(r.budgetTierCurrentEdition).toBe('HIGH');
    expect(r.hasHistoricalVasPurchase).toBe(true);
    expect(r.participationObjective).toBe('Business, Visibilité');
    expect(runQuery).toHaveBeenCalledTimes(4);
  });

  it('borne le profil (éditions, CA cumulé) aux sessions du salon (#14)', async () => {
    const runQuery = jest
      .fn()
      .mockResolvedValueOnce([
        { distinct_session_count: 0, total_revenue_ht: 0, has_hist_vas: 0 },
      ])
      .mockResolvedValue([]);
    const loadLabelsJson = jest.fn().mockResolvedValue('["INTERMAT 2027"]');
    const bindLabelsJson = jest.fn();
    const svc = createService(
      { runQuery } as unknown as DatalakeSqlService,
      {
        loadLabelsJson,
        bindLabelsJson,
      } as unknown as SalonSessionLabelsService,
    );

    await svc.getFinancialProfile('VOLVO', 'AINTM27', 'INTERMAT 2027', 'id1');

    expect(loadLabelsJson).toHaveBeenCalledWith('AINTM27', 'INTERMAT 2027');
    const [aggSql, bindAgg] = runQuery.mock.calls[0] as [
      string,
      (req: { input: jest.Mock }) => void,
    ];
    expect(aggSql).toContain('OPENJSON(@salonSessionsJson)');
    const req = { input: jest.fn() };
    bindAgg(req);
    expect(bindLabelsJson).toHaveBeenCalledWith(req, '["INTERMAT 2027"]');
  });

  it('renvoie participationObjective=null lorsque la colonne est vide / absente', async () => {
    const lake = {
      runQuery: jest
        .fn()
        .mockResolvedValueOnce([
          { distinct_session_count: 0, total_revenue_ht: 0, has_hist_vas: 0 },
        ])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        // participation objective : aucune ligne trouvée
        .mockResolvedValueOnce([]),
    } as unknown as DatalakeSqlService;

    const svc = createService(lake);
    const r = await svc.getFinancialProfile(
      'ACME',
      'ASILMO26',
      'SILMO PARIS 2026',
      'id1',
    );

    expect(r.participationObjective).toBeNull();
  });

  it('agrège vasRevenueHt et nonVasRevenueHt par session', async () => {
    const lake = {
      runQuery: jest.fn().mockResolvedValue([
        {
          session_name: 'SILMO PARIS 2024',
          line_count: 5,
          revenue_ht: 1000,
          vas_revenue_ht: 300,
          non_vas_revenue_ht: 700,
          vas_line_count: 2,
          non_vas_line_count: 3,
        },
      ]),
    } as unknown as DatalakeSqlService;

    const svc = createService(lake);
    const { edges } = await svc.listSessionRollupsPaged(
      'ACME',
      'ARETRO27',
      'RETROMOBILE 2027',
      10,
      null,
    );

    const firstCall = (lake.runQuery as jest.Mock).mock.calls[0] as [string];
    const sqlText = firstCall[0];
    expect(sqlText).toContain('OPENJSON(@predJson)');
    expect(sqlText).toContain('LEFT JOIN pred ON pred.product_name');
    expect(sqlText).toContain('LEFT JOIN cat ON cat.article_nom');
    // History is scoped to the sessions of the salon (#14).
    expect(sqlText).toContain('OPENJSON(@salonSessionsJson)');
    expect(sqlText).toContain(
      'COALESCE(NULLIF(LTRIM(RTRIM(v.[Code marketing])',
    );

    expect(edges).toHaveLength(1);
    expect(edges[0].node.session).toBe('SILMO PARIS 2024');
    expect(edges[0].node.revenueHt).toBe('1000.00');
    expect(edges[0].node.vasRevenueHt).toBe('300.00');
    expect(edges[0].node.nonVasRevenueHt).toBe('700.00');
    expect(edges[0].node.vasLineCount).toBe(2);
    expect(edges[0].node.nonVasLineCount).toBe(3);
  });

  it('normalise productName absent du lake pour respecter GraphQL String!', async () => {
    const lake = {
      runQuery: jest.fn().mockResolvedValue([
        {
          product_name: null,
          ordered_quantity: 1,
          unit_price: null,
          order_date: null,
          revenue_ht: 0,
          is_vas: 0,
          marketing_code: null,
        },
      ]),
    } as unknown as DatalakeSqlService;

    const loadLabelsJson = jest.fn().mockResolvedValue('["SILMO PARIS 2026"]');
    const svc = createService(lake, {
      loadLabelsJson,
      bindLabelsJson: jest.fn(),
    } as unknown as SalonSessionLabelsService);
    const { edges } = await svc.listSessionLineItemsPaged(
      'CLUB',
      'ASILMO26',
      'SILMO PARIS 2026',
      'SILMO 2005',
      'ALL',
      10,
      null,
    );

    const firstCall = (lake.runQuery as jest.Mock).mock.calls[0] as [string];
    const sqlText = firstCall[0];
    expect(sqlText).toContain('OPENJSON(@predJson)');
    expect(sqlText).toContain('LEFT JOIN cat ON cat.article_nom');
    expect(sqlText).toContain(
      'COALESCE(NULLIF(LTRIM(RTRIM(v.[Code marketing])',
    );
    // The product referential is scoped to the salon of the current session (#14).
    expect(sqlText).toContain('OPENJSON(@salonSessionsJson)');
    expect(loadLabelsJson).toHaveBeenCalledWith('ASILMO26', 'SILMO PARIS 2026');

    expect(edges).toHaveLength(1);
    expect(edges[0].node.productName).toBe('');
  });
});
