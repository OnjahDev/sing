import { exhibitorInSalespersonPortfolio } from './exhibitor-sales-portfolio';

describe('exhibitorInSalespersonPortfolio', () => {
  it('accepte principal ou secondaire', () => {
    expect(
      exhibitorInSalespersonPortfolio(
        { salespersonId: 'sp-a', secondarySalespersonId: null },
        'sp-a',
      ),
    ).toBe(true);
    expect(
      exhibitorInSalespersonPortfolio(
        { salespersonId: 'sp-a', secondarySalespersonId: 'sp-b' },
        'sp-b',
      ),
    ).toBe(true);
    expect(
      exhibitorInSalespersonPortfolio(
        { salespersonId: 'sp-a', secondarySalespersonId: 'sp-b' },
        'sp-c',
      ),
    ).toBe(false);
  });
});
