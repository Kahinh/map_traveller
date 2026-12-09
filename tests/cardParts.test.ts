// Coordonnées FICTIVES : elles illustrent les règles, ce ne sont pas des trajets réels.
import { describe, expect, it } from 'vitest';
import type { Destination } from '../src/features/catalog/schema';
import { cardParts, isTwoStep, partCommand } from '../src/features/commands/cardParts';
import { copyCommand } from '../src/features/commands/copyRules';
import { allowsTwoStep } from '../src/features/catalog/schema';
import { makeDestination } from './helpers/destination';

const dest = (partial: Partial<Destination>): Destination =>
  makeDestination({ category: 'dungeon', command: '/travel 1 1', ...partial });

describe('carte classique', () => {
  it('une seule partie, copie = copyCommand', () => {
    const d = dest({ command: '/zaap 5 -18;/travel 1 1;/travel 2 2' });
    const parts = cardParts(d);
    expect(isTwoStep(d)).toBe(false);
    expect(parts).toHaveLength(1);
    expect(parts[0]).toEqual({ index: 1, command: d.command });
    expect(partCommand(parts[0]!)).toBe(copyCommand(d.command));
    expect(partCommand(parts[0]!)).toBe('/travel 1 1;/travel 2 2');
  });

  it('command2 renseignée mais case décochée : toujours une seule partie', () => {
    const d = dest({ twoStep: false, command2: '/travel 2 2' });
    expect(cardParts(d)).toHaveLength(1);
  });
});

describe('carte à deux étapes', () => {
  it('deux parties, dans l\'ordre, textes intacts', () => {
    const command = ' /zaap 1 1 ;/travel 2 2\n';
    const command2 = '/travel 3 3;\n/travel 4 4  ';
    const d = dest({ category: 'npc', twoStep: true, command, command2 });
    expect(isTwoStep(d)).toBe(true);
    expect(cardParts(d)).toEqual([
      { index: 1, command },
      { index: 2, command: command2 },
    ]);
  });

  it('chaque zone applique la même règle à sa commande', () => {
    const d = dest({ twoStep: true, command: '/zaap 5 -18;/travel 1 1', command2: '/zaap 7 7;/travel 8 8' });
    const [p1, p2] = cardParts(d);
    expect(partCommand(p1!)).toBe('/travel 1 1');
    expect(partCommand(p2!)).toBe('/travel 8 8');
  });

  it('command2 vide ou blanche : rien à copier', () => {
    for (const command2 of ['', '   ', '\n']) {
      expect(partCommand(cardParts(dest({ twoStep: true, command2 }))[1]!)).toBeNull();
    }
  });

  it('twoStep ignoré hors PNJ et Donjons (Lieux-dits, Zaaps, Farm)', () => {
    for (const category of ['place', 'zaap', 'farm'] as const) {
      const d = dest({ category, twoStep: true, command2: '/travel 2 2' });
      expect(isTwoStep(d)).toBe(false);
      expect(cardParts(d)).toHaveLength(1);
      expect(allowsTwoStep(category)).toBe(false);
    }
    expect(allowsTwoStep('npc')).toBe(true);
    expect(allowsTwoStep('dungeon')).toBe(true);
  });

  it('accepte un brouillon : seuls catégorie, case et commandes comptent', () => {
    const shape = { category: 'npc' as const, twoStep: true, command: '/travel 1 1', command2: '/travel 2 2' };
    expect(cardParts(shape).map((p) => p.command)).toEqual(['/travel 1 1', '/travel 2 2']);
  });
});

describe('carte Zaap (catégorie zaap)', () => {
  it('commande livrée /travel : copiée telle quelle', () => {
    const d = dest({ category: 'zaap', command: '/travel 1 -1' });
    expect(partCommand(cardParts(d)[0]!)).toBe('/travel 1 -1');
  });

  it('ancienne commande /zaap X Y : /travel vers le zaap', () => {
    const d = dest({ category: 'zaap', command: '/zaap 1 -1' });
    expect(partCommand(cardParts(d)[0]!)).toBe('/travel 1 -1');
  });
});
