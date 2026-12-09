/**
 * Règle de copie des destinations (PNJ, Donjons, Lieux-dits, Zaaps).
 * Invariants 1 et 2 de `CLAUDE.md`. Fonctions pures : aucun accès système.
 *
 * Depuis la mise à jour de Dofus 3, `/travel` passe de lui-même par le zaap le plus proche :
 * plus aucune commande copiée ne commence par `/zaap`. Le champ `command` reste la source de
 * vérité, jamais modifié sur disque : les catalogues existants (« /zaap X Y;/travel A B »)
 * restent valides, le `/zaap` initial est simplement laissé de côté à la copie.
 */

/** `/zaap` en début de segment, suivi d'une frontière (espace, fin). Insensible à la casse. */
const ZAAP_SEGMENT = /^\s*\/zaap(?=\s|$)/i;

/** Mot `/zaap` d'un segment réduit au zaap seul (ancienne carte Zaap) : remplacé par `/travel`. */
const ZAAP_WORD = /\/zaap/i;

/** Vrai si le segment (texte entre deux `;`) est une commande `/zaap`. */
export function isZaapSegment(segment: string): boolean {
  return ZAAP_SEGMENT.test(segment);
}

/** Commande vide ou uniquement composée d'espaces : rien ne doit être copié. */
export function isEmptyCommand(command: string | null | undefined): boolean {
  return command == null || command.trim() === '';
}

/**
 * Découpe le premier segment `/zaap` éventuel.
 * Retourne `{ zaap, rest }` où `rest` est le texte EXACT qui suit le premier `;`.
 * Si la commande ne commence pas par `/zaap`, `zaap` vaut `null` et `rest` la commande entière.
 */
export function splitLeadingZaap(command: string): { zaap: string | null; rest: string } {
  const sep = command.indexOf(';');
  const first = sep === -1 ? command : command.slice(0, sep);
  if (!isZaapSegment(first)) return { zaap: null, rest: command };
  return { zaap: first, rest: sep === -1 ? '' : command.slice(sep + 1) };
}

/**
 * Texte copié pour une commande, clic gauche comme clic droit. `null` s'il n'y a rien à copier.
 * - pas de `/zaap` initial : la commande intacte ;
 * - `/zaap` initial suivi d'un trajet : le texte EXACT qui suit le premier `;` ;
 * - `/zaap X Y` seul (ancienne carte Zaap) : le même segment, `/zaap` remplacé par `/travel`
 *   (coordonnées telles que saisies), pour se rendre au zaap lui-même.
 */
export function copyCommand(command: string): string | null {
  if (isEmptyCommand(command)) return null;
  const { zaap, rest } = splitLeadingZaap(command);
  if (zaap === null) return command;
  if (rest.trim() !== '') return rest;
  const target = zaap.trim().replace(ZAAP_WORD, '/travel');
  return target === '/travel' ? null : target;
}
