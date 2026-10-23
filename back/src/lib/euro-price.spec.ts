import { parseEuroPrice } from './euro-price';

describe('parseEuroPrice', () => {
  it('zéro et chaînes vides', () => {
    expect(parseEuroPrice('0')).toBe(0);
    expect(parseEuroPrice('')).toBe(0);
    expect(parseEuroPrice(null)).toBe(0);
    expect(parseEuroPrice(undefined)).toBe(0);
    expect(parseEuroPrice('   ')).toBe(0);
    expect(parseEuroPrice('0,00')).toBe(0);
    expect(parseEuroPrice('0.00')).toBe(0);
  });

  it('format anglo (virgule = milliers, point = décimal)', () => {
    expect(parseEuroPrice('70.00 €')).toBe(70);
    expect(parseEuroPrice('7,500.00 €')).toBe(7500);
    expect(parseEuroPrice('1,234,567.89')).toBe(1234567.89);
  });

  it('format français (virgule = décimal, espaces/points = milliers)', () => {
    expect(parseEuroPrice('70,00 €')).toBe(70);
    expect(parseEuroPrice('7 500,00 €')).toBe(7500);
    expect(parseEuroPrice('1.234,56 €')).toBe(1234.56);
    expect(parseEuroPrice('1 234 567,89')).toBeCloseTo(1234567.89);
  });

  it('lance sur valeur non numérique', () => {
    expect(() => parseEuroPrice('abc')).toThrow(/Prix invalide/);
  });
});
