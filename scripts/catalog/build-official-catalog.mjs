#!/usr/bin/env node
/**
 * Fabrique le catalogue livré (`resources/catalog.seed.json`) à partir des données extraites du
 * client du jeu (issue n°8). Rien n'est saisi à la main : chaque position vient des fichiers lus.
 *
 * Source : publication `v6.0_3.7.13.17` de github.com/ledouxm/dofus-sqlite (fichiers JSON par
 * classe de données et `i18n_fr.json`). Fichiers attendus dans <dossier> :
 *   dungeonsdata, hintsdata, mapsinformationdata, subareasdata, areasdata, worldmapsdata,
 *   jobsdata, breedsdata, monstersdata, questobjectivesdata, queststepsdata, npcsdata, itemsdata,
 *   i18n_fr (.json)
 *
 * Usage : node scripts/catalog/build-official-catalog.mjs <dossier> [sortie-du-manifeste-images]
 *
 * Règle des commandes : la commande du zaap le plus proche (référentiel `resources/zaaps.json`,
 * distance de Manhattan, même monde, ex aequo par nom puis identifiant : la règle de
 * `nearestZaaps`), puis `/travel X Y` vers la cible ; sur le zaap même, la commande du zaap
 * seule (`zaapTripCommand`). `tests/officialCatalog.test.ts` recalcule chaque commande.
 * Une cible dans un autre monde (Srambad, Xélorium…) n'a pas de zaap : `/travel X Y` seul, à
 * taper sur place. Un donjon d'un autre monde dont l'entrée est marquée sur la carte du Monde
 * des Douze devient une carte à deux étapes : l'entrée, puis le donjon dans ce monde.
 *
 * Zaaps : une entrée par zaap du référentiel `resources/zaaps.json`, sa commande telle quelle
 * (catégorie `zaap`, aucun `/travel`).
 *
 * Les images ne sont pas fabriquées ici : le manifeste dit, pour chaque fichier `images/…`,
 * quelle archive `images-*.zip` de la même publication et quel membre convertir, et
 * éventuellement quelle partie en garder (`crop`) (`scripts/catalog/convert-images.py`).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../../..');
const DATA_VERSION = 'v6.0_3.7.13.17';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage : node scripts/catalog/build-official-catalog.mjs <dossier des données> [manifeste]');
  process.exit(2);
}
const manifestPath = process.argv[3] ?? join(dir, 'images.manifest.json');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
/** Enregistrements d'un fichier de données (sérialisation Unity : `references.RefIds[].data`). */
const records = (name) => readJson(join(dir, `${name}.json`)).references.RefIds.map((r) => r.data);
const i18n = readJson(join(dir, 'i18n_fr.json'));
const text = (id) => {
  const t = i18n[String(id)];
  if (typeof t !== 'string' || t.trim() === '') throw new Error(`Texte ${id} introuvable`);
  return t.trim();
};
const byId = (list) => new Map(list.map((r) => [r.id, r]));

