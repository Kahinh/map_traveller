/**
 * Palette de recherche : index et lignes de résultats. Fonctions pures.
 *
 * Aucune règle de copie n'est réécrite ici : les cartes passent par `cardParts` /
 * `partCommand`, une seule copie par ligne. Un parcours Farm donne UNE ligne, qui ne copie rien :
 * elle ouvre la fenêtre du parcours, où chaque position se copie une à une. Les commandes sont du texte brut, jamais modifié.
 */
import { EMPTY_DICTIONARY, type AliasDictionary } from '../aliases/aliases';
import type { Destination } from '../catalog/schema';
import { buildSearchIndex, searchIndexRank } from '../catalog/searchIndex';
import { cardParts, partCommand, type PartIndex } from '../commands/cardParts';
import { parseFarmRoute, type FarmRoute } from '../farm/farmRoute';
import { paletteKey, subtitleBase, type PaletteEntry, type PaletteIndex } from './types';

export type { PaletteEntry } from './types';

/** Nombre maximal de lignes affichées (pas de virtualisation). */
export const PALETTE_LIMIT = 50;

/** Nom de chaque étape d'une carte à deux étapes, en fin de sous-titre. */
export const STEP_NAMES: Record<PartIndex, string> = {
  1: 'accès',
  2: 'sur place',
};

const NO_FAVORITES: ReadonlySet<string> = new Set();

/**
 * Index de la palette : destinations actives seulement, index de recherche construit avec le
 * dictionnaire d'alias, et chaque parcours Farm analysé une seule fois ici (jamais pendant la
 * frappe). Les favoris sont donnés à chaque recherche.
 */
export function buildPaletteIndex(
  destinations: readonly Destination[],
  dictionary: AliasDictionary = EMPTY_DICTIONARY,
): PaletteIndex {
  const search = buildSearchIndex(destinations, dictionary);
  const routes = new Map<string, FarmRoute>();
  for (const d of search.docs) {
    if (d.category === 'farm') routes.set(d.id, parseFarmRoute(d.command));
  }
  return { search, routes, cache: new Map() };
}

/**
 * Lignes d'une carte PNJ / Donjon / Lieu-dit (issue n°11) : UNE LIGNE PAR ÉTAPE (`cardParts`),
 * dans l'ordre. Chaque ligne porte le texte de sa propre étape (`partCommand`). Le nombre d'étapes
 * vient des données, jamais d'une constante.
 */
export function cardEntries(d: Destination, favorite: boolean): PaletteEntry[] {
  const parts = cardParts(d);
  const split = parts.length > 1;
  return parts.map((part) => ({
    key: split ? paletteKey(d.id, 'card', part.index) : paletteKey(d.id, 'card'),
    kind: 'card',
    destinationId: d.id,
    title: d.name,
    step: split ? { index: part.index, count: parts.length } : null,
    subtitle: split ? `${subtitleBase(d)} · ${STEP_NAMES[part.index]}` : subtitleBase(d),
    image: d.image,
    favorite,
    text: partCommand(part),
  }));
}

export interface PaletteSearchOptions {
  /** Nombre maximal de lignes. */
  limit: number;
  /** Favoris actuels : classement et étoile. */
  favorites?: ReadonlySet<string>;
}

/**
 * Lignes d'une destination, prises dans le cache de l'index si elles ont été fabriquées avec
 * le même favori : même objet d'une frappe à l'autre.
 */
function cachedEntries(
  index: PaletteIndex,
  key: string,
  favorite: boolean,
  make: () => readonly PaletteEntry[],
): readonly PaletteEntry[] {
  const hit = index.cache.get(key);
  if (hit && hit.favorite === favorite) return hit.entries;
  const entries = make();
  index.cache.set(key, { favorite, entries });
  return entries;
}

/**
 * Ligne d'un parcours Farm : aucun texte à copier, son activation ouvre la fenêtre du
 * parcours (`Palette`). Le sous-titre donne le nombre de positions.
 */
export function farmEntry(d: Destination, route: FarmRoute, favorite: boolean): PaletteEntry {
  const n = route.steps.length;
  const count = n === 0 ? 'aucune position' : `${n} position${n > 1 ? 's' : ''}`;
  const check = route.issues.length > 0 ? ' · parcours à vérifier' : '';
  return {
    key: paletteKey(d.id, 'farm'),
    kind: 'farm',
    destinationId: d.id,
    title: d.name,
    step: null,
    subtitle: `${subtitleBase(d)} · ${count}${check}`,
    image: d.image,
    favorite,
    text: null,
  };
}

/**
 * Recherche classée (`searchIndexRank`) : une ligne par étape pour une carte, une seule ligne
 * par parcours Farm. Les lignes sont fabriquées dans l'ordre d'affichage, sans doublon, et la
 * fabrication s'arrête au plafond `limit` : une requête d'une lettre ne construit pas les lignes
 * de tout le catalogue.
 */
export function searchPalette(index: PaletteIndex, query: string, options: PaletteSearchOptions): PaletteEntry[] {
  const limit = Math.max(0, options.limit);
  const favorites = options.favorites ?? NO_FAVORITES;

  const { routes } = index;
  const entries: PaletteEntry[] = [];
  const add = (lines: readonly PaletteEntry[]) => {
    for (const e of lines) {
      if (entries.length >= limit) return;
      entries.push(e);
    }
  };
  const isFav = (d: Destination) => favorites.has(d.id);

  for (const d of searchIndexRank(index.search, query, favorites)) {
    if (entries.length >= limit) break;
    if (d.category !== 'farm') {
      add(cachedEntries(index, paletteKey(d.id, 'card'), isFav(d), () => cardEntries(d, isFav(d))));
      continue;
    }
    const route = routes.get(d.id);
    if (route) add(cachedEntries(index, paletteKey(d.id, 'farm'), isFav(d), () => [farmEntry(d, route, isFav(d))]));
  }
  return entries;
}
