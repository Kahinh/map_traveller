/**
 * Zones de copie d'une carte : une seule pour une carte classique, deux pour un trajet
 * en deux étapes (PNJ et Donjons). Fonctions pures : aucun accès système.
 *
 * Point d'entrée unique « quelles commandes porte cette carte », indépendant de l'affichage.
 * Chaque zone applique la règle de copie (`copyRules.ts`), sans la dupliquer.
 */
import { allowsTwoStep, type Destination } from '../catalog/schema';
import { copyCommand } from './copyRules';

export type PartIndex = 1 | 2;

export interface CardPart {
  index: PartIndex;
  /** Texte brut de la commande de cette étape. */
  command: string;
}

/** Ce dont dépendent les zones d'une carte : une destination, ou un brouillon de l'éditeur. */
type CardShape = Pick<Destination, 'category' | 'twoStep' | 'command' | 'command2'>;

/** Vrai si la carte s'affiche en deux zones : case cochée ET catégorie PNJ ou Donjons. */
export function isTwoStep(d: Pick<Destination, 'category' | 'twoStep'>): boolean {
  return d.twoStep && allowsTwoStep(d.category);
}

/** 1 partie pour une carte classique, 2 pour une carte à deux étapes. Textes non modifiés. */
export function cardParts(d: CardShape): CardPart[] {
  if (!isTwoStep(d)) return [{ index: 1, command: d.command }];
  return [
    { index: 1, command: d.command },
    { index: 2, command: d.command2 },
  ];
}

/** Texte à copier pour une zone (clic gauche comme clic droit), ou `null` s'il n'y a rien à copier. */
export function partCommand(part: CardPart): string | null {
  return copyCommand(part.command);
}