const fold = (s) =>
  s
    .replaceAll('œ', 'oe')
    .replaceAll('Œ', 'Oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// --- Données ---------------------------------------------------------------------------------
const maps = byId(records('mapsinformationdata'));
const subareas = byId(records('subareasdata'));
const areas = byId(records('areasdata'));
const worldmaps = byId(records('worldmapsdata'));
const hints = records('hintsdata');
const HINT = { classes: 1, auction: 2, workshops: 3, misc: 4, dungeons: 6 };

const zaapFile = readJson(join(ROOT, 'resources/zaaps.json'));
const zaaps = zaapFile.zaaps;

/**
 * Mondes du jeu dont les coordonnées sont celles d'un monde du référentiel des zaaps.
 * 10 (Village de la Canopée) et 38 (Village des Brigandins) recouvrent le Monde des Douze : les
 * zaaps de ces villages y figurent, aux mêmes coordonnées.
 */
const ZAAP_WORLD = new Map([
  [1, 'douze'],
  [2, 'incarnam'],
  [10, 'douze'],
  [38, 'douze'],
]);
/** Carte d'intérieur (`worldMap` -1) : ses coordonnées sont celles du lieu sur la carte du monde. */
const INDOOR = -1;

function place(subAreaId) {
  const sub = subareas.get(subAreaId);
  if (!sub) throw new Error(`Sous-zone ${subAreaId} inconnue`);
  const area = areas.get(sub.areaId);
  return { area: area ? text(area.nameId) : '', subarea: text(sub.nameId) };
}

/** Monde des zaaps d'une position d'intérieur : celui de sa zone (Incarnam), sinon les Douze. */
const indoorWorld = (subAreaId) => (place(subAreaId).area === 'Incarnam' ? 'incarnam' : 'douze');

// Même collateur que l'application (`src/features/shared/collator.ts`) : même départage des ex aequo.
const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const compareIds = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
function nearestZaap(world, x, y) {
  const list = zaaps
    .filter((z) => z.world === world)
    .map((z) => ({ z, d: Math.abs(z.x - x) + Math.abs(z.y - y) }))
    // Comparateur cohérent, comme l’exige `sort` : 0 quand les deux éléments sont le même zaap.
    .sort((a, b) => a.d - b.d || collator.compare(a.z.name, b.z.name) || compareIds(a.z.id, b.z.id));
  if (list.length === 0) throw new Error(`Aucun zaap dans le monde ${world}`);
  return list[0];
}

/** Commande d'une cible : `zaapTripCommand` (src/features/zaaps/zaaps.ts) sur le zaap le plus proche. */
function trip(world, x, y) {
  const { z, d } = nearestZaap(world, x, y);
  return d === 0 ? z.command : `${z.command};/travel ${x} ${y}`;
}

const images = {};
/** `crop` (facultatif) : [gauche, haut, droite, bas] en pixels du membre, la partie gardée. */
function image(name, archive, member, crop) {
  const file = `images/${name}.webp`;
  const known = images[file];
  if (known && (known.archive !== archive || known.member !== member || String(known.crop) !== String(crop))) {
    throw new Error(`Image ${file} en conflit`);
  }
  images[file] = crop ? { archive, member, crop } : { archive, member };
  return file;
}
const itemImage = (name, iconId) => image(name, 'images-item.zip', `2x/${iconId}.png`);

const destinations = [];
const ids = new Set();
function add(d) {
  if (ids.has(d.id)) throw new Error(`Identifiant en double : ${d.id}`);
  ids.add(d.id);
  destinations.push({ aliases: [], tags: [], enabled: true, sortOrder: 10, ...d });
}
const unique = (list, except = []) => {
  const seen = new Set(except.map(fold));
  return list.filter((s) => s && !seen.has(fold(s)) && seen.add(fold(s)));
};
/** Tags d'un lieu : `tags`, puis sa sous-zone, sans répéter la zone (champ à part) ni le nom. */
const placeTags = (tags, where, name = '') => unique([...tags, where.subarea], [where.area, name]);
const skipped = [];

/** Ville ou région affichée dans le nom : la région pour les capitales, sinon la sous-zone. */
const CITY_AREAS = new Set(['Bonta', 'Brâkmar', 'Astrub', 'Incarnam']);
const label = ({ area, subarea }) => (CITY_AREAS.has(area) ? area : subarea);

/** Position d'un indice de carte, ou `null` s'il est dans un monde sans zaap. */
function hintTarget(h) {
  const world = ZAAP_WORLD.get(h.worldMapId);
  return world ? { world, x: h.x, y: h.y } : null;
}

/**
 * Lieux marqués sur la carte du jeu (une entrée par indice). Plusieurs lieux de même nom au même
 * endroit (même étiquette) sont distingués par leurs coordonnées ; deux repères de même nom aux
 * mêmes coordonnées ne font qu'une entrée (le premier).
 */
function hintEntries(list, make) {
  const seen = new Set();
  const entries = list
    .map((h) => ({ h, where: place(h.subareaId), target: hintTarget(h) }))
    .filter((e) => {
      const name = text(e.h.nameId);
      if (!e.target) {
        skipped.push(`${name} (monde ${e.h.worldMapId}, ${e.h.x},${e.h.y}) : monde sans zaap`);
        return false;
      }
      const key = `${fold(name)}|${e.target.world}|${e.target.x},${e.target.y}`;
      if (seen.has(key)) {
        skipped.push(`${name} (${e.h.id}) : même lieu qu'un repère déjà retenu`);
        return false;
      }
      seen.add(key);
      return true;
    });
  const count = new Map();
  for (const e of entries) {
    const key = `${text(e.h.nameId)}|${label(e.where)}`;
    count.set(key, (count.get(key) ?? 0) + 1);
  }
  for (const e of entries) {
    const shared = count.get(`${text(e.h.nameId)}|${label(e.where)}`) > 1;
    const where = shared ? `${label(e.where)} ${e.h.x},${e.h.y}` : label(e.where);
    add(make(e.h, e.where, where, trip(e.target.world, e.target.x, e.target.y)));
  }
}

// --- Donjons ---------------------------------------------------------------------------------
const monsters = byId(records('monstersdata').map(({ id, nameId, gfxId }) => ({ id, nameId, gfxId })));
const dungeonHints = new Map(hints.filter((h) => h.categoryId === HINT.dungeons).map((h) => [fold(text(h.nameId)), h]));

for (const d of records('dungeonsdata')) {
  const name = text(d.nameId);
  const entrance = maps.get(d.entranceMapId);
  if (!entrance) throw new Error(`Entrée du donjon ${name} introuvable`);
  if (entrance.worldMap === INDOOR && entrance.posX === 0 && entrance.posY === 0) {
    // Les « Expéditions » : variantes de donjons existants, sans entrée sur une carte.
    skipped.push(`${name} : entrée sans position (0,0)`);
    continue;
  }
  const hint = dungeonHints.get(fold(name));
  const where = place(entrance.subAreaId);
  const bosses = d.bosses.Array.map((id) => monsters.get(id)).filter(Boolean);
  if (bosses.length === 0) {
    // Sans boss ni marque sur la carte : donjon absent du jeu jouable, rien à illustrer.
    skipped.push(`${name} : aucun boss`);
    continue;
  }

  let command;
  let twoStep = null;
  let zone = where.area;
  const world = ZAAP_WORLD.get(entrance.worldMap);
  const h = hint && hintTarget(hint);
  if (world) {
    command = trip(world, entrance.posX, entrance.posY);
  } else if (entrance.worldMap === INDOOR) {
    command = h ? trip(h.world, h.x, h.y) : trip(indoorWorld(entrance.subAreaId), entrance.posX, entrance.posY);
  } else {
    // Donjon dans un autre monde : son entrée sur la carte des Douze, s'il y en a une.
    const inside = `/travel ${entrance.posX} ${entrance.posY}`;
    const worldName = text(worldmaps.get(entrance.worldMap).nameId);
    zone = worldName;
    if (h) {
      command = trip(h.world, h.x, h.y);
      twoStep = inside;
    } else {
      command = inside;
    }
  }

  add({
    id: `officiel-donjon-${d.id}`,
    name,
    category: 'dungeon',
    zone,
    aliases: unique(bosses.map((b) => text(b.nameId)), [name]),
    tags: unique([`niveau ${d.optimalPlayerLevel}`, where.subarea, zone === where.area ? '' : where.area]),
    image: image(`donjon-${d.id}`, 'images-monster.zip', `2x/${bosses[0].gfxId}.png`),
    command,
    sortOrder: d.optimalPlayerLevel,
    ...(twoStep ? { twoStep: true, command2: twoStep } : {}),
  });
}

// --- Hôtels de vente -------------------------------------------------------------------------
/** Image par type d'hôtel de vente : l'icône d'un objet qu'on y vend (identifiant d'icône). */
const AUCTION_ICON = {
  ressources: 34009, // Blé
  'équipements': 6007, // Épée de Boisaille
  consommables: 12017, // Potion de Rappel
  runes: 78043, // Rune Fo
  'âmes': 85001, // Pierre d'âme pleine
  'créatures': 97020, // Dragodinde Amande
  'cosmétiques': 164133, // Costume de Guilde
};
hintEntries(
  hints.filter((h) => h.categoryId === HINT.auction),
  (h, where, at, command) => {
    const full = text(h.nameId);
    const kind = full.replace(/^Hôtel de vente des /, '');
    const icon = AUCTION_ICON[kind];
    if (!icon) throw new Error(`Hôtel de vente sans image : ${full}`);
    return {
      id: `officiel-hdv-${h.id}`,
      name: `HDV ${kind} · ${at}`,
      category: 'place',
      zone: where.area,
      aliases: [full],
      tags: placeTags(['hôtel de vente'], where),
      image: itemImage(`hdv-${slug(kind)}`, icon),
      command,
    };
  },
);

// --- Ateliers --------------------------------------------------------------------------------
const jobs = records('jobsdata').map((j) => ({ ...j, name: text(j.nameId) }));
/** Ateliers sans métier : l'icône d'un objet qu'on y fabrique. */
const WORKSHOP_ICON = {
  "Atelier d'emballage de cadeaux": 154015, // Emballage surprise
  "Atelier des fées d'artifice": 74030, // Fée d'Artifice Multicolore
};
hintEntries(
  hints.filter((h) => h.categoryId === HINT.workshops),
  (h, where, at, command) => {
    const full = text(h.nameId);
    const plural = full.replace(/^Atelier des /, '');
    const short = full.replace(/^Atelier (des |d')/, '');
    const job = jobs.find((j) => fold(`${j.name}s`) === fold(plural));
    let img;
    if (job) img = image(`metier-${slug(job.name)}`, 'images-job.zip', `2x/${job.iconId}.png`);
    else if (WORKSHOP_ICON[full]) img = itemImage(`atelier-${slug(short)}`, WORKSHOP_ICON[full]);
    else throw new Error(`Atelier sans image : ${full}`);
    return {
      id: `officiel-atelier-${h.id}`,
      // Nom court (la carte n'en montre que deux lignes) : le métier, puis le lieu.
      name: `${job ? job.name : capitalize(short)} · ${at}`,
      category: 'place',
      zone: where.area,
      aliases: [full],
      tags: placeTags(['atelier'], where),
      image: img,
      command,
    };
  },
);

// --- PNJ -------------------------------------------------------------------------------------
// Maîtres de classe : les temples marqués sur la carte.
const breeds = records('breedsdata').map((b) => ({ id: b.id, name: text(b.shortNameId) }));
hintEntries(
  hints.filter((h) => h.categoryId === HINT.classes),
  (h, where, _at, command) => {
    const full = text(h.nameId);
    const breed = breeds.find((b) => fold(full) === fold(`Temple ${b.name}`));
    if (!breed) throw new Error(`Temple sans classe : ${full}`);
    return {
      id: `officiel-temple-${slug(breed.name)}`,
      name: full,
      category: 'npc',
      zone: where.area,
      aliases: [breed.name, 'maître de classe'],
      tags: placeTags(['temple de classe'], where, full),
      image: image(`temple-${slug(breed.name)}`, 'images-class.zip', `godsOmega/LevelUp${breed.id}.png`),
      command,
    };
  },
);

// Banquiers et Almanax : les lieux marqués sur la carte.
const misc = hints.filter((h) => h.categoryId === HINT.misc);
hintEntries(
  misc.filter((h) => text(h.nameId) === 'Banque'),
  (h, where, at, command) => ({
    id: `officiel-banque-${h.id}`,
    name: `Banque · ${at}`,
    category: 'npc',
    zone: where.area,
    aliases: ['banquier'],
    tags: placeTags(['banque'], where),
    image: itemImage('banque', 100056), // Sac de Kamas
    command,
  }),
);
hintEntries(
  misc.filter((h) => text(h.nameId) === "Sanctuaire de l'Almanax"),
  (h, where, _at, command) => ({
    id: 'officiel-almanax',
    name: "Sanctuaire de l'Almanax",
    // Un lieu (livré en PNJ jusqu'à la 1.2.0 : une installation existante garde sa carte).
    category: 'place',
    zone: where.area,
    aliases: ['almanax', 'offrande'],
    tags: placeTags(['almanax'], where),
    image: itemImage('almanax', 23018), // Dolmanax
    command,
  }),
);

// PNJ de quête : ceux que les quêtes font rencontrer le plus souvent. Un objectif « Aller voir »,
// « Montrer à », « Ramener à », « Retourner voir » ou « Rapporter une âme à » (types 1, 2, 3, 9,
// 12 de `questobjectivetypesdata`) désigne le PNJ par `parameter0` et dit sur quelle carte le
// trouver. Un PNJ est retenu s'il figure dans au moins `MIN_NPC_QUESTS` quêtes distinctes ;
// sa position est la carte la plus citée par ces objectifs (ex aequo : la plus petite carte).
const NPC_OBJECTIVE_TYPES = new Set([1, 2, 3, 9, 12]);
const MIN_NPC_QUESTS = 3;
const QUEST_NPC_ORDER = 20;
/** PNJ toujours retenus, avec l'image choisie avant cette sélection (identifiants livrés stables). */
const NAMED_NPCS = new Map([
  [1901, ['kerubim-crepin', 157058]], // figurine Kerubim Crépin
  [914, ['otomai', 23030]], // Offrande d'Otomaï
]);

const objectives = records('questobjectivesdata');
const questOfStep = new Map(records('queststepsdata').map((st) => [st.id, st.questId]));
const npcRecords = byId(records('npcsdata').map(({ id, nameId }) => ({ id, nameId })));
const npcQuests = new Map();
const npcMaps = new Map();
for (const o of objectives) {
  if (!NPC_OBJECTIVE_TYPES.has(o.typeId)) continue;
  const npc = o.parameters.parameter0;
  if (!npcRecords.has(npc)) continue;
  if (!npcQuests.has(npc)) npcQuests.set(npc, new Set());
  npcQuests.get(npc).add(questOfStep.get(o.stepId) ?? `étape ${o.stepId}`);
  if (!o.mapId) continue;
  if (!npcMaps.has(npc)) npcMaps.set(npc, new Map());
  const count = npcMaps.get(npc);
  count.set(o.mapId, (count.get(o.mapId) ?? 0) + 1);
}

/**
 * Image d'un PNJ (les données extraites n'ont pas de portrait) : l'objet qui porte exactement son
 * nom (sa figurine), sinon le monstre qui porte exactement son nom, sinon l'icône des quêtes.
 */
/** Par nom normalisé, l'enregistrement de plus petit identifiant (noms sans texte ignorés). */
function firstByName(list) {
  const byName = new Map();
  for (const r of list) {
    const t = i18n[String(r.nameId)];
    if (typeof t !== 'string') continue;
    const key = fold(t.trim());
    if (!byName.has(key) || r.id < byName.get(key).id) byName.set(key, r);
  }
  return byName;
}
const itemByName = firstByName(records('itemsdata').map(({ id, nameId, iconId }) => ({ id, nameId, iconId })));
const monsterByName = firstByName(monsters.values());
/** Icônes d'objet qui ne montrent qu'une silhouette vide (pas d'illustration) : écartées. */
const PLACEHOLDER_ICONS = new Set([32154, 32159]);
function npcImage(npc, name) {
  const named = NAMED_NPCS.get(npc);
  if (named) return itemImage(named[0], named[1]);
  const item = itemByName.get(fold(name));
  if (item && !PLACEHOLDER_ICONS.has(item.iconId)) return itemImage(`pnj-${slug(name)}`, item.iconId);
  const monster = monsterByName.get(fold(name));
  if (monster) return image(`pnj-${slug(name)}`, 'images-monster.zip', `2x/${monster.gfxId}.png`);
  return image('pnj', 'images-uidarkstone.zip', 'hints/questPrincipale.png');
}

const npcCandidates = [...npcQuests.entries()]
  .map(([npc, quests]) => ({ npc, quests: quests.size, name: text(npcRecords.get(npc).nameId) }))
  .filter((c) => c.quests >= MIN_NPC_QUESTS || NAMED_NPCS.has(c.npc))
  // Plusieurs PNJ de même nom : celui des quêtes les plus nombreuses (puis le plus petit identifiant).
  .sort((a, b) => b.quests - a.quests || a.npc - b.npc);
const npcNamesTaken = new Set();
for (const { npc, name, quests } of npcCandidates) {
  const best = [...(npcMaps.get(npc) ?? new Map()).entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const map = best && maps.get(best[0]);
  if (!map) {
    if (NAMED_NPCS.has(npc)) throw new Error(`Position du PNJ ${npc} introuvable`);
    skipped.push(`PNJ ${name} (${npc}, ${quests} quêtes) : aucune carte`);
    continue;
  }
  const world = ZAAP_WORLD.get(map.worldMap) ?? (map.worldMap === INDOOR ? indoorWorld(map.subAreaId) : null);
  if (!world) {
    if (NAMED_NPCS.has(npc)) throw new Error(`PNJ ${npc} hors des mondes des zaaps`);
    skipped.push(`PNJ ${name} (${npc}, ${quests} quêtes) : monde ${map.worldMap} sans zaap`);
    continue;
  }
  if (npcNamesTaken.has(fold(name))) {
    skipped.push(`PNJ ${name} (${npc}, ${quests} quêtes) : nom déjà retenu`);
    continue;
  }
  npcNamesTaken.add(fold(name));
  const where = place(map.subAreaId);
  add({
    id: `officiel-pnj-${npc}`,
    name,
    category: 'npc',
    // PNJ de quête après les temples, banques et PNJ nommés (ordre d'affichage, puis du nom).
    ...(NAMED_NPCS.has(npc) ? {} : { sortOrder: QUEST_NPC_ORDER }),
    zone: where.area,
    tags: placeTags(['pnj'], where, name),
    image: npcImage(npc, name),
    command: trip(world, map.posX, map.posY),
  });
}

// --- Lieux-dits : transports et lieux publics ------------------------------------------------
// Repères de la carte du jeu, par icône (`gfx` de `hintsdata`, même icône que sur la carte :
// `hints/<gfx>.png`). Transports : toute la catégorie des transports, sauf les zaaps (catégorie
// à part). Lieux publics : une sélection ; sont laissés de côté les tavernes, attitudes, sorts,
// mini-jeux et passages entre deux cartes voisines.
const HINT_TRANSPORT = 9;
const PUBLIC_PLACES = new Map([
  [443, { tag: 'voyageurs' }], // Tour des Voyageurs, avant-postes
  [444, { tag: 'chasse au trésor', aliases: ['chasse au trésor', 'chasses aux trésors'] }], // Malle aux Trésors
  [429, { tag: 'kolizéum', aliases: ['koli', 'kolizéum'] }],
  [405, { tag: 'guilde' }], // Temple des guildes
  [476, { tag: 'guilde' }], // Hall de guilde
  [437, { tag: 'alliance' }], // Temple des alliances
  [418, { tag: 'métiers' }], // Hôtel des métiers
  [407, { tag: 'milice' }], // Milice, Shérif
  [406, { tag: 'kanojedo' }],
  [414, { tag: 'dojo' }],
  [416, { tag: 'édifice' }], // Tour des ordres, Hôtel de ville, palais
  [417, { tag: 'bibliothèque' }], // Bibliothèque, Tour des archives
  [411, { tag: 'arène' }],
  [403, { tag: 'église', aliases: ['mariage'] }],
  [419, { tag: 'enclos', aliases: ['élevage'] }],
]);
const ZAAP_GFX = 410;
/** Icônes absentes des images extraites : celle d'un repère voisin (475 Portail vers la Source → 447 portail). */
const GFX_FALLBACK = new Map([[475, 447]]);
const placeHints = hints.filter(
  (h) => (h.categoryId === HINT_TRANSPORT && h.gfx !== ZAAP_GFX) || (h.categoryId === HINT.misc && PUBLIC_PLACES.has(h.gfx)),
);
/** Nombre de repères de chaque nom (dans les mondes des zaaps) : un nom répété prend son lieu. */
const placeNameCount = new Map();
for (const h of placeHints) {
  if (!hintTarget(h)) continue;
  const n = fold(text(h.nameId));
  placeNameCount.set(n, (placeNameCount.get(n) ?? 0) + 1);
}
hintEntries(placeHints, (h, where, at, command) => {
  const full = text(h.nameId);
  const transport = h.categoryId === HINT_TRANSPORT;
  const extra = PUBLIC_PLACES.get(h.gfx);
  const gfx = GFX_FALLBACK.get(h.gfx) ?? h.gfx;
  return {
    id: `officiel-lieu-${h.id}`,
    name: placeNameCount.get(fold(full)) > 1 ? `${full} · ${at}` : full,
    category: 'place',
    zone: where.area,
    aliases: unique(extra?.aliases ?? [], [full]),
    tags: placeTags([transport ? 'transport' : extra.tag], where, full),
    image: image(`lieu-${gfx}`, 'images-uidarkstone.zip', `hints/${gfx}.png`),
    command,
  };
});

// --- Zaaps -----------------------------------------------------------------------------------
// Une carte par zaap du référentiel : sa commande telle quelle, sans /travel. Illustration : le
// zaap (moitié haute) de l'image « moyens de transport » du guide du jeu.
const zaapImage = image('zaap', 'images-guidebook.zip', 'moyendetransport_zaap-200x400.png', [0, 0, 200, 200]);
const worldNames = new Map(zaapFile.worlds.map((w) => [w.id, w.name]));
for (const z of zaaps) {
  add({
    id: `officiel-${z.id}`,
    name: z.name,
    category: 'zaap',
    zone: z.zone,
    tags: unique([z.world === 'douze' ? '' : worldNames.get(z.world)], [z.zone]),
    image: zaapImage,
    command: z.command,
  });
}

// --- Écriture --------------------------------------------------------------------------------
const order = { npc: 0, dungeon: 1, place: 2, zaap: 3, farm: 4 };
destinations.sort((a, b) => order[a.category] - order[b.category] || a.sortOrder - b.sortOrder || collator.compare(a.name, b.name));

const catalog = { schemaVersion: 4, destinations };
writeFileSync(join(ROOT, 'resources/catalog.seed.json'), `${JSON.stringify(catalog, null, 2)}\n`);
writeFileSync(manifestPath, `${JSON.stringify({ dataVersion: DATA_VERSION, images }, null, 2)}\n`);

const per = {};
for (const d of destinations) per[d.category] = (per[d.category] ?? 0) + 1;
console.log(`catalog.seed.json : ${destinations.length} entrées`, per);
console.log(`images : ${Object.keys(images).length} fichiers (manifeste : ${manifestPath})`);
console.log(`écartés : ${skipped.length}`);
for (const s of skipped) console.log(`  - ${s}`);
