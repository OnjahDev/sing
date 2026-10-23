import { Prisma } from '@prisma/client';
import { computeSurfaceDelta } from './exhibitor-prio.helpers';

describe('computeSurfaceDelta', () => {
  it('soustrait surface précédente de la surface courante', () => {
    const delta = computeSurfaceDelta(
      new Prisma.Decimal('100'),
      new Prisma.Decimal('80'),
    );
    expect(delta.toString()).toBe('20');
  });

  it('accepte zéro pour surfaces vides (import)', () => {
    const delta = computeSurfaceDelta(
      new Prisma.Decimal('0'),
      new Prisma.Decimal('0'),
    );
    expect(delta.toString()).toBe('0');
  });

  it('gère une baisse de surface (delta négatif)', () => {
    const delta = computeSurfaceDelta(
      new Prisma.Decimal('50'),
      new Prisma.Decimal('75.5'),
    );
    expect(delta.toString()).toBe('-25.5');
  });
});
