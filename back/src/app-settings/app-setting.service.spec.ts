import { BadRequestException } from '@nestjs/common';
import { AppSettingService } from './app-setting.service';
import type { PrismaService } from '../prisma/prisma.service';

/** PrismaService minimal : store clé/valeur en mémoire pour la table `setting`. */
function makePrisma(initial: Record<string, string> = {}): PrismaService {
  const store = new Map(Object.entries(initial));
  return {
    setting: {
      findUnique: ({ where: { key } }: { where: { key: string } }) =>
        Promise.resolve(
          store.has(key) ? { key, value: store.get(key)! } : null,
        ),
      upsert: ({
        where: { key },
        create,
        update,
      }: {
        where: { key: string };
        create: { key: string; value: string };
        update: { value: string };
      }) => {
        store.set(key, store.has(key) ? update.value : create.value);
        return Promise.resolve({ key, value: store.get(key)! });
      },
    },
  } as unknown as PrismaService;
}

describe('AppSettingService — réglages LLM dynamiques', () => {
  const originalEnvModel = process.env.MISTRAL_MODEL;
  afterEach(() => {
    process.env.MISTRAL_MODEL = originalEnvModel;
  });

  it('retombe sur les défauts quand les clés ne sont pas seedées (env vide → SMALL)', async () => {
    delete process.env.MISTRAL_MODEL;
    const service = new AppSettingService(makePrisma());
    expect(await service.getModelTier()).toBe('SMALL');
    expect(await service.getModelTemperature()).toBeNull();
    expect(await service.getSearchTemperature()).toBe(0.2);
  });

  it('dérive le palier par défaut de MISTRAL_MODEL quand non seedé', async () => {
    process.env.MISTRAL_MODEL = 'mistral-large-latest';
    const service = new AppSettingService(makePrisma());
    expect(await service.getModelTier()).toBe('LARGE');

    process.env.MISTRAL_MODEL = 'mistral-medium-latest';
    expect(await service.getModelTier()).toBe('MEDIUM');
  });

  it('un palier explicitement seedé prime sur le défaut env', async () => {
    process.env.MISTRAL_MODEL = 'mistral-large-latest';
    const service = new AppSettingService(makePrisma({ modelTier: 'SMALL' }));
    expect(await service.getModelTier()).toBe('SMALL');
  });

  it('traite la sentinelle vide comme « température non définie »', async () => {
    const service = new AppSettingService(makePrisma({ modelTemperature: '' }));
    expect(await service.getModelTemperature()).toBeNull();
  });

  it('persiste et relit les valeurs (température modèle null → non définie)', async () => {
    const prisma = makePrisma();
    const service = new AppSettingService(prisma);
    await service.setLlmModelSettings({
      modelTier: 'LARGE',
      modelTemperature: null,
      searchTemperature: 0.4,
    });
    expect(await service.getModelTier()).toBe('LARGE');
    expect(await service.getModelTemperature()).toBeNull();
    expect(await service.getSearchTemperature()).toBe(0.4);

    await service.setLlmModelSettings({
      modelTier: 'MEDIUM',
      modelTemperature: 0.9,
      searchTemperature: 0.1,
    });
    expect(await service.getModelTemperature()).toBe(0.9);
  });

  it('rejette une température hors bornes [0, 1.5]', async () => {
    const service = new AppSettingService(makePrisma());
    await expect(
      service.setLlmModelSettings({
        modelTier: 'SMALL',
        modelTemperature: 2,
        searchTemperature: 0.2,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.setLlmModelSettings({
        modelTier: 'SMALL',
        modelTemperature: null,
        searchTemperature: -0.1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette un palier de modèle invalide', async () => {
    const service = new AppSettingService(makePrisma());
    await expect(
      service.setLlmModelSettings({
        modelTier: 'HUGE' as never,
        modelTemperature: null,
        searchTemperature: 0.2,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
