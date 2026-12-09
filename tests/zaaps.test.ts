import { describe, expect, it } from 'vitest';
import raw from '../resources/zaaps.json';
import { DEFAULT_ZAAPS } from '../src/features/zaaps/defaultZaaps';
import { parseZaapCatalog, type Zaap, type ZaapWorld } from '../src/features/zaaps/zaaps';

// Référentiel de test : coordonnées FICTIVES (le référentiel livré est contrôlé à part).
const WORLDS: ZaapWorld[] = [
  { id: 'douze', name: 'Monde des Douze', aliases: ['douze'] },
  { id: 'incarnam', name: 'Incarnam', aliases: ['incarnam'] },
];
const z = (id: string, name: string, x: number, y: number, world = 'douze'): Zaap => ({
  id,
  name,
  zone: 'Zone',
  world,
  x,
  y,
  command: `/zaap ${x} ${y}`,
});
const ZAAPS: Zaap[] = [
  z('z-a', 'Alpha', 0, 0),
  z('z-b', 'Bravo', 10, 0),
  z('z-c', 'Charlie', 0, 10),
];

describe('référentiel livré resources/zaaps.json', () => {
  it('est valide, sans identifiant en double ni position en double dans un monde', () => {
    const r = parseZaapCatalog(raw);
    expect(r.ok ? [] : r.errors).toEqual([]);
    expect(DEFAULT_ZAAPS.zaaps.length).toBe(48);
    const positions = DEFAULT_ZAAPS.zaaps.map((x) => `${x.world}:${x.x},${x.y}`);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it('chaque commande rejoint les coordonnées de son zaap', () => {
    for (const zaap of DEFAULT_ZAAPS.zaaps) expect(zaap.command).toBe(`/zaap ${zaap.x} ${zaap.y}`);
  });

  it('les zaaps d’Incarnam ne sont pas dans le Monde des Douze', () => {
    const incarnam = DEFAULT_ZAAPS.zaaps.filter((x) => x.zone === 'Incarnam');
    expect(incarnam.length).toBeGreaterThan(0);
    expect(incarnam.every((x) => x.world === 'incarnam')).toBe(true);
  });

  it('cite sa source', () => {
    expect(DEFAULT_ZAAPS.source).toMatch(/https:\/\//);
  });
});

describe('parseZaapCatalog', () => {
  it('refuse une entrée incomplète, un monde inconnu, un doublon', () => {
    const r = parseZaapCatalog({
      schemaVersion: 1,
      worlds: WORLDS,
      zaaps: [
        { ...ZAAPS[0] },
        { ...ZAAPS[0] },
        { ...ZAAPS[1], world: 'lune' },
        { ...ZAAPS[2], x: 1.5 },
        { id: 'x' },
      ],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(4);
  });

  it('refuse une version inconnue', () => {
    expect(parseZaapCatalog({ schemaVersion: 2, worlds: [], zaaps: [] }).ok).toBe(false);
  });
});
