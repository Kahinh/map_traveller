---
name: copy-rules
description: Règles de copie de Map Traveller — un seul texte copié par zone (jamais de /zaap, Dofus 3 passe seul par le zaap le plus proche), copie Farm position par position d'étape. À utiliser pour toute modification de src/features/commands, src/features/farm ou de leurs tests, et pour tout bug « mauvaise commande copiée ».
---

# copy-rules

Source de vérité : invariants 1 à 3 et 12 de `CLAUDE.md`, puis ce skill et les tests (`tests/copyRules.test.ts`, `tests/cardParts.test.ts`, `tests/farmRoute.test.ts`). Le cahier des charges des versions 0.x (`docs/archive/`) n'est plus qu'un historique.

## Invariants

1. Le champ `command` est du **texte brut** saisi par l'utilisateur. On ne le reconstruit jamais, on ne le normalise jamais.
2. **Copie** (`copyCommand`, clic gauche comme clic droit) : depuis Dofus 3, `/travel` passe de lui-même par le zaap le plus proche ; aucune commande copiée ne commence par `/zaap`. Si le **premier segment** (jusqu'au premier `;`) est une commande `/zaap` (frontière de mot : `/zaap` suivi d'un espace, d'une fin ou d'un `;` — pas `/zaapi`), ce segment **et** son `;` sont laissés de côté ; le reste est copié octet pour octet. Une commande réduite à `/zaap X Y` (ancienne carte Zaap) copie ce segment avec `/zaap` remplacé par `/travel`. Sinon : copie intégrale. Jamais de `replace` global sur `/zaap` ; jamais de réécriture sur disque (catalogues existants intacts).
3. **Zones** : `cardParts(d)` renvoie les zones (1 = `command`, 2 = `command2` pour une carte à deux étapes, PNJ et Donjons) et `partCommand(part)` applique la règle 2 à la commande de la zone. Ne jamais réécrire la règle ailleurs que dans `copyRules.ts`. Plus de variante avec / sans Zaap, plus de cas particulier pour les cartes Zaap.
4. Commande vide / blanche → `null` (rien copié, avertissement discret : `useCopyFeedback`, genre `warning`, et bulle d'état).
   - Le menu contextuel du navigateur est bloqué sur les cartes (`contextmenu` → `preventDefault`) ; un clic droit copie le même texte que le clic gauche.
5. **Farm** (`parseFarmRoute`, `farmStepCommand`) — le jeu n'enchaîne pas plusieurs `/travel` :
   - découpage en segments sur `;` en conservant le texte original de chaque segment ;
   - un `/zaap` initial éventuel (parcours d'avant Dofus 3) est mis à part (`zaapPrefix`) : ni une étape, ni copié ;
   - chaque `/travel X Y` est une étape avec un **indice** ; coordonnées = libellé uniquement ;
   - segments non reconnus → listés dans `issues`, jamais supprimés en silence ;
   - clic sur l'étape `i` → son seul segment, texte original sans blancs de bord (`farmStepCommand`) ;
   - raccourci global « position suivante » (`farmNextCopy`, fenêtre du parcours affichée) → la position qui suit la dernière cliquée (`farmStepCommand`), la première après la dernière, ou si aucune n'a été cliquée ; elle devient la position courante ;
   - coordonnées répétées : seul l'indice compte ;
   - clic gauche ou droit sur une carte Farm de la grille (ou ligne Farm de la palette) : ouvre la fenêtre du parcours (`open_farm`, `src/farm/`), toujours au premier plan, jamais de copie ; clic gauche ou droit sur une case : même action, copie immédiate, la fenêtre reste ouverte et la dernière case cliquée reste en évidence pour la session.
6. Multi-ligne : les retours à la ligne sont conservés tels quels ; ajouter un test pour tout nouveau cas inhabituel.

## Palette

`src/features/palette/` (issue n°11) : `cardEntries` = **une ligne par zone** de `cardParts` (étape 1, étape 2), chacune avec **un seul texte** (`text` = `partCommand(part)`, `null` si rien à copier). Entrée, clic gauche et clic droit copient ce texte ; plus de cases latérales, de `Ctrl+Entrée` ni de `←` `→`. Parcours Farm : **une seule ligne** (`farmEntry`, genre `farm`, `text` nul) ; Entrée ou clic ouvre la fenêtre du parcours puis masque la palette. Touche Entrée (issue n°24) : `enterChoice` (`src/features/palette/enter.ts`) décide sur la **valeur du champ** au moment de la touche ; si elle diffère de la requête des résultats affichés, la recherche est refaite de façon synchrone et sa première ligne est copiée (jamais une ligne d'une requête plus ancienne). Champ vide → rien ; `e.repeat` ignoré ; une seule copie à la fois (`createCopyGate`).

## Procédure

1. Écrire/adapter d'abord le test dans `tests/` (Vitest), à partir des exemples **fictifs** du cahier des charges.
2. Modifier la fonction pure.
3. `npm test` + `npm run typecheck`.
4. Vérifier qu'aucun caractère n'est perdu : pour une commande sans zaap, `copyCommand(command) === command`.
