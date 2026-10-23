import { createInterface } from 'node:readline/promises';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';

/**
 * Ces tests verrouillent l'hypothèse sur laquelle repose `repl.ts` : readline et
 * Ink ne peuvent pas partager stdin, seule la fermeture complète de l'interface
 * libère vraiment le clavier.
 *
 * On rejoue le modèle exact : un faux tty partagé, readline dessus, puis un
 * lecteur « à la Ink » (raw mode + listener 'readable' + `read()`), comme
 * `node_modules/ink/build/components/App.js`.
 */
function fakeTty() {
  const input = new PassThrough();
  Object.assign(input, {
    isTTY: true,
    setRawMode: () => input,
    ref: () => input,
    unref: () => input,
  });
  const output = new PassThrough();
  Object.assign(output, { isTTY: true, columns: 80, rows: 24 });
  output.resume();
  return {
    input: input as unknown as NodeJS.ReadStream,
    output: output as unknown as NodeJS.WriteStream,
  };
}

/** Laisse passer les ticks nécessaires à la propagation des événements stream. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function attachInkReader(input: NodeJS.ReadStream, received: string[]) {
  const onReadable = () => {
    let chunk: string | Buffer | null;
    while ((chunk = input.read()) !== null) received.push(chunk.toString());
  };
  input.setEncoding('utf8');
  input.addListener('readable', onReadable);
  return () => input.removeListener('readable', onReadable);
}

describe('propriété de stdin entre readline et Ink', () => {
  it('une interface seulement pausée continue de consommer les touches', async () => {
    const { input, output } = fakeTty();
    const events: string[] = [];
    const rl = createInterface({ input, output, terminal: true });
    rl.on('line', (line) => events.push(`line:${line}`));
    rl.on('close', () => events.push('close'));

    rl.pause(); // ce que faisait l'ancien repl.ts avant chaque wizard
    const inkGot: string[] = [];
    const detach = attachInkReader(input, inkGot);

    input.write('\r'); // Entrée pendant le wizard
    await settle();
    input.write('\u0003'); // Ctrl+C pendant le wizard
    await settle();
    detach();

    // Ink reçoit bien les touches… mais readline aussi : l'Entrée déclenche une
    // ligne parasite et le Ctrl+C ferme l'interface (donc, avec l'ancien
    // handler 'close', tuait le process en silence).
    expect(inkGot.join('')).toBe('\r\u0003');
    expect(events).toContain('line:');
    expect(events).toContain('close');
  });

  it('une interface fermée ne consomme plus rien et une nouvelle reprend la main', async () => {
    const { input, output } = fakeTty();
    const events: string[] = [];
    const rl = createInterface({ input, output, terminal: true });
    rl.on('line', (line) => events.push(`line1:${line}`));
    rl.close(); // ce que fait le nouveau repl.ts avant d'exécuter une commande

    const inkGot: string[] = [];
    const detach = attachInkReader(input, inkGot);
    input.write('\r');
    await settle();
    input.write('abc'); // caractères tapés pendant le wizard
    await settle();
    input.write('\u0003');
    await settle();
    detach();

    expect(inkGot.join('')).toBe('\rabc\u0003');
    expect(events).toEqual([]); // plus aucune ligne ni close parasite

    // Après le wizard : nouvelle interface, historique rejoué, clavier propre.
    const rl2 = createInterface({ input, output, terminal: true, history: ['deploy'] });
    rl2.on('line', (line) => events.push(`line2:${line}`));
    input.write('help\n');
    await settle();
    rl2.close();

    // "abc" tapé pendant le wizard ne pollue pas la commande suivante.
    expect(events).toEqual(['line2:help']);
  });
});
