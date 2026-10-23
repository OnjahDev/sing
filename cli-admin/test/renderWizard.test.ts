import { PassThrough } from 'node:stream';
import { createElement, useEffect, useReducer } from 'react';
import { Text, useApp } from 'ink';
import { describe, expect, it } from 'vitest';

import { renderWizard, WizardInterrupted } from '../src/ui/renderWizard.js';

/** Faux tty : Ink a besoin de colonnes/lignes, pas d'un vrai terminal. */
function fakeStreams() {
  const stdout = new PassThrough();
  Object.assign(stdout, { columns: 80, rows: 24, isTTY: true });
  stdout.resume();
  const stdin = new PassThrough();
  Object.assign(stdin, { isTTY: true, setRawMode: () => stdin, ref: () => stdin, unref: () => stdin });
  return {
    stdout: stdout as unknown as NodeJS.WriteStream,
    stdin: stdin as unknown as NodeJS.ReadStream,
  };
}

describe('renderWizard', () => {
  it("résout avec l'état final quand le composant appelle onExit", async () => {
    const { stdout, stdin } = fakeStreams();
    const state = await renderWizard<string>(
      (onExit) =>
        createElement(function Finished() {
          const { exit } = useApp();
          useEffect(() => {
            onExit('done');
            exit();
          }, [exit]);
          return createElement(Text, null, 'wizard');
        }),
      { stdout, stdin, patchConsole: false },
    );
    expect(state).toBe('done');
  });

  // Régression : Ink sort de lui-même sur Ctrl+C sans passer par onExit. Sans
  // filet, la promesse restait en attente pour toujours — le REPL ne reprenait
  // jamais la main (gel sur la dernière frame, ou mort silencieuse en exit 0).
  it('rejette WizardInterrupted si Ink démonte sans état final', async () => {
    const { stdout, stdin } = fakeStreams();
    await expect(
      renderWizard<string>(
        () =>
          createElement(function Interrupted() {
            const { exit } = useApp();
            useEffect(() => {
              exit();
            }, [exit]);
            return createElement(Text, null, 'wizard');
          }),
        { stdout, stdin, patchConsole: false },
      ),
    ).rejects.toBeInstanceOf(WizardInterrupted);
  });

  // Régression : c'est le scénario de fin de déploiement. Une page qui appelle
  // exit() dans la foulée d'un dispatch terminal démonte l'arbre avant que React
  // ait committé l'update — l'effet racine, seul endroit qui appelle onExit, ne
  // tourne jamais et le wizard ne rend jamais la main. Les pages doivent se
  // contenter de dispatcher ; la sortie appartient au composant racine.
  it('résout via l’effet racine quand une page dispatche un step terminal depuis un callback async', async () => {
    const { stdout, stdin } = fakeStreams();
    const state = await renderWizard<{ step: string; exitCode: number }>(
      (onExit) =>
        createElement(function Wizard() {
          const [wizardState, dispatch] = useReducer(
            (prev: { step: string; exitCode: number }, action: { exitCode: number }) => ({
              ...prev,
              step: 'done',
              exitCode: action.exitCode,
            }),
            { step: 'run', exitCode: -1 },
          );
          const { exit } = useApp();

          // L'effet racine du wizard (ui/App.tsx).
          useEffect(() => {
            if (wizardState.step === 'done') {
              onExit(wizardState);
              exit();
            }
          }, [wizardState, exit]);

          // Le run asynchrone d'une page (ui/pages/RunPage.tsx).
          useEffect(() => {
            void (async () => {
              await new Promise((resolve) => setTimeout(resolve, 20));
              dispatch({ exitCode: 0 });
            })();
          }, []);

          return createElement(Text, null, `step=${wizardState.step}`);
        }),
      { stdout, stdin, patchConsole: false },
    );
    expect(state).toEqual({ step: 'done', exitCode: 0 });
  });
});
