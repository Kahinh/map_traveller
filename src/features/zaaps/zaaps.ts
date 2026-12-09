/**
 * Zaaps : validation du référentiel livré (`resources/zaaps.json`). Fonctions pures : aucun
 * import React ni Tauri.
 *
 * Depuis la mise à jour de Dofus 3, `/travel` passe de lui-même par le zaap le plus proche :
 * l'application ne calcule plus aucun zaap. Le référentiel ne sert plus qu'au catalogue livré
 * (une carte par zaap, `scripts/catalog/build-official-catalog.mjs`), contrôlé par les tests.
 */
import { isRecord } from '../shared/json';
import { isCoordinate } from '../shared/coordinates';

export interface ZaapWorld {
  id: string;
  name: string;
  /** Autres noms du monde (relevés avec le référentiel). */
  aliases: string[];
}

export interface Zaap {
  /** Identifiant stable (`zaap-…`), jamais dérivé du nom à l'exécution. */
  id: string;
  name: string;
  zone: string;
  /** Identifiant d'un monde de `worlds`. */
  world: string;
  x: number;
  y: number;
  /** Commande relevée avec la source (`/zaap X Y`), conservée telle quelle ; plus copiée. */
  command: string;
}

export interface ZaapCatalog {
  source: string;
  worlds: ZaapWorld[];
  zaaps: Zaap[];
}

export const EMPTY_ZAAPS: ZaapCatalog = { source: '', worlds: [], zaaps: [] };

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

export type ZaapCatalogResult = { ok: true; catalog: ZaapCatalog } | { ok: false; errors: string[] };

/** Valide le référentiel. Toute entrée invalide est signalée, aucune n'est corrigée en silence. */
export function parseZaapCatalog(raw: unknown): ZaapCatalogResult {
  const errors: string[] = [];
  if (!isRecord(raw)) return { ok: false, errors: ['référentiel : objet attendu'] };
  if (raw.schemaVersion !== 1) errors.push('schemaVersion : 1 attendu');

  const worlds: ZaapWorld[] = [];
  const worldIds = new Set<string>();
  if (!Array.isArray(raw.worlds)) errors.push('worlds : tableau attendu');
  else
    raw.worlds.forEach((w, i) => {
      if (!isRecord(w) || !isText(w.id) || !isText(w.name) || !Array.isArray(w.aliases)) {
        errors.push(`worlds[${i}] : id, name et aliases attendus`);
        return;
      }
      if (worldIds.has(w.id)) errors.push(`worlds[${i}] : identifiant ${w.id} en double`);
      worldIds.add(w.id);
      worlds.push({ id: w.id, name: w.name, aliases: w.aliases.filter(isText) });
    });

  const zaaps: Zaap[] = [];
  const ids = new Set<string>();
  if (!Array.isArray(raw.zaaps)) errors.push('zaaps : tableau attendu');
  else
    raw.zaaps.forEach((z, i) => {
      const where = `zaaps[${i}]`;
      if (!isRecord(z)) {
        errors.push(`${where} : objet attendu`);
        return;
      }
      if (!isText(z.id) || !isText(z.name) || !isText(z.zone) || !isText(z.command) || !isText(z.world)) {
        errors.push(`${where} : id, name, zone, world et command attendus`);
        return;
      }
      if (!isCoordinate(z.x) || !isCoordinate(z.y)) {
        errors.push(`${where} (${z.name}) : coordonnées entières attendues`);
        return;
      }
      if (!worldIds.has(z.world)) errors.push(`${where} (${z.name}) : monde inconnu ${z.world}`);
      if (ids.has(z.id)) errors.push(`${where} : identifiant ${z.id} en double`);
      ids.add(z.id);
      zaaps.push({ id: z.id, name: z.name, zone: z.zone, world: z.world, x: z.x, y: z.y, command: z.command });
    });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, catalog: { source: typeof raw.source === 'string' ? raw.source : '', worlds, zaaps } };
}
