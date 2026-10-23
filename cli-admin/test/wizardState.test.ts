import { describe, expect, it } from 'vitest';

import { initialState, reducer } from '../src/state/wizardState.js';

describe('wizard reducer — with-bootstrap', () => {
  it('initialState : withBootstrap=false', () => {
    expect(initialState.withBootstrap).toBe(false);
  });

  it('TOGGLE_WITH_BOOTSTRAP no-op si reset=false (garde-fou)', () => {
    const next = reducer(initialState, { type: 'TOGGLE_WITH_BOOTSTRAP' });
    expect(next.withBootstrap).toBe(false);
  });

  it('TOGGLE_RESET active withBootstrap par défaut (reco fraîche)', () => {
    const afterReset = reducer(initialState, { type: 'TOGGLE_RESET' });
    expect(afterReset.withBootstrap).toBe(true);
  });

  it('TOGGLE_WITH_BOOTSTRAP après reset le désactive (réutilise dernière génération)', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' });
    s = reducer(s, { type: 'TOGGLE_WITH_BOOTSTRAP' });
    expect(s.reset).toBe(true);
    expect(s.withBootstrap).toBe(false);
  });

  it('décocher reset réinitialise withBootstrap à false', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' });
    expect(s.withBootstrap).toBe(true);
    s = reducer(s, { type: 'TOGGLE_RESET' });
    expect(s.withBootstrap).toBe(false);
  });
});

describe('wizard reducer — preserve-prompts cascade', () => {
  it('initialState : reset=false, preservePrompts=false', () => {
    expect(initialState.preservePrompts).toBe(false);
    expect(initialState.reset).toBe(false);
  });

  it('TOGGLE_PRESERVE_PROMPTS no-op si reset=false (garde-fou)', () => {
    const next = reducer(initialState, { type: 'TOGGLE_PRESERVE_PROMPTS' });
    expect(next.preservePrompts).toBe(false);
    expect(next).toEqual(initialState);
  });

  it('TOGGLE_RESET active reset ET preservePrompts par défaut', () => {
    const afterReset = reducer(initialState, { type: 'TOGGLE_RESET' });
    expect(afterReset.reset).toBe(true);
    expect(afterReset.preservePrompts).toBe(true);
  });

  it('TOGGLE_PRESERVE_PROMPTS après reset on désactive preserve', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' });
    s = reducer(s, { type: 'TOGGLE_PRESERVE_PROMPTS' });
    expect(s.reset).toBe(true);
    expect(s.preservePrompts).toBe(false);
  });

  it('décocher reset réinitialise preservePrompts à false', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' });
    expect(s.preservePrompts).toBe(true);
    s = reducer(s, { type: 'TOGGLE_RESET' });
    expect(s.reset).toBe(false);
    expect(s.preservePrompts).toBe(false);
  });

  it('re-cocher reset re-active preserve par défaut (même après l\'avoir manuellement décoché avant)', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' }); // reset on, preserve on
    s = reducer(s, { type: 'TOGGLE_PRESERVE_PROMPTS' }); // preserve off
    s = reducer(s, { type: 'TOGGLE_RESET' }); // reset off, preserve off
    s = reducer(s, { type: 'TOGGLE_RESET' }); // reset on, preserve on (re-default)
    expect(s.reset).toBe(true);
    expect(s.preservePrompts).toBe(true);
  });
});

describe('wizard reducer — preserve-attachments cascade', () => {
  it('initialState : preserveAttachments=false', () => {
    expect(initialState.preserveAttachments).toBe(false);
  });

  it('TOGGLE_PRESERVE_ATTACHMENTS no-op si reset=false (garde-fou)', () => {
    const next = reducer(initialState, { type: 'TOGGLE_PRESERVE_ATTACHMENTS' });
    expect(next.preserveAttachments).toBe(false);
    expect(next).toEqual(initialState);
  });

  it('TOGGLE_RESET active reset + les TROIS preserve par défaut', () => {
    const s = reducer(initialState, { type: 'TOGGLE_RESET' });
    expect(s.reset).toBe(true);
    expect(s.preservePrompts).toBe(true);
    expect(s.preserveAttachments).toBe(true);
    expect(s.preserveActionPlans).toBe(true);
  });

  it('toggle preserve-attachments est indépendant des autres', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' }); // tous ON
    s = reducer(s, { type: 'TOGGLE_PRESERVE_ATTACHMENTS' }); // attachments OFF
    expect(s.preserveAttachments).toBe(false);
    expect(s.preservePrompts).toBe(true);
    expect(s.preserveActionPlans).toBe(true);
  });

  it('décocher reset réinitialise les trois preserve à false', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' });
    s = reducer(s, { type: 'TOGGLE_RESET' });
    expect(s.reset).toBe(false);
    expect(s.preservePrompts).toBe(false);
    expect(s.preserveAttachments).toBe(false);
    expect(s.preserveActionPlans).toBe(false);
  });
});

describe('wizard reducer — preserve-action-plans', () => {
  it('initialState : preserveActionPlans=false', () => {
    expect(initialState.preserveActionPlans).toBe(false);
  });

  it('TOGGLE_PRESERVE_ACTION_PLANS no-op si reset=false (garde-fou)', () => {
    const next = reducer(initialState, { type: 'TOGGLE_PRESERVE_ACTION_PLANS' });
    expect(next.preserveActionPlans).toBe(false);
    expect(next).toEqual(initialState);
  });

  it('toggle preserve-action-plans indépendant après reset', () => {
    let s = reducer(initialState, { type: 'TOGGLE_RESET' }); // tous ON
    s = reducer(s, { type: 'TOGGLE_PRESERVE_ACTION_PLANS' }); // action-plans OFF
    expect(s.preserveActionPlans).toBe(false);
    expect(s.preservePrompts).toBe(true);
    expect(s.preserveAttachments).toBe(true);
  });
});
