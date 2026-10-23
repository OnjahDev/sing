import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readRecoRows } from './product-group-seed';

describe('readRecoRows', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reco-rows-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('agrège par nom_groupe sans filtrage hardcodé', () => {
    const csvPath = path.join(tmpDir, 'recommendations.csv');
    fs.writeFileSync(
      csvPath,
      [
        'nom_groupe,produit_code_kli,sous_famille,sous_sous_famille',
        'Guide de visite,PUBEDIT_004,Visibilité,Catalogues et guides',
        'Guide de visite,PUBEDIT_005,Visibilité,Catalogues et guides',
        'Story réseaux sociaux,PUBWEB_019,Visibilité,Campagnes Digitales de Contenu',
        'Evénement,PRODSPEC_001,Expérience,Organisation d’évènements',
      ].join('\n'),
      'utf-8',
    );

    const rows = readRecoRows(csvPath);
    const byGroup = new Map<string, string[]>();
    for (const row of rows) {
      const list = byGroup.get(row.nom_groupe) ?? [];
      list.push(row.produit_code_kli);
      byGroup.set(row.nom_groupe, list);
    }

    expect(byGroup.get('Guide de visite')).toEqual([
      'PUBEDIT_004',
      'PUBEDIT_005',
    ]);
    expect(byGroup.get('Story réseaux sociaux')).toEqual(['PUBWEB_019']);
    expect(byGroup.get('Evénement')).toEqual(['PRODSPEC_001']);
    expect(rows).toHaveLength(4);
  });

  it('ignore les lignes sans nom_groupe ou code produit', () => {
    const csvPath = path.join(tmpDir, 'recommendations.csv');
    fs.writeFileSync(
      csvPath,
      [
        'nom_groupe,produit_code_kli',
        ',PUBWEB_019',
        'Groupe seul,',
        'Valide,PUBWEB_020',
      ].join('\n'),
      'utf-8',
    );

    expect(readRecoRows(csvPath)).toEqual([
      {
        nom_groupe: 'Valide',
        produit_code_kli: 'PUBWEB_020',
        sous_famille: '',
        sous_sous_famille: '',
      },
    ]);
  });
});
