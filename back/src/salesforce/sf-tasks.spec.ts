import { Prisma, type Exhibitor } from '@prisma/client';
import { createRichSalesforceTask } from './create-rich-salesforce-task';
import { DRY_RUN_SF_TASK_ID_PREFIX } from './sf-task-dry-run-id';
import {
  processExhibitorSfTaskLifecycle,
  SF_TASK_STATUS_DRY_RUN,
  SF_TASK_STATUS_EDITABLE,
  updateSFTasksLifecycle,
  type SfTasksLifecycleDeps,
} from './sf-tasks.service';
import { SF_TASK_STATUT_VAS_DEFAULT } from './salesforce-task-vas-fields';

jest.mock('./create-rich-salesforce-task', () => ({
  createRichSalesforceTask: jest.fn(),
}));

const mockedCreateRich = createRichSalesforceTask as jest.MockedFunction<
  typeof createRichSalesforceTask
>;

function defaultTacheVasFields() {
  return {
    lastVasScore: null as number | null,
    lastVasPotentiel: null as Prisma.Decimal | null,
    lastVasCaY: null as Prisma.Decimal | null,
    lastVasCaYMinus1: null as Prisma.Decimal | null,
  };
}

const TEST_SESSION_ID = 'silmo-paris-2026';

function mockExhibitor(overrides: Partial<Exhibitor> = {}): Exhibitor {
  return {
    id: 'ex-1',
    sessionId: TEST_SESSION_ID,
    sfAccountId: 'ex-1',
    companyName: 'ACME',
    fidelity: 'ULTRA_LOYAL',
    salespersonId: null,
    secondarySalespersonId: null,
    salesRepEmail: 'rep@comexposium.com',
    salesRepName: 'Rep',
    opportunityOwnerEmail: null,
    opportunityOwnerName: null,
    opportunityOwnerSfUserId: null,
    sfOpportunityId: null,
    managedByAgency: false,
    deleted: false,
    registrationDate: null,
    implantationSectors: [],
    activityCategory: null,
    activityDomain: null,
    country: null,
    affiliatedCountry: null,
    contactFirstName: null,
    contactLastName: null,
    contactEmail: null,
    contactJobTitle: null,
    calypsoDossierId: null,
    klipsoSocieteId: null,
    klipsoIndividuId: null,
    nbEditions: null,
    sfStatus: null,
    prospectionState: null,
    requestedSurfaceSqm: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function mockScoredProduct(id = 'p1') {
  return {
    id,
    sessionId: TEST_SESSION_ID,
    code: 'X',
    klipsoProduitId: null,
    nameFr: 'Produit A',
    nameEn: 'Product A',
    descriptionFr: null,
    descriptionEn: null,
    familyShort: null,
    categoryPath: null,
    basePrice: { toFixed: () => '100.00' } as never,
    currency: 'EUR',
    type: 'SERVICE' as const,
    isActive: true,
    hiddenInBackOffice: false,
    stock: null,
    stockDisponible: null,
    qteMaxi: null,
    dateLimiteCommandeVas: null,
    kpiDigitaux: null,
    margeInterneVas: null,
    imageId: null,
    categoryId: null,
    productGroupId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    image: null,
  };
}

describe('processExhibitorSfTaskLifecycle', () => {
  const exhibitor = mockExhibitor();

  const latestGenId = 'gen-latest';

  function buildPrisma(
    overrides: {
      tache?: object | null;
      currentScores?: Array<{ productId: string; score: number }>;
    } = {},
  ) {
    const currentScores = overrides.currentScores ?? [
      { productId: 'p1', score: 20 },
      { productId: 'p2', score: 10 },
    ];
    const tache =
      overrides.tache === undefined
        ? null
        : overrides.tache === null
          ? null
          : { ...defaultTacheVasFields(), ...overrides.tache };

    return {
      expoSession: {
        findUnique: jest.fn().mockResolvedValue({
          dataLakeSessionLabel: 'SILMO PARIS 2026',
        }),
      },
      tacheSF: {
        findUnique: jest.fn().mockResolvedValue(tache),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
      productScoreGeneration: {
        findFirst: jest.fn().mockResolvedValue({ id: latestGenId }),
      },
      exhibitorProductScore: {
        findMany: jest
          .fn()
          .mockImplementation(
            ({ where }: { where: { productScoreGenerationId?: string } }) => {
              if (where.productScoreGenerationId === latestGenId) {
                return Promise.resolve(currentScores);
              }
              return Promise.resolve([]);
            },
          ),
      },
      exhibitor: {
        findMany: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      exhibitorPrio: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
  }

  function mockExhibitorPrio(
    prisma: ReturnType<typeof buildPrisma>,
    rank: number,
    overrides: {
      potentielVas?: number;
      caVas?: number;
      caVasPrec?: number;
    } = {},
  ) {
    const prio = {
      companyName: 'ACME',
      rank,
      potentielVas: { toNumber: () => overrides.potentielVas ?? 5000 },
      caVas: { toNumber: () => overrides.caVas ?? 500 },
      caVasPrec: { toNumber: () => overrides.caVasPrec ?? 2000 },
    };
    prisma.exhibitorPrio.findFirst.mockResolvedValue(prio);
    return prio;
  }

  function buildDeps(
    prisma: ReturnType<typeof buildPrisma>,
  ): SfTasksLifecycleDeps {
    return {
      prisma: prisma as unknown as SfTasksLifecycleDeps['prisma'],
      exhibitors: {
        findByCompanyName: () => Promise.resolve(exhibitor),
      },
      scored: {
        listAllForExhibitor: () =>
          Promise.resolve({
            maxScore: 20,
            edges: [
              {
                cursor: 'c',
                score: 20,
                codeMarketingEnriched: 'X',
                frequency: 1,
                recency: 1,
                logic: 'achat_historique',
                sousFamille: null,
                sousSousFamille: null,
                product: mockScoredProduct('p1'),
              },
            ],
          }),
      },
      datalake: {
        getSalesforceUserIdByEmail: () => Promise.resolve('005XXX'),
        getSalesforceAccountIdByCompanyName: () => Promise.resolve('001XXX'),
        getSalesforceOpportunityIdByCompanyName: () =>
          Promise.resolve('006XXX'),
      },
      salesforce: {
        getTask: () =>
          Promise.resolve({
            Id: '00TXXX',
            Status: SF_TASK_STATUS_EDITABLE,
            Statut_VAS__c: SF_TASK_STATUT_VAS_DEFAULT,
          }),
        updateTask: jest.fn().mockResolvedValue({ success: true }),
      },
    };
  }

  beforeEach(() => {
    mockedCreateRich.mockReset();
    mockedCreateRich.mockResolvedValue({
      taskId: '00TNEW',
      ownerId: '005',
      whatId: '001',
      descriptionHtml: '',
      descriptionPlainText: 'desc',
      catalogueVasUrl: null,
      productCount: 1,
      exhibitorId: 'ex-1',
      dryRun: false,
    });
  });

  it('crée une tâche si pas de TacheSF et reco courante non vide', async () => {
    const prisma = buildPrisma();
    const deps = buildDeps(prisma);
    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {
      dryRun: false,
    });

    expect(result.action).toBe('created');
    expect(result.sfTaskId).toBe('00TNEW');
    expect(mockedCreateRich).toHaveBeenCalled();
    expect(prisma.tacheSF.create).toHaveBeenCalled();
  });

  it('crée une tâche même si les scores produits sont stables (création initiale)', async () => {
    const same = [
      { productId: 'p1', score: 20 },
      { productId: 'p2', score: 10 },
    ];
    const deps = buildDeps(buildPrisma({ currentScores: same }));
    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('created');
    expect(mockedCreateRich).toHaveBeenCalled();
  });

  it('skip si pas de reco courante et pas de tâche', async () => {
    const deps = buildDeps(buildPrisma({ currentScores: [] }));
    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('skipped');
    expect(mockedCreateRich).not.toHaveBeenCalled();
  });

  it('skip si pas d’email commercial assigné à la tâche', async () => {
    const result = await processExhibitorSfTaskLifecycle(
      buildDeps(buildPrisma()),
      {
        ...exhibitor,
        salesRepEmail: null,
        opportunityOwnerEmail: null,
        salesperson: null,
        secondarySalesperson: null,
      },
      {},
    );
    expect(result.action).toBe('skipped');
  });

  it('route la tâche vers le référent Comexposium sur compte régie', async () => {
    mockedCreateRich.mockResolvedValue({
      taskId: '00TNEW',
      ownerId: '005BET',
      whatId: '',
      descriptionHtml: '',
      descriptionPlainText: '',
      catalogueVasUrl: null,
      productCount: 1,
      exhibitorId: 'ex-1',
      dryRun: false,
    });
    const deps = buildDeps(buildPrisma());
    const agencyExhibitor = {
      ...exhibitor,
      opportunityOwnerEmail: 'sahwang@promosalons.co.kr',
      salesRepEmail: 'sahwang@promosalons.co.kr',
      salesperson: { email: 'bettina.lancereau@comexposium.com' },
      secondarySalesperson: { email: 'bettina.lancereau@comexposium.com' },
    };
    await processExhibitorSfTaskLifecycle(deps, agencyExhibitor, {});
    expect(mockedCreateRich).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        salesRepEmail: 'bettina.lancereau@comexposium.com',
      }),
    );
  });

  it('skip si tâche existante et statut VAS terminal (Refus)', async () => {
    const deps = buildDeps(
      buildPrisma({
        tache: {
          id: 'local-1',
          exhibitorId: 'ex-1',
          sfTaskId: '00TOLD',
          status: 'Refus',
          firstProductScoreGenerationId: latestGenId,
          lastProductScoreGenerationId: latestGenId,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      }),
    );
    deps.salesforce.getTask = () =>
      Promise.resolve({
        Id: '00TOLD',
        Status: 'Completed',
        Statut_VAS__c: 'Refus',
      });

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('skipped');
    expect(result.reason).toContain('statut VAS');
  });

  it('rafraîchit les champs VAS (sans Description) si un champ VAS écrit a changé', async () => {
    const prisma = buildPrisma({
      tache: {
        id: 'local-1',
        exhibitorId: 'ex-1',
        sfTaskId: '00TOLD',
        status: SF_TASK_STATUT_VAS_DEFAULT,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        lastVasScore: 3,
        lastVasPotentiel: new Prisma.Decimal('1000.0000'),
        lastVasCaY: new Prisma.Decimal('100.0000'),
        lastVasCaYMinus1: new Prisma.Decimal('500.0000'),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    mockExhibitorPrio(prisma, 4);
    const deps = buildDeps(prisma);
    const updateTask = deps.salesforce.updateTask as jest.MockedFunction<
      typeof deps.salesforce.updateTask
    >;

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('updated');
    expect(updateTask).toHaveBeenCalledWith(
      '00TOLD',
      expect.objectContaining({
        Score__c: 5,
        Potentiel_VAS__c: 5000,
        CA_VAS_Y__c: 500,
        CA_VAS_Y_1__c: 2000,
      }),
    );
    expect(prisma.tacheSF.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastVasScore: 5,
          lastProductScoreGenerationId: latestGenId,
        }) as Partial<Prisma.TacheSFUpdateInput>,
      }),
    );
    expect(updateTask.mock.calls[0][1]).not.toHaveProperty('Description');
    expect(updateTask.mock.calls[0][1]).not.toHaveProperty('Statut_VAS__c');
    expect(updateTask.mock.calls[0][1]).not.toHaveProperty(
      'Panier_VAS_en_cours__c',
    );
  });

  it('reste unchanged si les champs VAS écrits sont identiques même si les scores produits diffèrent', async () => {
    const prisma = buildPrisma({
      tache: {
        id: 'local-1',
        exhibitorId: 'ex-1',
        sfTaskId: '00TOLD',
        status: SF_TASK_STATUT_VAS_DEFAULT,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        lastVasScore: 5,
        lastVasPotentiel: new Prisma.Decimal('5000.0000'),
        lastVasCaY: new Prisma.Decimal('500.0000'),
        lastVasCaYMinus1: new Prisma.Decimal('2000.0000'),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      currentScores: [
        { productId: 'p1', score: 99 },
        { productId: 'p3', score: 1 },
      ],
    });
    mockExhibitorPrio(prisma, 4);
    const deps = buildDeps(prisma);
    const updateTask = deps.salesforce.updateTask as jest.Mock;

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('unchanged');
    expect(updateTask).not.toHaveBeenCalled();
  });

  it('backfill : met à jour une tâche legacy sans lastVas* persistés', async () => {
    const prisma = buildPrisma({
      tache: {
        id: 'local-1',
        exhibitorId: 'ex-1',
        sfTaskId: '00TOLD',
        status: SF_TASK_STATUT_VAS_DEFAULT,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    mockExhibitorPrio(prisma, 4);
    const deps = buildDeps(prisma);
    const updateTask = deps.salesforce.updateTask as jest.Mock;

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('updated');
    expect(updateTask).toHaveBeenCalled();
    expect(prisma.tacheSF.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastVasScore: 5,
        }) as Partial<Prisma.TacheSFUpdateInput>,
      }),
    );
  });

  it('synchronise Exhibitor.sfStatus et TacheSF.status depuis Statut_VAS__c', async () => {
    const prisma = buildPrisma({
      tache: {
        id: 'local-1',
        exhibitorId: 'ex-1',
        sfTaskId: '00TOLD',
        status: SF_TASK_STATUT_VAS_DEFAULT,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    const deps = buildDeps(prisma);
    deps.salesforce.getTask = () =>
      Promise.resolve({
        Id: '00TOLD',
        Status: SF_TASK_STATUS_EDITABLE,
        Statut_VAS__c: 'Intérêt',
      });

    await processExhibitorSfTaskLifecycle(deps, exhibitor, {});

    expect(prisma.tacheSF.update).toHaveBeenCalledWith({
      where: { id: 'local-1' },
      data: { status: 'Intérêt' },
    });
    expect(prisma.exhibitor.update).toHaveBeenCalledWith({
      where: { id: 'ex-1' },
      data: { sfStatus: 'INTEREST' },
    });
  });

  it('dryRun persiste une TacheSF avec id 00TDRYRUN_', async () => {
    const prisma = buildPrisma();
    const deps = buildDeps(prisma);
    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {
      dryRun: true,
    });
    expect(result.action).toBe('created');
    expect(result.sfTaskId).toMatch(
      new RegExp(`^${DRY_RUN_SF_TASK_ID_PREFIX}`),
    );
    expect(result.status).toBe(SF_TASK_STATUS_DRY_RUN);
    expect(prisma.tacheSF.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sfTaskId: result.sfTaskId,
          status: SF_TASK_STATUS_DRY_RUN,
        }) as Partial<Prisma.TacheSFCreateInput>,
      }),
    );
    expect(mockedCreateRich).not.toHaveBeenCalled();
    expect(deps.salesforce.updateTask).not.toHaveBeenCalled();
  });

  it('dryRun met à jour lastProductScoreGenerationId sans appeler Salesforce', async () => {
    const dryId = `${DRY_RUN_SF_TASK_ID_PREFIX}test`;
    const prisma = buildPrisma({
      tache: {
        id: 'local-dry',
        exhibitorId: 'ex-1',
        sfTaskId: dryId,
        status: SF_TASK_STATUS_DRY_RUN,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    mockExhibitorPrio(prisma, 4);
    const deps = buildDeps(prisma);
    const updateTask = deps.salesforce.updateTask as jest.Mock;

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {
      dryRun: true,
    });
    expect(result.action).toBe('updated');
    expect(result.sfTaskId).toBe(dryId);
    expect(updateTask).not.toHaveBeenCalled();
    expect(prisma.tacheSF.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastProductScoreGenerationId: latestGenId,
          lastVasScore: 5,
        }) as Partial<Prisma.TacheSFUpdateInput>,
      }),
    );
  });

  it('remplace un id dry-run par une vraie Task Salesforce', async () => {
    const dryId = `${DRY_RUN_SF_TASK_ID_PREFIX}promote`;
    const prisma = buildPrisma({
      tache: {
        id: 'local-dry',
        exhibitorId: 'ex-1',
        sfTaskId: dryId,
        status: SF_TASK_STATUS_DRY_RUN,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    const deps = buildDeps(prisma);
    mockedCreateRich.mockResolvedValue({
      taskId: '00TREAL',
      ownerId: '005',
      whatId: '001',
      descriptionHtml: '',
      descriptionPlainText: 'desc',
      catalogueVasUrl: null,
      productCount: 1,
      exhibitorId: 'ex-1',
      dryRun: false,
    });

    deps.salesforce.getTask = () =>
      Promise.resolve({
        Id: '00TREAL',
        Status: SF_TASK_STATUS_EDITABLE,
        Statut_VAS__c: SF_TASK_STATUT_VAS_DEFAULT,
      });

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {
      dryRun: false,
    });
    expect(result.action).toBe('updated');
    expect(result.sfTaskId).toBe('00TREAL');
    expect(prisma.tacheSF.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          sfTaskId: '00TREAL',
          status: SF_TASK_STATUT_VAS_DEFAULT,
        }) as Partial<Prisma.TacheSFUpdateInput>,
      }),
    );
  });

  it('tolère un getTask en échec : conserve le statut local et n’interrompt pas', async () => {
    const prisma = buildPrisma({
      tache: {
        id: 'local-1',
        exhibitorId: 'ex-1',
        sfTaskId: '00TOLD',
        status: SF_TASK_STATUS_EDITABLE,
        firstProductScoreGenerationId: latestGenId,
        lastProductScoreGenerationId: latestGenId,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    const deps = buildDeps(prisma);
    deps.salesforce.getTask = () => Promise.reject(new Error('404 NOT_FOUND'));
    const updateTask = deps.salesforce.updateTask as jest.Mock;

    const result = await processExhibitorSfTaskLifecycle(deps, exhibitor, {});
    expect(result.action).toBe('updated');
    expect(result.status).toBe(SF_TASK_STATUS_EDITABLE);
    expect(updateTask).toHaveBeenCalled();
  });
});

describe('updateSFTasksLifecycle', () => {
  beforeEach(() => {
    mockedCreateRich.mockReset();
    mockedCreateRich.mockResolvedValue({
      taskId: '00TNEW',
      ownerId: '005',
      whatId: '001',
      descriptionHtml: '',
      descriptionPlainText: '',
      catalogueVasUrl: null,
      productCount: 1,
      exhibitorId: 'ex-1',
      dryRun: false,
    });
  });

  it('filtre par nom d’exposant quand renseigné', async () => {
    const exhibitor = mockExhibitor({
      fidelity: 'NEW',
      salesRepName: null,
    });

    const exhibitorRow = {
      ...exhibitor,
      salesperson: null,
      secondarySalesperson: null,
    };

    const prisma = {
      tacheSF: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
      },
      productScoreGeneration: {
        findFirst: jest.fn().mockResolvedValue({ id: 'g1' }),
      },
      exhibitorProductScore: {
        findMany: jest.fn().mockResolvedValue([{ productId: 'p1', score: 2 }]),
      },
      exhibitor: {
        findMany: jest.fn().mockResolvedValue([exhibitorRow]),
      },
      exhibitorPrio: { findMany: jest.fn().mockResolvedValue([]) },
    };

    mockedCreateRich.mockResolvedValue({
      taskId: null,
      ownerId: '005',
      whatId: '001',
      descriptionHtml: '',
      descriptionPlainText: '',
      catalogueVasUrl: null,
      productCount: 0,
      exhibitorId: 'ex-1',
      dryRun: true,
    });

    const result = await updateSFTasksLifecycle(
      {
        prisma: prisma as unknown as SfTasksLifecycleDeps['prisma'],
        exhibitors: { findByCompanyName: jest.fn() },
        scored: {
          listAllForExhibitor: () =>
            Promise.resolve({ maxScore: 0, edges: [] }),
        },
        datalake: {
          getSalesforceUserIdByEmail: () => Promise.resolve('005'),
          getSalesforceAccountIdByCompanyName: () => Promise.resolve('001'),
          getSalesforceOpportunityIdByCompanyName: () => Promise.resolve('006'),
        },
        salesforce: {
          getTask: () =>
            Promise.resolve({ Id: '00T', Status: SF_TASK_STATUS_EDITABLE }),
          updateTask: () => Promise.resolve({ success: true }),
        },
      },
      { exhibitorCompanyName: 'ACME', dryRun: true },
    );

    expect(prisma.exhibitor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          companyName: 'ACME',
          sessionId: TEST_SESSION_ID,
          deleted: false,
        },
      }),
    );
    expect(result.exhibitorCount).toBe(1);
    expect(result.dryRun).toBe(true);
  });

  it('isole une erreur exposant en « skipped » sans faire échouer le run', async () => {
    const exhibitor = mockExhibitor({
      id: 'ex-err',
      companyName: 'BOOM',
      fidelity: 'NEW',
      salesRepName: null,
    });

    const prisma = {
      tacheSF: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
      },
      productScoreGeneration: {
        findFirst: jest.fn().mockResolvedValue({ id: 'g1' }),
      },
      exhibitorProductScore: {
        findMany: jest
          .fn()
          .mockImplementation(
            ({ where }: { where: { productScoreGenerationId?: string } }) =>
              Promise.resolve(
                where.productScoreGenerationId === 'g1'
                  ? [{ exhibitorId: 'ex-err', productId: 'p1', score: 20 }]
                  : [{ exhibitorId: 'ex-err', productId: 'p1', score: 10 }],
              ),
          ),
      },
      exhibitor: {
        findMany: jest.fn().mockResolvedValue([
          {
            ...exhibitor,
            salesperson: null,
            secondarySalesperson: null,
          },
        ]),
      },
      exhibitorPrio: { findMany: jest.fn().mockResolvedValue([]) },
    };

    // Reco changée + pas de TacheSF → branche création → createRich rejette.
    mockedCreateRich.mockRejectedValue(new Error('Salesforce indisponible'));

    const result = await updateSFTasksLifecycle(
      {
        prisma: prisma as unknown as SfTasksLifecycleDeps['prisma'],
        exhibitors: {
          findByCompanyName: jest.fn().mockResolvedValue(exhibitor),
        },
        scored: {
          listAllForExhibitor: () =>
            Promise.resolve({ maxScore: 0, edges: [] }),
        },
        datalake: {
          getSalesforceUserIdByEmail: () => Promise.resolve('005'),
          getSalesforceAccountIdByCompanyName: () => Promise.resolve('001'),
          getSalesforceOpportunityIdByCompanyName: () => Promise.resolve('006'),
        },
        salesforce: {
          getTask: () =>
            Promise.resolve({ Id: '00T', Status: SF_TASK_STATUS_EDITABLE }),
          updateTask: () => Promise.resolve({ success: true }),
        },
      },
      { exhibitorCompanyName: 'BOOM', dryRun: false },
    );

    expect(result.exhibitorCount).toBe(1);
    expect(result.summary.skipped).toBe(1);
    expect(result.exhibitors[0].action).toBe('skipped');
    expect(result.exhibitors[0].reason).toContain('Erreur');
  });
});
