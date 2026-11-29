import { describe, expect, it } from 'vitest';
import seed from '../resources/catalog.seed.json';
import { mergeOfficial } from '../src/features/catalog/official';
import { buildPaletteIndex, searchPalette } from '../src/features/palette/entries';
import { validateCatalog, type Destination } from '../src/features/catalog/schema';
import { DEFAULT_ZAAPS } from '../src/features/zaaps/defaultZaaps';
import { nearestZaaps, zaapTripCommand, type Zaap } from '../src/features/zaaps/zaaps';

/**
 * Catalogue livré (issue n°8), fabriqué par `scripts/catalog/build-official-catalog.mjs`. Ces
 * tests recalculent chaque commande avec les fonctions de l'application : le générateur ne peut
 * pas diverger de la règle « zaap le plus proche, puis /travel ».
 */
const checked = validateCatalog(seed);
const destinations: Destination[] = checked.ok ? checked.catalog.destinations : [];
const TRAVEL = /^\/travel (-?\d+) (-?\d+)$/;
/** PNJ livrés avant la sélection par les quêtes (`NAMED_NPCS` du générateur). */
const FIRST_SHIPPED_NPCS = ['officiel-pnj-1901', 'officiel-pnj-914'];

function zaapOf(segment: string): Zaap | undefined {
  return DEFAULT_ZAAPS.zaaps.find((z) => z.command === segment);
}

