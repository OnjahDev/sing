import { Prisma } from '@prisma/client';
import {
  areVasNumericFieldsEqual,
  buildTacheSfVasColumns,
  buildVasNumericFieldsFromExhibitorPrio,
  haveVasNumericFieldsChanged,
  readVasNumericFieldsFromTache,
} from './salesforce-task-vas-fields';

describe('areVasNumericFieldsEqual', () => {
  it('retourne true pour des champs identiques', () => {
    const fields = {
      score: 5,
      potentielVas: 5000,
      caVasY: 500,
      caVasYMinus1: 2000,
    };
    expect(areVasNumericFieldsEqual(fields, { ...fields })).toBe(true);
  });

  it('retourne false si le score diffère', () => {
    expect(areVasNumericFieldsEqual({ score: 5 }, { score: 6 })).toBe(false);
  });

  it('retourne true si les deux côtés ont un champ absent', () => {
    expect(areVasNumericFieldsEqual({}, {})).toBe(true);
  });
});

describe('haveVasNumericFieldsChanged', () => {
  const baseTache = {
    id: 't1',
    exhibitorId: 'ex-1',
    sfTaskId: '00T1',
    status: 'Non contacté',
    firstProductScoreGenerationId: 'g1',
    lastProductScoreGenerationId: 'g1',
    createdAt: new Date(),
    updatedAt: new Date(),
    lastVasScore: null,
    lastVasPotentiel: null,
    lastVasCaY: null,
    lastVasCaYMinus1: null,
  };

  it('retourne true pour une tâche legacy sans valeurs persistées', () => {
    expect(
      haveVasNumericFieldsChanged({ score: 5, potentielVas: 1 }, baseTache),
    ).toBe(true);
  });

  it('retourne false si les valeurs courantes correspondent aux persistées', () => {
    const tache = {
      ...baseTache,
      lastVasScore: 5,
      lastVasPotentiel: new Prisma.Decimal('5000.0000'),
      lastVasCaY: new Prisma.Decimal('500.0000'),
      lastVasCaYMinus1: new Prisma.Decimal('2000.0000'),
    };
    expect(
      haveVasNumericFieldsChanged(
        {
          score: 5,
          potentielVas: 5000,
          caVasY: 500,
          caVasYMinus1: 2000,
        },
        tache,
      ),
    ).toBe(false);
  });
});

describe('buildTacheSfVasColumns', () => {
  it('mappe les champs numériques vers les colonnes Prisma', () => {
    const cols = buildTacheSfVasColumns({
      score: 5,
      potentielVas: 5000,
      caVasY: 500,
      caVasYMinus1: 2000,
    });
    expect(cols.lastVasScore).toBe(5);
    expect(cols.lastVasPotentiel?.toNumber()).toBe(5000);
    expect(
      readVasNumericFieldsFromTache({
        lastVasScore: cols.lastVasScore,
        lastVasPotentiel: cols.lastVasPotentiel,
        lastVasCaY: cols.lastVasCaY,
        lastVasCaYMinus1: cols.lastVasCaYMinus1,
      } as Parameters<typeof readVasNumericFieldsFromTache>[0]),
    ).toEqual({
      score: 5,
      potentielVas: 5000,
      caVasY: 500,
      caVasYMinus1: 2000,
    });
  });
});

describe('buildVasNumericFieldsFromExhibitorPrio', () => {
  it('calcule Score__c = rank + 1', () => {
    expect(
      buildVasNumericFieldsFromExhibitorPrio({
        rank: 4,
        potentielVas: { toNumber: () => 100 },
        caVas: { toNumber: () => 10 },
        caVasPrec: { toNumber: () => 20 },
      } as never),
    ).toEqual({
      score: 5,
      potentielVas: 100,
      caVasY: 10,
      caVasYMinus1: 20,
    });
  });
});
