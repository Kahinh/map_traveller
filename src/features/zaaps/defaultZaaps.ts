/**
 * Référentiel des zaaps livré (lecture seule), validé par `tests/zaaps.test.ts` : un fichier
 * invalide ne passe pas la CI. Sert aux contrôles du catalogue livré (une carte par zaap) ; un
 * référentiel invalide donne une liste vide.
 */
import raw from '../../../resources/zaaps.json';
import { EMPTY_ZAAPS, parseZaapCatalog } from './zaaps';

const parsed = parseZaapCatalog(raw);

export const DEFAULT_ZAAPS = parsed.ok ? parsed.catalog : EMPTY_ZAAPS;
