import { render, type RenderOptions } from 'ink';
import type { ReactElement } from 'react';

/**
 * Levée quand Ink démonte un wizard sans avoir produit d'état final. Le cas
 * nominal est Ctrl+C : Ink l'intercepte lui-même (option `exitOnCtrlC`, activée
 * par défaut) et démonte l'arbre sans passer par le `onExit` du composant
 * racine.
 */
export class WizardInterrupted extends Error {
  constructor() {
    super('wizard interrompu (Ctrl+C)');
    this.name = 'WizardInterrupted';
  }
}

/**
 * Monte un wizard Ink et attend son état final.
 *
 * Le seul chemin qui produit un état est le `onExit` passé au composant racine
 * (appelé par l'effet qui détecte un step terminal). Or Ink peut démonter
 * l'arbre sans jamais l'appeler : Ctrl+C, `useApp().exit()` depuis un composant
 * non terminal, ou une erreur de rendu. Sans le filet `waitUntilExit()`
 * ci-dessous, la promesse reste alors en attente pour toujours : le REPL ne
 * reprend jamais la main, et selon ce qui reste dans la boucle d'événements le
 * process gèle sur la dernière frame ou meurt silencieusement en code 0.
 *
 * `settled` garantit qu'on ne dépend pas de l'ordre entre `onExit` et la
 * résolution de `waitUntilExit()` (en nominal, `onExit` vient en premier).
 */
export function renderWizard<T>(
  build: (onExit: (state: T) => void) => ReactElement,
  options?: RenderOptions,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const element = build((state) => {
      if (settled) return;
      settled = true;
      resolve(state);
    });
    const { waitUntilExit } = render(element, options);
    waitUntilExit().then(
      () => {
        if (settled) return;
        settled = true;
        reject(new WizardInterrupted());
      },
      (error: unknown) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
