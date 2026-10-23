import { parseLlmJson, extractFirstJsonValue } from './parse-llm-json.util';

describe('parseLlmJson', () => {
  it('parse un JSON direct et propre', () => {
    expect(parseLlmJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('parse un JSON enrobé dans des fences ```json', () => {
    const raw = '```json\n{"schemaVersion":1,"brief2":"x"}\n```';
    expect(parseLlmJson(raw)).toEqual({ schemaVersion: 1, brief2: 'x' });
  });

  it('ne garde que le premier objet quand la sortie est répétée (boucle LLM)', () => {
    const block = '{"v":1}';
    const raw = '```json' + `${block}` + '``````json' + `${block}`;
    expect(parseLlmJson(raw)).toEqual({ v: 1 });
  });

  it('ignore le préambule et le bruit de fin', () => {
    const raw = 'Voici la réponse : {"ok":true} — fin.';
    expect(parseLlmJson(raw)).toEqual({ ok: true });
  });

  it('gère les accolades à l’intérieur des chaînes', () => {
    const raw = '```json\n{"brief2":"a } b { c"}\n```';
    expect(parseLlmJson(raw)).toEqual({ brief2: 'a } b { c' });
  });

  it('gère les objets imbriqués', () => {
    expect(parseLlmJson('prefix {"a":{"b":[1,2]}} suffix')).toEqual({
      a: { b: [1, 2] },
    });
  });

  it('lève une erreur si aucun JSON exploitable', () => {
    expect(() => parseLlmJson('pas de json ici')).toThrow();
  });
});

describe('extractFirstJsonValue', () => {
  it('retourne null sans accolade ni crochet', () => {
    expect(extractFirstJsonValue('rien')).toBeNull();
  });

  it('extrait un tableau équilibré', () => {
    expect(extractFirstJsonValue('x [1,2,3] y')).toBe('[1,2,3]');
  });
});
