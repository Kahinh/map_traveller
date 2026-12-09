import { memo, type MouseEvent } from 'react';
import { StarIcon } from '../components/icons';
import { CardVisual } from '../components/Thumb';
import type { Category } from '../features/catalog/schema';
import type { PaletteEntry } from '../features/palette/entries';

interface Props {
  entry: PaletteEntry;
  /** Catégorie de la destination : icône de la vignette sans image (`null` si inconnue). */
  category: Category | null;
  index: number;
  /** Nombre total de lignes (lecteurs d'écran : toutes ne sont pas forcément rendues). */
  count: number;
  /** Identifiant DOM, référencé par `aria-activedescendant` du champ. */
  id: string;
  selected: boolean;
  /**
   * Survol : sélectionne la ligne. La position écran du pointeur permet au parent d'ignorer un
   * évènement sans déplacement réel.
   */
  onHover: (index: number, screenX: number, screenY: number) => void;
  /** Clic gauche ou droit (comme Entrée) : le texte de la ligne. */
  onActivate: (index: number) => void;
}

/**
 * Une ligne de résultat (issue n°11) : une destination, ou une étape d'une destination à
 * plusieurs étapes (« — Étape 2 »), avec à droite le texte qui sera copié. Composant
 * d'affichage mémoïsé : la ligne (`entry`) et les rappels sont des objets stables, seule une
 * ligne dont la sélection ou la position change est redessinée.
 *
 * Accessibilité : l'option est nommée par son titre et son sous-titre ; le focus reste dans le
 * champ.
 */
export const PaletteRow = memo(function PaletteRow({
  entry,
  category,
  index,
  count,
  id,
  selected,
  onHover,
  onActivate,
}: Props) {
  const preview = entry.text;
  // Une ligne Farm n'a rien à copier mais reste active : elle ouvre la fenêtre du parcours.
  const empty = preview === null && entry.kind !== 'farm';

  // Sélection sur `mousemove` et non `mouseenter` : une liste qui défile au clavier sous un
  // pointeur immobile ne doit pas déplacer la sélection.
  const onMouseMove = (e: MouseEvent) => onHover(index, e.screenX, e.screenY);
  const onClick = () => onActivate(index);
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault(); // jamais de menu contextuel
    onActivate(index);
  };

  return (
    <li
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={empty || undefined}
      aria-setsize={count}
      aria-posinset={index + 1}
      aria-labelledby={`${id}-title ${id}-sub`}
      className={`palette__row${selected ? ' is-selected' : ''}${empty ? ' is-empty' : ''}`}
      onMouseMove={onMouseMove}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <span className="palette__thumb">
        <CardVisual category={category} image={entry.image} />
      </span>
      <span className="palette__text">
        <span className="palette__title" id={`${id}-title`}>
          <span className="palette__title-text">{entry.title}</span>
          {entry.step && <span className="palette__step-tag">— Étape {entry.step.index}</span>}
          {entry.favorite && (
            <span className="palette__fav" title="Favori">
              <StarIcon filled />
              <span className="palette__sr">favori</span>
            </span>
          )}
        </span>
        <span className="palette__subtitle" id={`${id}-sub`}>
          {entry.subtitle}
        </span>
      </span>
      <span className="palette__preview" title={preview ?? undefined}>
        {preview ?? (entry.kind === 'farm' ? 'ouvrir le parcours' : 'rien à copier')}
      </span>
    </li>
  );
});
