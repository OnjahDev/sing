import { createRichSalesforceTask } from './create-rich-salesforce-task';
import type { Exhibitor } from '@prisma/client';

const TEST_SESSION_ID = 'silmo-paris-2026';

function mockExhibitor(): Exhibitor {
  return {
    id: 'C00106700',
    sessionId: TEST_SESSION_ID,
    sfAccountId: 'C00106700',
    companyName: 'ACME',
    fidelity: 'ULTRA_LOYAL',
    salespersonId: null,
    secondarySalespersonId: null,
    salesRepEmail: 'rep@example.com',
    salesRepName: 'Rep',
    opportunityOwnerEmail: null,
    opportunityOwnerName: null,
    opportunityOwnerSfUserId: null,
    sfOpportunityId: '006FROMDB',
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
  };
}

function mockScoredProduct() {
  return {
    id: 'prod1',
    sessionId: TEST_SESSION_ID,
    code: 'X',
    klipsoProduitId: null,
    nameFr: 'Echantillonnage',
    nameEn: 'Sampling',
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

describe('createRichSalesforceTask', () => {
  const exhibitor = mockExhibitor();

  it('construit la description HTML sans appeler Salesforce en dry-run', async () => {
    const result = await createRichSalesforceTask(
      {
        exhibitors: {
          findByCompanyName: () => Promise.resolve(exhibitor),
        },
        scored: {
          listAllForExhibitor: () =>
            Promise.resolve({
              maxScore: 22,
              edges: [
                {
                  cursor: 'c1',
                  score: 22,
                  codeMarketingEnriched: 'X',
                  frequency: 1,
                  recency: 2,
                  logic: 'achat_historique',
                  sousFamille: null,
                  sousSousFamille: null,
                  product: mockScoredProduct(),
                },
              ],
            }),
        },
        datalake: {
          getSalesforceUserIdByEmail: () => Promise.resolve('005XXXXXXXXXXXX'),
          getSalesforceAccountIdByCompanyName: () =>
            Promise.resolve('001XXXXXXXXXXXX'),
          getSalesforceOpportunityIdByCompanyName: () =>
            Promise.resolve('006XXXXXXXXXXXX'),
        },
        loadExhibitorPrio: () => Promise.resolve(null),
      },
      {
        exhibitorCompanyName: 'ACME',
        salesRepEmail: 'rep@example.com',
        dryRun: true,
        locale: 'en',
      },
    );

    expect(result.dryRun).toBe(true);
    expect(result.taskId).toBeNull();
    expect(result.descriptionHtml).toContain('Sampling');
    expect(result.descriptionPlainText).toContain('Sampling');
  });
});
