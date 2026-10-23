import {
  dedupePredictionsForLake,
  MarketingCodePredictionService,
} from './marketing-code-prediction.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('dedupePredictionsForLake', () => {
  it('garde une seule entrée par produit, sans tenir compte de la casse ni des espaces de fin (#19)', () => {
    const result = dedupePredictionsForLake([
      { productName: '4 faces', marketingCode: 'VCPPP01' },
      { productName: '4 FACES', marketingCode: 'VOBGV06' },
      { productName: '4 Faces ', marketingCode: 'VCPPP01' },
      { productName: 'Kakémono', marketingCode: 'VSPESAT' },
    ]);

    expect(result).toEqual([
      { productName: '4 faces', marketingCode: 'VCPPP01' },
      { productName: 'Kakémono', marketingCode: 'VSPESAT' },
    ]);
  });

  it('départage une égalité de votes par ordre alphabétique du code', () => {
    const result = dedupePredictionsForLake([
      { productName: '4ème de Couverture', marketingCode: 'VOBGV06' },
      { productName: '4ème de couverture', marketingCode: 'VCPPP01' },
    ]);

    expect(result).toEqual([
      { productName: '4ème de Couverture', marketingCode: 'VCPPP01' },
    ]);
  });

  it('distingue les accents, comme la collation du lake', () => {
    const result = dedupePredictionsForLake([
      { productName: 'Kakemono', marketingCode: 'A' },
      { productName: 'Kakémono', marketingCode: 'B' },
    ]);

    expect(result).toHaveLength(2);
  });
});

describe('MarketingCodePredictionService', () => {
  it('envoie au lake les prédictions dédoublonnées', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { productName: 'Badges exposants', marketingCode: 'EVPBA02' },
      { productName: 'Badges Exposants', marketingCode: 'EVPBA02' },
    ]);
    const prisma = {
      marketingCodePrediction: { findMany },
    } as unknown as PrismaService;

    const svc = new MarketingCodePredictionService(prisma);
    const json = await svc.loadPredictionsJson();

    expect(JSON.parse(json)).toEqual([
      { productName: 'Badges exposants', marketingCode: 'EVPBA02' },
    ]);
  });

  it('sérialise les prédictions en JSON pour OPENJSON', async () => {
    const findMany = jest
      .fn()
      .mockResolvedValue([
        { productName: 'Kakémono', marketingCode: 'VSPESAT' },
      ]);
    const prisma = {
      marketingCodePrediction: { findMany },
    } as unknown as PrismaService;

    const svc = new MarketingCodePredictionService(prisma);
    const json = await svc.loadPredictionsJson();

    expect(JSON.parse(json)).toEqual([
      { productName: 'Kakémono', marketingCode: 'VSPESAT' },
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('met en cache le JSON pendant 5 minutes', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      marketingCodePrediction: { findMany },
    } as unknown as PrismaService;

    const svc = new MarketingCodePredictionService(prisma);
    await svc.loadPredictionsJson();
    await svc.loadPredictionsJson();

    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('recharge après clearCache', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      marketingCodePrediction: { findMany },
    } as unknown as PrismaService;

    const svc = new MarketingCodePredictionService(prisma);
    await svc.loadPredictionsJson();
    svc.clearCache();
    await svc.loadPredictionsJson();

    expect(findMany).toHaveBeenCalledTimes(2);
  });
});
