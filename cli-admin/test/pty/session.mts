/**
 * Harnais de test manuel : lance le REPL réel (sans le pre-flight, qui exige
 * sudo/groupes) et annonce son code de sortie. Piloté par `check.sh`.
 *
 * Le watchdog est `unref()`é volontairement : il ne se déclenche que si quelque
 * chose retient encore la boucle d'événements, c'est-à-dire exactement le cas
 * « le REPL ne rend jamais la main » qu'on cherche à détecter.
 */
import { startRepl } from '../../src/repl.js';

process.on('exit', (code) => {
  process.stdout.write(`\r\n[[EXIT ${code}]]\r\n`);
});

setTimeout(() => {
  process.stdout.write('\r\n[[WATCHDOG — le process aurait dû sortir]]\r\n');
  process.exit(7);
}, 20_000).unref();

await startRepl();
