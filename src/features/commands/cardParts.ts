/**
 * Zones de copie d'une carte : une seule pour une carte classique, deux pour un trajet
 * en deux étapes (PNJ et Donjons). Fonctions pures : aucun accès système.
 *
 * Point d'entrée unique « quelles commandes porte cette carte », indépendant de l'affichage.
 * Chaque zone applique les règles de copie existantes (`copyRules.ts`), sans les dupliquer.
 */
import { allowsTwoStep, type Destination } from '../catalog/schema';
import { leftClickCommand, rightClickCommand } from './copyRules';

export type PartIndex = 1 | 2;
export type ClickButton = 'left' | 'right';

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

/** Texte à copier pour une zone et un bouton, ou `null` s'il n'y a rien à copier. */
export function partCommand(part: CardPart, button: ClickButton): string | null {
  return button === 'left' ? leftClickCommand(part.command) : rightClickCommand(part.command);
}

/** Variante de copie d'une zone : sans le `/zaap` initial, ou commande complète. */
export type VariantKind = 'withoutZaap' | 'withZaap';

export const VARIANT_KINDS: readonly VariantKind[] = ['withoutZaap', 'withZaap'];

export interface CopyVariant {
  kind: VariantKind;
  /** Texte exact à copier. */
  text: string;
}

/**
 * Variantes distinctes d'une zone, dans l'ordre canonique (sans Zaap, puis avec Zaap).
 * Déduites des seuls résultats de `partCommand` : aucune règle Zaap n'est réécrite ici.
 * - commande vide : aucune variante ;
 * - pas de `/zaap` initial : une seule, la commande intacte ;
 * - `/zaap` seul : une seule, la commande complète ;
 * - sinon : les deux.
 */
export function partVariants(part: CardPart): CopyVariant[] {
  const full = partCommand(part, 'right');
  if (full === null) return [];
  const short = partCommand(part, 'left');
  if (short === null) return [{ kind: 'withZaap', text: full }];
  if (short === full) return [{ kind: 'withoutZaap', text: full }];
  return [
    { kind: 'withoutZaap', text: short },
    { kind: 'withZaap', text: full },
  ];
}

/**
 * Carte Zaap (catégorie `zaap`) : sa commande EST le trajet vers le zaap. Elle se copie telle
 * quelle, clic gauche comme clic droit, sans variante : retirer le `/zaap` initial n'y aurait
 * aucun sens. Seul endroit de la règle.
 */
export function isZaapCard(d: Pick<Destination, 'category'>): boolean {
  return d.category === 'zaap';
}

/** Texte à copier pour une zone d'une carte : `partCommand`, sauf carte Zaap (commande intégrale). */
export function cardPartCommand(d: Pick<Destination, 'category'>, part: CardPart, button: ClickButton): string | null {
  return partCommand(part, isZaapCard(d) ? 'right' : button);
}

/** Variantes d'une zone d'une carte : `partVariants`, sauf carte Zaap (une seule, la commande intégrale). */
export function cardPartVariants(d: Pick<Destination, 'category'>, part: CardPart): CopyVariant[] {
  if (!isZaapCard(d)) return partVariants(part);
  const full = partCommand(part, 'right');
  return full === null ? [] : [{ kind: 'withZaap', text: full }];
}

/**
 * Bouton équivalent à `Entrée` (recherche de la fenêtre principale) : le clic gauche, sauf si
 * seul le clic droit copie quelque chose (commande réduite à un `/zaap`, comme la palette).
 */
export function enterButton(d: Pick<Destination, 'category'>, part: CardPart): ClickButton {
  return cardPartCommand(d, part, 'left') === null && cardPartCommand(d, part, 'right') !== null ? 'right' : 'left';
}

/**
 * Ce que disent les clics d'une zone, pour son infobulle : deux variantes (`both`), seul le clic
 * droit copie (`rightOnly` : `/zaap` seul hors carte Zaap), ou un même texte des deux clics (`same`).
 */
export type ClickHint = 'both' | 'rightOnly' | 'same';

export function clickHint(d: Pick<Destination, 'category'>, part: CardPart | undefined): ClickHint {
  const variants = part ? cardPartVariants(d, part) : [];
  if (variants.length === 2) return 'both';
  return variants[0]?.kind === 'withZaap' && !isZaapCard(d) ? 'rightOnly' : 'same';
}

/** Variantes dans l'ordre d'affichage : la variante préférée d'abord quand il y en a deux. */
export function orderVariants<T extends { kind: string }>(variants: readonly T[], preferred: VariantKind): T[] {
  if (variants.length !== 2 || variants[0]?.kind === preferred) return [...variants];
  return [variants[1]!, variants[0]!];
}
