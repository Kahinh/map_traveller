/**
 * Palette : sélection au clavier et à la souris. Réducteur pur, testable sans navigateur.
 *
 * `index` = ligne sélectionnée (-1 si la liste est vide). Quand rien ne change, l'état d'entrée
 * est renvoyé tel quel (même objet), pour éviter un rendu inutile.
 */

export interface NavState {
  index: number;
}

export type NavAction = { type: 'next' | 'prev' | 'first' | 'last' } | { type: 'set'; index: number } | { type: 'results' };

/** État après un affichage ou un changement de résultats. */
export function initialNav(count: number): NavState {
  return { index: count > 0 ? 0 : -1 };
}

function selectRow(state: NavState, index: number): NavState {
  return index === state.index ? state : { index };
}

/** `count` = nombre de lignes affichées. */
export function navReducer(state: NavState, action: NavAction, count: number): NavState {
  if (action.type === 'results') return selectRow(state, initialNav(count).index);
  if (count === 0) return selectRow(state, -1);

  // Ligne courante hors bornes (résultats changés sans `results`) : repartir de 0.
  const current = state.index >= 0 && state.index < count ? state.index : -1;
  switch (action.type) {
    case 'next':
      return selectRow(state, current === -1 ? 0 : (current + 1) % count);
    case 'prev':
      return selectRow(state, current === -1 ? count - 1 : (current - 1 + count) % count);
    case 'first':
      return selectRow(state, 0);
    case 'last':
      return selectRow(state, count - 1);
    case 'set':
      if (!Number.isInteger(action.index) || action.index < 0 || action.index >= count) return state;
      return selectRow(state, action.index);
  }
}
