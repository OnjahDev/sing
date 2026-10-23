import {
  ageInDays,
  isWithinRecency,
  DEFAULT_MAX_AGE_DAYS,
} from './article-recency.util';

const NOW = new Date('2026-06-12T12:00:00.000Z');

describe('ageInDays', () => {
  it('calcule l’âge en jours par rapport à la référence', () => {
    expect(ageInDays('2026-06-02T12:00:00.000Z', NOW)).toBeCloseTo(10, 5);
  });

  it('retourne un âge négatif pour une date future', () => {
    expect(ageInDays('2026-06-22T12:00:00.000Z', NOW)).toBeCloseTo(-10, 5);
  });

  it('retourne null pour une date non parsable', () => {
    expect(ageInDays('pas une date', NOW)).toBeNull();
  });
});

describe('isWithinRecency', () => {
  it('accepte un article récent (< 365 jours)', () => {
    expect(isWithinRecency('2026-01-15T00:00:00.000Z', NOW)).toBe(true);
  });

  it('rejette un article de plus d’un an (cas « trop vieux »)', () => {
    expect(isWithinRecency('2025-01-01T00:00:00.000Z', NOW)).toBe(false);
  });

  it('accepte la limite exacte à 365 jours', () => {
    const justUnder = new Date(NOW.getTime() - DEFAULT_MAX_AGE_DAYS * 86400000);
    expect(isWithinRecency(justUnder.toISOString(), NOW)).toBe(true);
  });

  it('rejette une date franchement dans le futur (date douteuse)', () => {
    expect(isWithinRecency('2026-12-01T00:00:00.000Z', NOW)).toBe(false);
  });

  it('tolère un léger dépassement futur (fuseau horaire)', () => {
    const slightlyFuture = new Date(NOW.getTime() + 6 * 3600000);
    expect(isWithinRecency(slightlyFuture.toISOString(), NOW)).toBe(true);
  });

  it('respecte une fenêtre personnalisée', () => {
    expect(isWithinRecency('2026-04-01T00:00:00.000Z', NOW, 30)).toBe(false);
    expect(isWithinRecency('2026-06-01T00:00:00.000Z', NOW, 30)).toBe(true);
  });

  it('rejette une date non parsable', () => {
    expect(isWithinRecency('n/a', NOW)).toBe(false);
  });
});
