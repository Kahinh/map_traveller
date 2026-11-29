// Coordonnées FICTIVES : elles illustrent les règles, ce ne sont pas des trajets réels.
import { describe, expect, it } from 'vitest';
import type { Destination } from '../src/features/catalog/schema';
import {
  cardPartCommand,
  cardParts,
  cardPartVariants,
  clickHint,
  enterButton,
  isTwoStep,
  isZaapCard,
  orderVariants,
  partCommand,
  partVariants,
} from '../src/features/commands/cardParts';
import { leftClickCommand, rightClickCommand } from '../src/features/commands/copyRules';
import { allowsTwoStep } from '../src/features/catalog/schema';
import { makeDestination } from './helpers/destination';

const dest = (partial: Partial<Destination>): Destination =>
  makeDestination({ category: 'dungeon', command: '/zaap 5 -18;/travel 1 1', ...partial });

describe('carte classique (non-régression)', () => {
  it('une seule partie, clics identiques aux règles existantes', () => {
    const d = dest({ command: '/zaap 5 -18;/travel 1 1;/travel 2 2' });
    const parts = cardParts(d);
    expect(isTwoStep(d)).toBe(false);
    expect(parts).toHaveLength(1);
    expect(parts[0]).toEqual({ index: 1, command: d.command });
    expect(partCommand(parts[0]!, 'left')).toBe(leftClickCommand(d.command));
    expect(partCommand(parts[0]!, 'right')).toBe(rightClickCommand(d.command));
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

  it('zone 1 avec Zaap : gauche sans Zaap, droit intégral ; zone 2 sans Zaap : gauche = droit', () => {
    const d = dest({ twoStep: true, command: '/zaap 5 -18;/travel 1 1', command2: '/travel 2 2;/travel 3 3' });
    const [p1, p2] = cardParts(d);
    expect(partCommand(p1!, 'left')).toBe('/travel 1 1');
    expect(partCommand(p1!, 'right')).toBe('/zaap 5 -18;/travel 1 1');
    expect(partCommand(p2!, 'left')).toBe('/travel 2 2;/travel 3 3');
    expect(partCommand(p2!, 'right')).toBe('/travel 2 2;/travel 3 3');
  });

  it('zone 2 avec Zaap : même règle que la zone 1', () => {
    const d = dest({ twoStep: true, command2: '/zaap 7 7;/travel 8 8' });
    const p2 = cardParts(d)[1]!;
    expect(partCommand(p2, 'left')).toBe('/travel 8 8');
    expect(partCommand(p2, 'right')).toBe('/zaap 7 7;/travel 8 8');
  });

  it('command2 vide ou blanche : rien à copier', () => {
    for (const command2 of ['', '   ', '\n']) {
      const p2 = cardParts(dest({ twoStep: true, command2 }))[1]!;
      expect(partCommand(p2, 'left')).toBeNull();
      expect(partCommand(p2, 'right')).toBeNull();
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

describe('partVariants (issue n°11) : déduites de partCommand, aucune règle réécrite', () => {
  const part = (command: string, index: 1 | 2 = 1) => ({ index, command });

  it('Zaap puis plusieurs /travel : deux variantes, textes exacts', () => {
    expect(partVariants(part('/zaap 5 -18;/travel 1 1;/travel 2 2'))).toEqual([
      { kind: 'withoutZaap', text: '/travel 1 1;/travel 2 2' },
      { kind: 'withZaap', text: '/zaap 5 -18;/travel 1 1;/travel 2 2' },
    ]);
  });

  it('sans Zaap : une variante, la commande octet pour octet', () => {
    const command = ' /travel 1 1 ;/travel  2 2';
    expect(partVariants(part(command))).toEqual([{ kind: 'withoutZaap', text: command }]);
  });

  it('Zaap seul : une variante, la commande complète', () => {
    expect(partVariants(part('/zaap 1 1'))).toEqual([{ kind: 'withZaap', text: '/zaap 1 1' }]);
  });

  it('vide ou blanche : aucune variante', () => {
    expect(partVariants(part(''))).toEqual([]);
    expect(partVariants(part('   '))).toEqual([]);
  });

  it('« /zaapi » n\'est pas un Zaap ; un /zaap au milieu n\'est pas retiré', () => {
    expect(partVariants(part('/zaapi 1 1;/travel 2 2'))).toHaveLength(1);
    expect(partVariants(part('/travel 1 1;/zaap 2 2'))).toEqual([{ kind: 'withoutZaap', text: '/travel 1 1;/zaap 2 2' }]);
  });

  it('étape 2 avec Zaap', () => {
    expect(partVariants(part('/zaap 3 3;/travel 4 4', 2)).map((v) => v.text)).toEqual([
      '/travel 4 4',
      '/zaap 3 3;/travel 4 4',
    ]);
  });

  it('orderVariants : la préférée d\'abord, sans copie des textes ni effet sur une seule variante', () => {
    const two = partVariants(part('/zaap 1 1;/travel 2 2'));
    expect(orderVariants(two, 'withZaap').map((v) => v.kind)).toEqual(['withZaap', 'withoutZaap']);
    expect(orderVariants(two, 'withoutZaap')).toEqual(two);
    const one = partVariants(part('/travel 2 2'));
    expect(orderVariants(one, 'withZaap')).toEqual(one);
    expect(two.map((v) => v.kind)).toEqual(['withoutZaap', 'withZaap']);
  });
});

describe('carte Zaap (catégorie zaap)', () => {
  const zaap = (command: string) => dest({ category: 'zaap', command });

  it('clic gauche et clic droit : la commande intégrale, texte brut', () => {
    const d = zaap(' /zaap 1 -1 ');
    const p = cardParts(d)[0]!;
    expect(isZaapCard(d)).toBe(true);
    expect(cardPartCommand(d, p, 'left')).toBe(' /zaap 1 -1 ');
    expect(cardPartCommand(d, p, 'right')).toBe(' /zaap 1 -1 ');
  });

  it('une seule variante, la commande intégrale (pas de choix avec / sans Zaap)', () => {
    const d = zaap('/zaap 1 1');
    expect(cardPartVariants(d, cardParts(d)[0]!)).toEqual([{ kind: 'withZaap', text: '/zaap 1 1' }]);
    // Même avec un /travel saisi à la main : une seule variante, rien n'est retiré.
    const t = zaap('/zaap 1 1;/travel 2 2');
    expect(cardPartVariants(t, cardParts(t)[0]!)).toEqual([{ kind: 'withZaap', text: '/zaap 1 1;/travel 2 2' }]);
  });

  it('commande vide : rien à copier', () => {
    const d = zaap('  ');
    const p = cardParts(d)[0]!;
    expect(cardPartCommand(d, p, 'left')).toBeNull();
    expect(cardPartVariants(d, p)).toEqual([]);
  });

  it('autres catégories : règles inchangées (non-régression)', () => {
    for (const category of ['npc', 'dungeon', 'place'] as const) {
      const d = dest({ category, command: '/zaap 1 1' });
      const p = cardParts(d)[0]!;
      expect(cardPartCommand(d, p, 'left')).toBeNull();
      expect(cardPartCommand(d, p, 'right')).toBe('/zaap 1 1');
      expect(cardPartVariants(d, p)).toEqual(partVariants(p));
    }
  });
});

describe('Entrée et infobulle (enterButton, clickHint)', () => {
  const first = (d: Destination) => cardParts(d)[0]!;

  it('trajet avec Zaap : Entrée = clic gauche, infobulle à deux variantes', () => {
    const d = dest({ command: '/zaap 1 1;/travel 2 2' });
    expect(enterButton(d, first(d))).toBe('left');
    expect(clickHint(d, first(d))).toBe('both');
  });

  it('/zaap seul hors carte Zaap : Entrée = clic droit, seul le clic droit copie', () => {
    const d = dest({ category: 'npc', command: '/zaap 1 1' });
    expect(enterButton(d, first(d))).toBe('right');
    expect(clickHint(d, first(d))).toBe('rightOnly');
  });

  it('carte Zaap : Entrée = clic gauche, même texte des deux clics', () => {
    const d = dest({ category: 'zaap', command: '/zaap 1 1' });
    expect(enterButton(d, first(d))).toBe('left');
    expect(clickHint(d, first(d))).toBe('same');
  });

  it('sans Zaap ou commande vide : même texte, Entrée = clic gauche', () => {
    for (const command of ['/travel 1 1', '']) {
      const d = dest({ command });
      expect(enterButton(d, first(d))).toBe('left');
      expect(clickHint(d, first(d))).toBe('same');
    }
    expect(clickHint(dest({}), undefined)).toBe('same');
  });
});

