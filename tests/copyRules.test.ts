// Coordonnées FICTIVES : elles illustrent les règles, ce ne sont pas des trajets réels.
import { describe, expect, it } from 'vitest';
import { copyCommand, isZaapSegment, splitLeadingZaap } from '../src/features/commands/copyRules';

const EXAMPLE = '/zaap 5 -18;/travel 1 1;/travel 2 2;/travel 3 3';

describe('texte copié (invariant 2) : jamais de /zaap initial', () => {
  it('commande d\'avant Dofus 3 (Zaap puis trajet) : le trajet seul', () => {
    expect(copyCommand(EXAMPLE)).toBe('/travel 1 1;/travel 2 2;/travel 3 3');
  });

  it('sans Zaap : la commande intacte', () => {
    const cmd = '/travel 1 1;/travel 2 2';
    expect(copyCommand(cmd)).toBe(cmd);
  });

  it('aucun segment perdu sur une longue commande', () => {
    const travels = Array.from({ length: 40 }, (_, i) => `/travel ${i} ${-i}`).join(';');
    expect(copyCommand(`/zaap 0 0;${travels}`)).toBe(travels);
    expect(copyCommand(`/zaap 0 0;${travels}`)!.split(';')).toHaveLength(40);
  });

  it('conserve exactement espaces et format de la suite', () => {
    expect(copyCommand('/zaap 5 -18; /travel  1 1 ;/travel 2,2')).toBe(' /travel  1 1 ;/travel 2,2');
  });

  it('ne retire que le PREMIER segment /zaap', () => {
    expect(copyCommand('/zaap 1 1;/travel 2 2;/zaap 3 3;/travel 4 4')).toBe('/travel 2 2;/zaap 3 3;/travel 4 4');
  });

  it('un /zaap qui n\'est pas en tête reste intact', () => {
    const cmd = '/travel 1 1;/zaap 2 2';
    expect(copyCommand(cmd)).toBe(cmd);
  });

  it('frontière de commande : /zaapi n\'est pas /zaap', () => {
    const cmd = '/zaapi 1 1;/travel 2 2';
    expect(isZaapSegment('/zaapi 1 1')).toBe(false);
    expect(copyCommand(cmd)).toBe(cmd);
  });

  it('insensible à la casse de /zaap', () => {
    expect(copyCommand('/ZAAP 1 1;/travel 2 2')).toBe('/travel 2 2');
  });

  it('commande vide ou blanche : rien à copier', () => {
    expect(copyCommand('')).toBeNull();
    expect(copyCommand('   ')).toBeNull();
    expect(copyCommand('  \n ')).toBeNull();
  });

  it('/zaap X Y seul (ancienne carte Zaap) : /travel vers le zaap, coordonnées telles que saisies', () => {
    expect(copyCommand('/zaap 1 -1')).toBe('/travel 1 -1');
    expect(copyCommand(' /Zaap  1,-1 ;')).toBe('/travel  1,-1');
    expect(copyCommand('/zaap')).toBeNull();
    expect(copyCommand('/zaap ;')).toBeNull();
  });

  it('multi-ligne : les retours à la ligne sont conservés', () => {
    expect(copyCommand('/zaap 1 1;\n/travel 2 2;\n/travel 3 3')).toBe('\n/travel 2 2;\n/travel 3 3');
  });

  it('splitLeadingZaap expose les deux parties sans perte', () => {
    const { zaap, rest } = splitLeadingZaap(EXAMPLE);
    expect(`${zaap};${rest}`).toBe(EXAMPLE);
  });
});