describe('catalogue livré', () => {
  it('est valide, au schéma 4, avec des identifiants livrés stables', () => {
    expect(checked.ok).toBe(true);
    expect(seed.schemaVersion).toBe(4);
    expect(destinations.length).toBeGreaterThan(1100);
    for (const d of destinations) expect(d.id).toMatch(/^officiel-[a-z0-9-]+$/);
  });

  it('couvre PNJ, donjons, lieux (HDV, ateliers) et zaaps', () => {
    const count = (c: string) => destinations.filter((d) => d.category === c).length;
    expect(count('npc')).toBeGreaterThan(550);
    expect(count('zaap')).toBe(DEFAULT_ZAAPS.zaaps.length);
    expect(count('dungeon')).toBeGreaterThan(100);
    expect(count('place')).toBeGreaterThan(350);
  });

  it('aucune entrée livrée en double (même catégorie, nom et commandes)', () => {
    const keys = destinations.map((d) => `${d.category}|${d.name}|${d.command}|${d.command2}`);
    expect(keys.length - new Set(keys).size).toBe(0);
  });

  it('chaque entrée a une image livrée, et chaque image livrée sert', () => {
    const files = new Set(Object.keys(import.meta.glob('../resources/images/*')).map((p) => p.split('/').pop() ?? ''));
    const used = new Set<string>();
    for (const d of destinations) {
      expect(d.image, d.id).toMatch(/^images\/[a-z0-9-]+\.webp$/);
      const name = (d.image ?? '').slice('images/'.length);
      expect(files.has(name), `${d.id} : ${name}`).toBe(true);
      used.add(name);
    }
    expect([...files].filter((f) => !used.has(f))).toEqual([]);
  });

  it('commande = zaap le plus proche (même monde) puis /travel vers la cible', () => {
    let withZaap = 0;
    for (const d of destinations) {
      const [first, ...rest] = d.command.split(';');
      const zaap = zaapOf(first ?? '');
      if (!zaap) {
        // Monde sans zaap (Srambad, Xélorium…) : un seul /travel, à taper sur place.
        expect(d.command, d.id).toMatch(TRAVEL);
        continue;
      }
      withZaap++;
      expect(rest.length, d.id).toBeLessThanOrEqual(1);
      const m = rest.length === 1 ? TRAVEL.exec(rest[0] ?? '') : null;
      if (rest.length === 1) expect(m, d.id).not.toBeNull();
      const target = m ? { x: Number(m[1]), y: Number(m[2]) } : { x: zaap.x, y: zaap.y };
      const [nearest] = nearestZaaps(DEFAULT_ZAAPS.zaaps, target, zaap.world, 1);
      expect(nearest?.zaap.id, d.id).toBe(zaap.id);
      expect(d.command).toBe(zaapTripCommand(zaap, target));
    }
    expect(withZaap).toBeGreaterThan(250);
  });

  it('zaaps : une carte par zaap du référentiel, sa commande telle quelle, sans /travel', () => {
    const cards = destinations.filter((d) => d.category === 'zaap');
    for (const z of DEFAULT_ZAAPS.zaaps) {
      const card = cards.find((d) => d.id === `officiel-${z.id}`);
      expect(card, z.id).toBeDefined();
      expect(card?.command).toBe(z.command);
      expect(card?.name).toBe(z.name);
      expect(card?.zone).toBe(z.zone);
      expect(card?.image).toBe('images/zaap.webp');
    }
    for (const d of cards) expect(d.command, d.id).not.toMatch(/travel/);
  });

  it('PNJ : identifiants livrés `officiel-pnj-<n>` uniques par nom ; les premiers livrés sont conservés', () => {
    const npcs = destinations.filter((d) => d.id.startsWith('officiel-pnj-'));
    expect(new Set(npcs.map((d) => d.name)).size).toBe(npcs.length);
    for (const id of FIRST_SHIPPED_NPCS) expect(npcs.some((d) => d.id === id), id).toBe(true);
    expect(npcs.find((d) => d.id === 'officiel-pnj-2205')?.name).toBe('Mériana');
    expect(npcs.find((d) => d.id === 'officiel-pnj-813')?.name).toBe('Maître des clefs');
    // PNJ d'une seule quête du fil principal (quêtes de type 1, 2 ou 3) : retenus aussi.
    for (const name of ['Hibaba', 'Capitaine Kradoc', 'Pandiwan Kenobi']) expect(npcs.some((d) => d.name === name), name).toBe(true);
  });

  it('deux étapes : entrée par zaap, puis un /travel dans l\'autre monde', () => {
    const twoStep = destinations.filter((d) => d.twoStep);
    expect(twoStep.length).toBeGreaterThan(0);
    for (const d of twoStep) {
      expect(d.category).toBe('dungeon');
      expect(zaapOf(d.command.split(';')[0] ?? ''), d.id).toBeDefined();
      expect(d.command2, d.id).toMatch(TRAVEL);
    }
  });

  it('aucune entrée Farm ni coordonnée hors de la carte', () => {
    expect(destinations.some((d) => d.category === 'farm')).toBe(false);
    for (const d of destinations) {
      for (const part of [d.command, d.command2].join(';').matchAll(/-?\d+/g)) {
        expect(Math.abs(Number(part[0])), d.id).toBeLessThan(200);
      }
    }
  });

  it('mise à jour d\'une installation existante : zaaps et nouveaux PNJ ajoutés, rien d\'autre ne bouge', () => {
    // Installation d'avant les zaaps : catalogue v3 sans catégorie zaap ni nouveaux PNJ, toutes
    // ses entrées livrées déjà proposées ; l'utilisateur en a supprimé une et modifié une autre.
    const isNew = (d: Destination) => d.category === 'zaap' || (d.id.startsWith('officiel-pnj-') && !FIRST_SHIPPED_NPCS.includes(d.id));
    const before = destinations.filter((d) => !isNew(d));
    const [removed, edited, ...kept] = before;
    const userEdited = { ...edited!, command: '/travel 9 9' };
    const user = validateCatalog({ schemaVersion: 3, destinations: [userEdited, ...kept] });
    expect(user.ok).toBe(true);
    if (!user.ok) return;
    const m = mergeOfficial(user.catalog, destinations, new Set(before.map((d) => d.id)));
    expect(m.added.map((d) => d.id)).toEqual(destinations.filter(isNew).map((d) => d.id));
    expect(m.added.some((d) => d.category === 'zaap')).toBe(true);
    expect(m.catalog.destinations.some((d) => d.id === removed!.id)).toBe(false);
    expect(m.catalog.destinations.find((d) => d.id === edited!.id)?.command).toBe('/travel 9 9');
    // Le catalogue enregistré après l'ajout se relit (schéma 4).
    const saved = validateCatalog(JSON.parse(JSON.stringify(m.catalog)));
    expect(saved.ok && saved.catalog.schemaVersion).toBe(4);
    // Relancé : plus rien à ajouter.
    expect(mergeOfficial(m.catalog, destinations, new Set(m.state?.known)).added).toEqual([]);
  });

  it('« Zaap Bonta » : le zaap de Bonta en tête, sa commande seule, sans choix de variante', () => {
    const index = buildPaletteIndex(destinations);
    const bonta = DEFAULT_ZAAPS.zaaps.find((z) => z.zone === 'Bonta');
    for (const query of ['Zaap Bonta', 'zaap bonta', 'bonta zaap']) {
      const [first] = searchPalette(index, query, { limit: 10 }).entries;
      expect(first?.destinationId, query).toBe(`officiel-${bonta?.id}`);
      expect(first?.variants, query).toEqual([{ kind: 'withZaap', text: bonta?.command }]);
    }
  });

  it('lieux-dits importants : transports et lieux publics, trouvés par leur nom', () => {
    const index = buildPaletteIndex(destinations);
    const cases: [string, RegExp][] = [
      ['tour des voyageurs', /^Tour des Voyageurs$/],
      ['bateau minotoror', /^Bateau vers l'île du Minotoror$/],
      ['almanax', /^Sanctuaire de l'Almanax$/],
      ['chasse au trésor', /^Malle aux Trésors/],
      ['bateau pandala', /^Bateau vers l'île de Pandala/],
    ];
    for (const [query, name] of cases) {
      const [first] = searchPalette(index, query, { limit: 5 }).entries;
      expect(first?.title, query).toMatch(name);
      const d = destinations.find((x) => x.id === first?.destinationId);
      expect(d?.category, query).toBe('place');
      expect(d?.command, query).toMatch(/^\/zaap -?\d+ -?\d+(;\/travel -?\d+ -?\d+)?$/);
    }
  });
});
