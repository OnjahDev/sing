import { PromptTemplateService } from './prompt-template.service';
import type { AppSettingService } from '../app-settings/app-setting.service';
import type { PromptService } from '../app-settings/prompt.service';

describe('PromptTemplateService', () => {
  const service = new PromptTemplateService(
    {} as unknown as AppSettingService,
    {} as unknown as PromptService,
  );

  it('substitutes variables and uses n.c. for missing keys', () => {
    const rendered = service.applyTemplate(
      'Exposant: {exposant.nom}\nProduits:\n{sales.produits_selectionnes}\nFidelite: {exposant.fidelite_salon}',
      {
        'exposant.nom': 'Maison Test',
        'sales.produits_selectionnes': '1. Bannière web',
      },
    );

    expect(rendered).toContain('Maison Test');
    expect(rendered).toContain('Bannière web');
    expect(rendered).toContain('n.c.');
  });

  it('returns content unchanged when no placeholders match', () => {
    const rendered = service.applyTemplate('Hello world', { foo: 'bar' });
    expect(rendered).toBe('Hello world');
  });

  it('substitutes salon identity variables (multi-salon prompts)', () => {
    const rendered = service.applyTemplate(
      'Tu es commercial {salon.nom} ({salon.nom_complet}, salon {salon.secteur}).',
      {
        'salon.nom': 'Silmo',
        'salon.nom_complet': 'Silmo Paris 2026',
        'salon.secteur': "mondial de l'optique",
      },
    );

    expect(rendered).toBe(
      "Tu es commercial Silmo (Silmo Paris 2026, salon mondial de l'optique).",
    );
  });
});

describe('PromptTemplateService.renderBrief2Editorial', () => {
  function serviceWithTemplate(content: string): PromptTemplateService {
    return new PromptTemplateService(
      {
        getActivePromptId: () => Promise.resolve(null),
      } as unknown as AppSettingService,
      {
        getDefault: () => Promise.resolve({ content }),
      } as unknown as PromptService,
    );
  }

  it('insère les articles à l’emplacement du placeholder', async () => {
    const svc = serviceWithTemplate(
      'Pour {exposant.nom} :\n{actualites_verifiees}\n-- fin --',
    );
    const out = await svc.renderBrief2Editorial(
      { 'exposant.nom': 'HOYA' },
      'BLOC_ARTICLES',
      'session-test',
    );
    expect(out).toContain('Pour HOYA :');
    expect(out).toContain('BLOC_ARTICLES');
    expect(out.indexOf('BLOC_ARTICLES')).toBeLessThan(out.indexOf('-- fin --'));
  });

  it('ajoute les articles en fin si le placeholder a été retiré (garde-fou)', async () => {
    const svc = serviceWithTemplate('Consignes sans placeholder.');
    const out = await svc.renderBrief2Editorial(
      {},
      'BLOC_ARTICLES',
      'session-test',
    );
    expect(out).toContain('Consignes sans placeholder.');
    expect(out.trimEnd().endsWith('BLOC_ARTICLES')).toBe(true);
  });
});
