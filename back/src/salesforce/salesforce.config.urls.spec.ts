import { buildSalesforceTaskUrl } from './salesforce.config';

describe('buildSalesforceTaskUrl', () => {
  it('construit l’URL Lightning Task', () => {
    const url = buildSalesforceTaskUrl('00Txx0000000001', {
      SF_LIGHTNING_BASE_URL:
        'https://comexposium--staging.sandbox.lightning.force.com/',
    });
    expect(url).toBe(
      'https://comexposium--staging.sandbox.lightning.force.com/lightning/r/Task/00Txx0000000001/view',
    );
  });

  it('retourne null sans base configurée', () => {
    expect(buildSalesforceTaskUrl('00Txx', {})).toBeNull();
  });

  it('retourne null pour un id dry-run', () => {
    const url = buildSalesforceTaskUrl('00TDRYRUN_abc123', {
      SF_LIGHTNING_BASE_URL:
        'https://comexposium--staging.sandbox.lightning.force.com',
    });
    expect(url).toBeNull();
  });
});
