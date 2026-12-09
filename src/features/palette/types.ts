/**
 * Types partagés de la palette de recherche. Fonctions pures uniquement : aucun import
 * React ni Tauri.
 */
import { CATEGORY_LABELS, type Destination } from '../catalog/schema';
import type { SearchIndex } from '../catalog/searchIndex';
import type { FarmRoute } from '../farm/farmRoute';

/** Étape d'une destination à plusieurs étapes : `index` à partir de 1, `count` = nombre d'étapes. */
export interface PaletteStep {
  index: number;
  count: number;
}

/** `farm` : un parcours Farm, une seule ligne, qui ouvre la fenêtre du parcours au lieu de copier. */
export type PaletteEntryKind = 'card' | 'farm';

export interface PaletteEntry {
  /** Clé React stable : `[destinationId, kind]` ou `[destinationId, kind, indiceÉtape]` en JSON. */
  key: string;
  kind: PaletteEntryKind;
  /** Identifiant de la destination. */
  destinationId: string;
  /** Nom de la destination, sans suffixe d'étape. */
  title: string;
  /** Étape d'un trajet à plusieurs étapes (une ligne par étape) ; `null` pour une ligne simple. */
  step: PaletteStep | null;
  /** « Donjons · Zone », « Farm · 6 positions ». */
  subtitle: string;
  /** Chemin relatif, résolu par `imageSrc()`. */
  image: string | null;
  favorite: boolean;
  /** Texte exact à copier (`partCommand`) ; `null` : rien à copier, ou ligne Farm (ouvre le parcours). */
  text: string | null;
}

/** Lignes déjà fabriquées pour une destination, avec ce dont elles dépendent hors catalogue. */
interface CachedEntries {
  favorite: boolean;
  entries: readonly PaletteEntry[];
}

/**
 * Index de la palette, construit une fois par catalogue et dictionnaire chargés : index de
 * recherche (destinations actives, vocabulaire, alias) et parcours Farm déjà analysés. Rien
 * n'est analysé pendant la frappe. Les favoris sont donnés à chaque recherche : les changer ne
 * reconstruit rien.
 */
export interface PaletteIndex {
  /** Index de recherche des destinations actives, alias compris. */
  search: SearchIndex;
  /** Parcours analysé par identifiant de destination Farm. */
  routes: ReadonlyMap<string, FarmRoute>;
  /**
   * Lignes déjà fabriquées, par clé de ligne (cartes : clé de la destination, voir
   * `searchPalette`). Une même destination redonne le MÊME objet d'une frappe à l'autre : les
   * lignes mémoïsées de l'interface ne sont pas redessinées. Mémoire bornée par le catalogue.
   */
  cache: Map<string, CachedEntries>;
}

/** Début du sous-titre : catégorie, puis zone si renseignée (distingue deux noms identiques). */
export function subtitleBase(d: Destination): string {
  const zone = d.zone.trim();
  return zone ? `${CATEGORY_LABELS[d.category]} · ${zone}` : CATEGORY_LABELS[d.category];
}

/**
 * Clé stable d'une ligne. Tableau sérialisé en JSON plutôt qu'une concaténation : les
 * identifiants importés sont des chaînes libres et pourraient contenir un séparateur.
 */
export function paletteKey(destinationId: string, kind: PaletteEntryKind, stepIndex?: number): string {
  return JSON.stringify(stepIndex === undefined ? [destinationId, kind] : [destinationId, kind, stepIndex]);
}
