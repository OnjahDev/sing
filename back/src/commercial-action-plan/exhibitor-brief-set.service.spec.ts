import { ExhibitorBriefSetService } from './exhibitor-brief-set.service';

describe('ExhibitorBriefSetService', () => {
  const briefSetRow = {
    id: 'bs1',
    exhibitorId: 'ex1',
    locale: 'fr-FR',
    brief1: 'brief 1',
    brief2: 'brief 2',
    sourceSystemPromptId: 'sys1',
    sourceUserBrief1PromptId: 'b1',
    sourceUserBrief2PromptId: 'b2',
    generatedAt: new Date(),
    updatedAt: new Date(),
  };

  function createService(
    delegate: Partial<{
      findUnique: jest.Mock;
      upsert: jest.Mock;
    }>,
  ) {
    return new ExhibitorBriefSetService({
      exhibitorBriefSet: {
        findUnique: delegate.findUnique ?? jest.fn(),
        upsert: delegate.upsert ?? jest.fn(),
      },
    } as never);
  }

  it('findByExhibitorAndLocale retourne le set en base', async () => {
    const findUnique = jest.fn().mockResolvedValue(briefSetRow);
    const service = createService({ findUnique });

    const result = await service.findByExhibitorAndLocale('ex1', 'fr-FR');

    expect(findUnique).toHaveBeenCalledWith({
      where: { exhibitorId_locale: { exhibitorId: 'ex1', locale: 'fr-FR' } },
    });
    expect(result).toEqual(briefSetRow);
  });

  it('findReusableBrief1 retourne le set si brief1 et promptIds matchent', async () => {
    const findUnique = jest.fn().mockResolvedValue(briefSetRow);
    const service = createService({ findUnique });

    const result = await service.findReusableBrief1('ex1', 'fr-FR', {
      systemPromptId: 'sys1',
      userBrief1PromptId: 'b1',
      userBrief2PromptId: 'b2',
    });

    expect(result).toEqual(briefSetRow);
  });

  it('findReusableBrief1 retourne null si brief1 vide', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValue({ ...briefSetRow, brief1: '' });
    const service = createService({ findUnique });

    const result = await service.findReusableBrief1('ex1', 'fr-FR', {
      systemPromptId: 'sys1',
      userBrief1PromptId: 'b1',
      userBrief2PromptId: 'b2',
    });

    expect(result).toBeNull();
  });

  it('findReusableBrief2 retourne null si prompt brief2 ne matche plus', async () => {
    const findUnique = jest.fn().mockResolvedValue(briefSetRow);
    const service = createService({ findUnique });

    const result = await service.findReusableBrief2('ex1', 'fr-FR', {
      systemPromptId: 'sys1',
      userBrief1PromptId: 'b1',
      userBrief2PromptId: 'other',
    });

    expect(result).toBeNull();
  });

  it('upsert délègue au delegate Prisma', async () => {
    const findUnique = jest.fn().mockResolvedValue(null);
    const upsert = jest.fn().mockResolvedValue(briefSetRow);
    const service = createService({ findUnique, upsert });

    const result = await service.upsert({
      exhibitorId: 'ex1',
      locale: 'fr-FR',
      brief1: 'brief 1',
      sourceSystemPromptId: 'sys1',
      sourceUserBrief1PromptId: 'b1',
    });

    expect(upsert).toHaveBeenCalled();
    expect(result).toEqual(briefSetRow);
  });
});
