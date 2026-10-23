import {
  assertSalesforceWriteAllowed,
  SalesforceDryRunWriteError,
} from './sf-write-guard';

describe('assertSalesforceWriteAllowed', () => {
  const original = process.env.SF_TASK_SYNC_DRY_RUN;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.SF_TASK_SYNC_DRY_RUN;
    } else {
      process.env.SF_TASK_SYNC_DRY_RUN = original;
    }
  });

  it('laisse passer hors dry-run (comportement prod)', () => {
    delete process.env.SF_TASK_SYNC_DRY_RUN;
    expect(() => assertSalesforceWriteAllowed('création Task')).not.toThrow();
  });

  it('refuse toute écriture en dry-run', () => {
    process.env.SF_TASK_SYNC_DRY_RUN = 'true';
    expect(() => assertSalesforceWriteAllowed('suppression Task')).toThrow(
      SalesforceDryRunWriteError,
    );
  });

  it('nomme l’opération refusée, pour retrouver le chemin fautif', () => {
    process.env.SF_TASK_SYNC_DRY_RUN = 'true';
    expect(() => assertSalesforceWriteAllowed('mise à jour Task')).toThrow(
      /mise à jour Task/,
    );
  });
});
