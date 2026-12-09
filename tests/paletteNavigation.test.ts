import { describe, expect, it } from 'vitest';
import { initialNav, navReducer, type NavAction, type NavState } from '../src/features/palette/navigation';

const run = (state: NavState, count: number, ...actions: NavAction[]) =>
  actions.reduce((s, a) => navReducer(s, a, count), state);

describe('navReducer', () => {
  const count = 3;

  it('results : premier résultat sélectionné, ou -1 si la liste est vide', () => {
    expect(navReducer({ index: 2 }, { type: 'results' }, count)).toEqual({ index: 0 });
    expect(navReducer({ index: 2 }, { type: 'results' }, 0)).toEqual({ index: -1 });
    expect(initialNav(3)).toEqual({ index: 0 });
    expect(initialNav(0)).toEqual({ index: -1 });
  });

  it('next / prev bouclent aux extrémités', () => {
    expect(run({ index: 2 }, count, { type: 'next' })).toEqual({ index: 0 });
    expect(run({ index: 0 }, count, { type: 'prev' })).toEqual({ index: 2 });
    expect(run({ index: 0 }, count, { type: 'next' }, { type: 'next' })).toEqual({ index: 2 });
  });

  it('first / last', () => {
    expect(run({ index: 1 }, count, { type: 'first' })).toEqual({ index: 0 });
    expect(run({ index: 0 }, count, { type: 'last' })).toEqual({ index: 2 });
  });

  it('liste vide : toujours -1', () => {
    for (const type of ['next', 'prev', 'first', 'last'] as const) {
      expect(navReducer({ index: -1 }, { type }, 0)).toEqual({ index: -1 });
    }
    expect(navReducer({ index: 3 }, { type: 'next' }, 0)).toEqual({ index: -1 });
  });

  it('set : sélectionne une ligne valide, ignore une ligne invalide', () => {
    expect(run({ index: 0 }, count, { type: 'set', index: 2 })).toEqual({ index: 2 });
    const s = { index: 0 };
    expect(navReducer(s, { type: 'set', index: 7 }, count)).toBe(s);
    expect(navReducer(s, { type: 'set', index: -1 }, count)).toBe(s);
    expect(navReducer(s, { type: 'set', index: 0.5 }, count)).toBe(s);
  });

  it('état inchangé : même objet renvoyé (aucun rendu inutile)', () => {
    const s = { index: 0 };
    expect(navReducer(s, { type: 'first' }, count)).toBe(s);
    expect(navReducer(s, { type: 'results' }, count)).toBe(s);
    expect(navReducer(s, { type: 'set', index: 0 }, count)).toBe(s); // survol de la même ligne
  });

  it('ligne sélectionnée hors bornes : la navigation repart du début', () => {
    expect(navReducer({ index: 9 }, { type: 'next' }, count)).toEqual({ index: 0 });
    expect(navReducer({ index: 9 }, { type: 'prev' }, count)).toEqual({ index: 2 });
  });
});
