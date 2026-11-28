// Autoprueba sin DOM: node tests/sim.test.mjs
import assert from 'node:assert/strict';
import { newGame, serialize, deserialize, isDead, passTime, inPlayArea, FRONT_STOP_LAT, equippedEffect, weaponInfo, migrate, buildingAt, spotsOf, cityAt } from '../js/state.js';
import { LOCATIONS, CITY_TEMPLATES, LEGACY_BUILDING_IDS, genBuildings, CITY_RADIUS_KM, buildingSpots } from '../js/data/locations.js';
import { ITEMS } from '../js/data/items.js';
import { haversineKm, travel, rest, tripInfo, routeRadiation } from '../js/engine/travel.js';
import { RECIPES } from '../js/data/recipes.js';
import { EVENTS } from '../js/data/events.js';
import { startEvent, rollEvent, resolveEvent, choiceBlock, foesText } from '../js/engine/events.js';
import { craft, missing } from '../js/engine/crafting.js';
import { ENEMIES } from '../js/data/enemies.js';
import { startCombat, hitChance, coverOf, reachable, moveTo, shoot, melee, heal, flee, endTurn, alive, dist, meleeDamage, gun, healItems, COLS, ROWS, AP } from '../js/engine/combat.js';
import { searchBuilding, searchWild, wildKey, useItem, addItem, hasItem, dropItem, totalWeight, pesoMaxOf, toggleEquip, canEquip } from '../js/engine/inventory.js';

// Pararse en un edificio de la ciudad actual (sin caminar: para probar el saqueo aislado).
const at = (g, id) => { g.player.pos = [...spotsOf(g, LOCATIONS[g.player.currentLocationId])[id]]; return g; };

// Datos coherentes
for (const l of Object.values(LOCATIONS)) {
  l.connections.forEach((c) => assert.ok(LOCATIONS[c]?.connections.includes(l.id), `ruta ${l.id}-${c}`));
  l.buildings.forEach((b) => b.lootPool.forEach(([id]) => assert.ok(ITEMS[id], id)));
}
assert.equal(Object.keys(ITEMS).length, 20);
for (const r of Object.values(RECIPES)) for (const part of [r.needs, r.tools || {}, r.makes]) for (const id in part) assert.ok(ITEMS[id], `${r.id}: ${id}`);
assert.ok(Math.abs(haversineKm(LOCATIONS.juarez.coords, LOCATIONS.villa_ahumada.coords) - 120) < 5);

// Reglas
let s = newGame();
passTime(s, 1, { biome: 'desierto' });
assert.equal(s.player.stats.sed, 75 - 4.5);
assert.equal(s.player.stats.hambre, 78.5);
s.world.weather = 'calor_extremo';
passTime(s, 1, { biome: 'desierto' });
assert.equal(s.player.stats.sed, 75 - 4.5 - 4.5 * 1.25);
s.world.hour = 23.5; passTime(s, 1);
assert.equal(s.world.day, 2); assert.equal(s.world.radiationFrontLat, 31.95);

// El frente se detiene en FRONT_STOP_LAT
s = newGame(); for (let d = 0; d < 30; d++) { s.world.hour = 23.9; passTime(s, 0.2, { lat: 20, baseRadiation: 0 }); }
assert.equal(s.world.radiationFrontLat, FRONT_STOP_LAT);

// Inicio: 2 latas y linterna
s = newGame();
assert.ok(s.player.inventory.some((i) => i.itemId === 'lata_frijoles' && i.qty === 2));
assert.ok(s.player.inventory.some((i) => i.itemId === 'linterna'));
assert.equal(s.player.equipped.light, 'linterna'); // empieza equipada

// Linterna: mejor búsqueda; de noche sin ella, la mitad
const findRate = (withLight, hour) => {
  let ok = 0;
  for (let k = 0; k < 2000; k++) {
    const g = newGame(); g.world.hour = hour;
    if (!withLight) { g.player.inventory = g.player.inventory.filter((i) => i.itemId !== 'linterna'); g.player.equipped.light = null; }
    if (searchBuilding(at(g, 'juarez_tienda_0'), 'juarez_tienda_0').found.length) ok++;
  }
  return ok / 2000;
};
const dia = findRate(false, 10), luz = findRate(true, 10), noche = findRate(false, 22), nocheLuz = findRate(true, 22);
assert.ok(Math.abs(dia - 0.75) < 0.04 && Math.abs(luz - 0.85) < 0.04, `${dia} ${luz}`);
assert.ok(Math.abs(noche - 0.375) < 0.04 && Math.abs(nocheLuz - 0.85) < 0.04, `${noche} ${nocheLuz}`);

// Mochila amplía peso
s = newGame(); addItem(s, 'mochila_ligera');
toggleEquip(s, s.player.inventory.findIndex((i) => i.itemId === 'mochila_ligera'));
assert.equal(pesoMaxOf(s), 35);

// Rad 100 es letal; sed 0 duplica el daño
s = newGame(); s.player.stats.radiacion = 100; s.player.stats.sed = 0; passTime(s, 1, { lat: 31, baseRadiation: 0 });
assert.equal(s.player.stats.salud, 40 - 4 - 2);

// Pistola + munición ahuyentan al grupo hostil (opción "Disparar" de la emboscada)
s = newGame(); addItem(s, 'pistola_9mm'); addItem(s, 'municion_9mm', 5);
toggleEquip(s, s.player.inventory.findIndex((i) => i.itemId === 'pistola_9mm'));
startEvent(s, 'emboscada');
assert.ok(resolveEvent(s, 0).ok);
assert.equal(s.player.stats.salud, 100);
assert.ok(s.player.inventory.find((i) => i.itemId === 'municion_9mm').qty < 5);

// Campo traviesa: se puede ir a nodos sin carretera, más lento que por carretera
s = newGame();
const road = tripInfo(s, 'villa_ahumada'), off = tripInfo(s, 'el_sueco');
assert.ok(!road.offroad && off.offroad);
assert.ok(off.hours / off.km > road.hours / road.km);
addItem(s, 'agua_purificada', 28); addItem(s, 'lata_frijoles', 20);
const rnd2 = Math.random; Math.random = () => 0.99; // sin incidentes: solo probamos el desplazamiento
assert.ok(travel(s, 'el_sueco').ok); Math.random = rnd2;
assert.equal(s.player.currentLocationId, 'el_sueco');
assert.equal(travel(s, 'el_sueco').ok, false);

// Un muerto no revive con un botiquín
s = newGame(); addItem(s, 'botiquin'); s.player.stats.salud = 0;
useItem(s, s.player.inventory.findIndex((i) => i.itemId === 'botiquin'));
assert.equal(s.player.stats.salud, 0);

// Movimiento libre: a un punto en campo abierto y de vuelta a un nodo
s = newGame(); addItem(s, 'agua_purificada', 20); addItem(s, 'lata_frijoles', 10);
const rnd3 = Math.random; Math.random = () => 0.99;
const punto = [31.2, -106.0];
assert.ok(travel(s, punto).ok);
assert.equal(s.player.currentLocationId, null); assert.deepEqual(s.player.pos, punto);
assert.equal(searchBuilding(s, 'juarez_tienda_0').ok, false); // en campo abierto no hay edificios
rest(s, 1); // el tiempo corre con el terreno del nodo más cercano
assert.ok(travel(s, [31.70, -106.43]).ok); // a menos de 5 km de Juárez: llega al nodo
assert.equal(s.player.currentLocationId, 'juarez');
Math.random = rnd3;
assert.equal(travel(s, [20, -99]).ok, false); // fuera de la zona jugable
assert.ok(tripInfo(s, [20, -99]).blocked);

// No acampa 8 h si la energía alcanza para el último tramo
s = newGame(); s.player.currentLocationId = null; s.player.pos = [31.68, -106.42]; s.player.stats.energia = 3;
const r4 = travel(s, 'juarez');
assert.ok(r4.ok && r4.hours < 1, `tardó ${r4.hours} h`);

// Zona jugable sin mar (suroeste) y la esquina de Sinaloa fuera
assert.equal(inPlayArea([23.5, -107.2]), false);
for (const l of Object.values(LOCATIONS)) assert.ok(inPlayArea(l.coords), l.id);

// Partida vieja sin 'pos': se migra desde el nodo
const vieja = JSON.parse(serialize(newGame())); delete vieja.player.pos; vieja.player.currentLocationId = 'chihuahua';
assert.deepEqual(deserialize(JSON.stringify(vieja)).player.pos, LOCATIONS.chihuahua.coords);
const fuera = JSON.parse(serialize(newGame())); fuera.player.pos = [0, 0];
assert.equal(deserialize(JSON.stringify(fuera)), null);

// Guardado
assert.deepEqual(deserialize(serialize(s)), s);
assert.equal(deserialize('{"version":"x"}'), null);
assert.equal(deserialize('no json'), null);
const noWeather = JSON.parse(serialize(s)); delete noWeather.world.weather;
assert.equal(deserialize(JSON.stringify(noWeather)), null);

// ---------- Ciudades por tamaño (2A/2B) ----------
const withRandom = (v, fn) => { const r = Math.random; Math.random = () => v; try { return fn(); } finally { Math.random = r; } };
const sizeOf = (n) => Object.values(CITY_TEMPLATES[n]).reduce((x, y) => x + y, 0);
assert.deepEqual(['hamlet', 'town', 'city', 'metro'].map(sizeOf), [2, 5, 10, 21]);
for (const l of Object.values(LOCATIONS)) {
  assert.ok(CITY_TEMPLATES[l.citySize], `${l.id} sin citySize`);
  assert.ok(l.buildings.length >= sizeOf(l.citySize), `${l.id}: menos edificios que su plantilla`);
  for (const [type, name] of l.localBuildings) assert.ok(l.buildings.some((b) => b.type === type && b.name === name), `${l.id} perdió "${name}"`);
}
const allIds = Object.values(LOCATIONS).flatMap((l) => l.buildings.map((b) => b.id));
assert.equal(new Set(allIds).size, allIds.length, 'ids de edificio repetidos');
// El agua del desierto no se pierde con la plantilla de caserío
assert.ok(LOCATIONS.villa_ahumada.buildings.some((b) => b.type === 'purificadora'));
assert.ok(LOCATIONS.el_sueco.buildings.some((b) => b.type === 'purificadora'));
// Tipos locales fuera de la plantilla se agregan; si se acaban los nombres, se numeran
assert.equal(genBuildings('x', 'hamlet', [['taller', 'Taller agrícola']]).length, 3);
assert.equal(genBuildings('x', 'metro').some((b) => / 2$/.test(b.name)), false); // la metro tiene nombres de sobra
assert.equal(genBuildings('x', 'metro', [['casa', 'X']]).find((b) => b.id === 'x_casa_6'), undefined); // 6 casas: índices 0–5
assert.equal(genBuildings('x', 'hamlet', [['casa', 'A'], ['casa', 'B'], ['casa', 'C']]).filter((b) => b.type === 'casa').length, 3);
// Migración de ids viejos: conserva el progreso, descarta lo inexistente, respeta 'wild:'
for (const [oldId, newId] of Object.entries(LEGACY_BUILDING_IDS)) assert.ok(allIds.includes(newId), `${oldId} → ${newId}`);
const legacy = JSON.parse(serialize(newGame()));
legacy.exploredBuildings = { juarez_oxxo: 60, chi_militar: 100, fantasma_1: 40, 'wild:30.20,-105.60': 22 };
assert.deepEqual(deserialize(JSON.stringify(legacy)).exploredBuildings, { juarez_tienda_0: 60, chihuahua_militar_0: 100, 'wild:30.20,-105.60': 22 });
assert.equal(LOCATIONS.juarez.buildings.find((b) => b.id === 'juarez_militar_0').name, 'Puesto fronterizo');
// Edificios militares: más peligro (danger 3 × 1.5 × 3% = 13.5% vs 9% en una tienda)
const incidentAt = (id) => { const g = at(newGame(), id); return withRandom(0.12, () => searchBuilding(g, id)).event !== null; };
assert.equal(incidentAt('juarez_militar_0'), true);
assert.equal(incidentAt('juarez_tienda_0'), false);

// ---------- Edificios en el mapa (0.4.0) ----------
// Posiciones: fijas por semilla, distintas entre semillas, dentro del radio y separadas
for (const l of Object.values(LOCATIONS)) {
  const a = buildingSpots(123, l), b = buildingSpots(124, l), R = CITY_RADIUS_KM[l.citySize];
  assert.deepEqual(Object.keys(a).sort(), l.buildings.map((x) => x.id).sort());
  assert.notDeepEqual(a, b, `${l.id}: misma posición con otra semilla`);
  const pts = Object.values(a);
  for (const p of pts) {
    assert.ok(haversineKm(p, l.coords) <= R + 0.01 && inPlayArea(p), `${l.id} fuera del radio`);
    assert.equal(cityAt(p)?.id, l.id);
  }
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) assert.ok(haversineKm(pts[i], pts[j]) > 0.06, `${l.id}: edificios encimados`);
}
assert.deepEqual(buildingSpots(123, LOCATIONS.chihuahua), buildingSpots(123, LOCATIONS.chihuahua));
// Se busca solo parado en el edificio; caminar hasta él cuesta minutos, por calles (no campo traviesa) y sigues en la ciudad
s = newGame();
assert.equal(buildingAt(s), null); // llegas al centro
assert.match(searchBuilding(s, 'juarez_tienda_0').msg, /camina hasta/);
const spot = spotsOf(s, LOCATIONS.juarez).juarez_tienda_0;
assert.equal(tripInfo(s, spot).offroad, false);
const hop = withRandom(0.99, () => travel(s, spot));
assert.ok(hop.ok && hop.local && hop.hours > 0 && hop.hours < 0.6, JSON.stringify(hop));
assert.equal(s.player.currentLocationId, 'juarez');
assert.equal(buildingAt(s)?.id, 'juarez_tienda_0');
assert.ok(searchBuilding(s, 'juarez_tienda_0').ok);
assert.equal(searchBuilding(s, 'juarez_casa_0').ok, false); // otro edificio: hay que caminar
assert.ok(withRandom(0.99, () => travel(s, 'villa_ahumada')).ok); // desde un edificio se sale por la carretera
// La semilla se guarda; una partida vieja recibe una
s = newGame();
assert.equal(deserialize(serialize(s)).world.seed, s.world.seed);
const sinSemilla = JSON.parse(serialize(s)); delete sinSemilla.world.seed;
assert.ok(Number.isInteger(deserialize(JSON.stringify(sinSemilla)).world.seed));

// ---------- Preparación Fase 2 ----------
const supplied = (g) => { addItem(g, 'agua_purificada', 30); addItem(g, 'lata_frijoles', 15); return g; };

// Estimación de radiación en ruta: cerca del valor real, y avisa de la zona del frente y de >50
s = newGame();
const est = tripInfo(s, 'villa_ahumada');
assert.ok(est.rad > 0 && !est.frontZone);
s.world.radiationFrontLat = 31.0; assert.ok(tripInfo(s, 'villa_ahumada').frontZone, 'Juárez queda al norte del frente');
s = newGame(); s.player.stats.radiacion = 45; assert.ok(tripInfo(s, 'villa_ahumada').radArrival > 50);
s = supplied(newGame());
const r0 = s.player.stats.radiacion, estRad = tripInfo(s, 'villa_ahumada').rad;
withRandom(0.99, () => travel(s, 'villa_ahumada'));
const realRad = s.player.stats.radiacion - r0;
assert.ok(Math.abs(estRad - realRad) <= Math.max(2, realRad * 0.2), `estimado ${estRad} vs real ${realRad}`);
assert.equal(routeRadiation(newGame(), [26, -105], [25, -105], 10).frontZone, false);

// Llegada a Durango: victoria solo la primera vez; la bandera se migra a false
s = supplied(newGame()); s.player.currentLocationId = 'rodeo'; s.player.pos = [...LOCATIONS.rodeo.coords];
assert.equal(s.reachedDurango, false);
assert.equal(withRandom(0.99, () => travel(s, 'durango')).victory, true);
assert.equal(s.reachedDurango, true);
withRandom(0.99, () => travel(s, 'rodeo'));
assert.equal(withRandom(0.99, () => travel(s, 'durango')).victory, false);
const sinBandera = JSON.parse(serialize(newGame())); delete sinBandera.reachedDurango;
assert.equal(deserialize(JSON.stringify(sinBandera)).reachedDurango, false);
assert.equal(migrate({ player: { currentLocationId: 'juarez' } }).player.pos.length, 2);

// Registrar entorno: solo en campo abierto, limitado por celda de 0.05°
s = newGame();
assert.equal(searchWild(s).ok, false); // en un nodo hay edificios
s.player.currentLocationId = null; s.player.pos = [30.2, -105.6];
const key = wildKey(s.player.pos);
assert.equal(key, 'wild:30.20,-105.60');
let n = 0;
withRandom(0.5, () => { while (searchWild(s).ok) { n++; s.player.stats.energia = 100; s.player.stats.salud = 100; } });
assert.equal(s.exploredBuildings[key], 100);
assert.ok(n >= 3 && n <= 5, `${n} búsquedas`);
assert.equal(searchWild(s).ok, false); // celda agotada
s.player.pos = [30.4, -105.6]; s.player.stats.energia = 100;
assert.ok(withRandom(0.5, () => searchWild(s)).ok); // otra celda sí se puede

// Helpers genéricos por effects (sin ids en el motor)
s = newGame();
assert.equal(equippedEffect(s, 'nightSpeed'), 0.85);
assert.equal(equippedEffect(s, 'searchBonus'), 0.1);
// La linterna solo cuenta equipada, y va al slot 'light' (no al de mochila)
const iLinterna = () => s.player.inventory.findIndex((i) => i.itemId === 'linterna');
toggleEquip(s, iLinterna());
assert.equal(s.player.equipped.light, null); assert.equal(equippedEffect(s, 'nightSpeed'), 0);
toggleEquip(s, iLinterna());
assert.equal(s.player.equipped.light, 'linterna'); assert.equal(s.player.equipped.backpack, null);
assert.equal(canEquip('linterna'), 'light'); assert.equal(canEquip('mochila_ligera'), 'backpack');
assert.equal(canEquip('pistola_9mm'), 'weapon'); assert.equal(canEquip('agua_purificada'), null);
// Tirar la linterna equipada libera el slot
dropItem(s, iLinterna());
assert.equal(s.player.equipped.light, null); assert.equal(equippedEffect(s, 'nightSpeed'), 0);
assert.equal(weaponInfo(s), null);
addItem(s, 'pistola_9mm'); addItem(s, 'municion_9mm', 5);
toggleEquip(s, s.player.inventory.findIndex((i) => i.itemId === 'pistola_9mm'));
assert.deepEqual([weaponInfo(s).ammoId, weaponInfo(s).ammo], ['municion_9mm', 5]);

// Guardado antiguo sin slot 'light': se equipa la linterna que llevaba (o null si no tenía)
const sinLuz = JSON.parse(serialize(newGame())); delete sinLuz.player.equipped.light;
assert.equal(deserialize(JSON.stringify(sinLuz)).player.equipped.light, 'linterna');
sinLuz.player.inventory = sinLuz.player.inventory.filter((i) => i.itemId !== 'linterna');
assert.equal(deserialize(JSON.stringify(sinLuz)).player.equipped.light, null);

// Guardado antiguo con el frente al sur del límite: no se sube de vuelta a 29.0
const viejo = JSON.parse(serialize(newGame())); viejo.world.radiationFrontLat = 28.5;
s = deserialize(JSON.stringify(viejo)); s.world.hour = 23.9;
passTime(s, 0.2, { lat: 20, baseRadiation: 0 });
assert.equal(s.world.day, 2); assert.equal(s.world.radiationFrontLat, 28.5);

// ---------- Fase 2: crafteo ----------
const qty = (g, id) => g.player.inventory.reduce((n, e) => n + (e.itemId === id ? e.qty : 0), 0);
// Vendas: consume ingredientes, entrega el resultado y pasa el tiempo
s = newGame(); addItem(s, 'tela_limpia', 1); addItem(s, 'cinta_adhesiva', 1);
assert.ok(craft(s, 'vendas').ok);
assert.deepEqual([qty(s, 'tela_limpia'), qty(s, 'cinta_adhesiva'), qty(s, 'venda'), s.world.hour], [0, 0, 3, 8.25]);
assert.equal(craft(s, 'vendas').ok, false); // ya no alcanza
assert.deepEqual(missing(s, 'vendas'), ['Tela limpia 0/1', 'Cinta adhesiva 0/1']);
// Fogata: estado del lugar; hervir agua solo junto a ella
s = newGame(); addItem(s, 'agua_sucia', 3); addItem(s, 'lena', 2); addItem(s, 'encendedor');
assert.equal(craft(s, 'hervir_agua').ok, false);
assert.ok(craft(s, 'fogata').ok);
assert.equal(qty(s, 'lena'), 0);
assert.equal(s.player.inventory.find((i) => i.itemId === 'encendedor').durability, 90); // herramienta: se desgasta, no se consume
assert.ok(craft(s, 'hervir_agua').ok);
assert.deepEqual([qty(s, 'agua_sucia'), qty(s, 'agua_purificada')], [2, 3]);
const fogataPos = s.player.pos; s.player.pos = [31.5, -106.4];
assert.equal(craft(s, 'hervir_agua').ok, false); // en otro lugar no hay fogata
s.player.pos = fogataPos; passTime(s, 8);
assert.equal(craft(s, 'hervir_agua').ok, false); // se apagó (8 h)
// Dormir junto a la fogata recupera más salud
const sleepGain = (fire) => {
  const g = newGame(); g.player.stats.salud = 50; addItem(g, 'lena', 2); addItem(g, 'encendedor');
  if (fire) craft(g, 'fogata'); else passTime(g, 0.5);
  g.player.stats.hambre = g.player.stats.sed = 100; rest(g, 8); return g.player.stats.salud;
};
assert.equal(sleepGain(true) - sleepGain(false), 8);
// Filtro casero: 4 usos y se agota
s = newGame(); addItem(s, 'tela_limpia'); addItem(s, 'carbon_activado'); addItem(s, 'chatarra'); addItem(s, 'agua_sucia', 5);
assert.ok(craft(s, 'filtro_casero').ok);
for (let k = 0; k < 4; k++) assert.ok(craft(s, 'filtrar_agua').ok);
assert.equal(qty(s, 'filtro_casero'), 0);
assert.equal(craft(s, 'filtrar_agua').ok, false);
// Guardado: la fogata sobrevive; partidas viejas sin fogata ni durabilidad se migran
s = newGame(); addItem(s, 'lena', 2); addItem(s, 'encendedor'); craft(s, 'fogata');
assert.deepEqual(deserialize(serialize(s)), s);
const sinFogata = JSON.parse(serialize(newGame())); delete sinFogata.world.fire; delete sinFogata.player.inventory[0].durability;
const migrada = deserialize(JSON.stringify(sinFogata));
assert.equal(migrada.world.fire, null); assert.equal(migrada.player.inventory[0].durability, 100);
const malaFogata = JSON.parse(serialize(newGame())); malaFogata.world.fire = { pos: 'x' };
assert.equal(deserialize(JSON.stringify(malaFogata)), null);

// ---------- Fase 2: eventos narrativos ----------
// Datos: ítems válidos y la última opción de cada evento siempre se puede elegir (aun con el inventario vacío)
const vacio = newGame(); vacio.player.inventory = []; vacio.player.equipped.light = null;
for (const e of Object.values(EVENTS)) {
  assert.ok(['saqueo', 'ruta'].includes(e.context) && e.weight > 0, e.id);
  for (const fx of [e.fx, ...(e.choices || []).map((c) => c.fx)].filter(Boolean)) for (const id in fx.items || {}) assert.ok(ITEMS[id], `${e.id}: ${id}`);
  if (e.choices) assert.equal(choiceBlock(vacio, e.choices.at(-1)), null, `${e.id}: sin salida`);
}
// Sin arma no se puede disparar; huir cuesta salud y energía
s = newGame(); startEvent(s, 'emboscada');
assert.ok(choiceBlock(s, EVENTS.emboscada.choices[0]));
assert.equal(resolveEvent(s, 0).ok, false);
assert.equal(searchBuilding(at(s, 'juarez_tienda_0'), 'juarez_tienda_0').ok, false); // con un evento pendiente no se saquea
assert.equal(travel(s, 'villa_ahumada').ok, false); // ni se viaja
assert.ok(resolveEvent(s, 3).ok); // Correr
assert.deepEqual([s.player.stats.salud, s.player.stats.energia, s.pendingEvent], [88, 90, null]);
assert.equal(resolveEvent(s, 0).ok, false); // ya no hay nada que decidir
// Viajero: darle agua pide tenerla y la cambia por una venda
s = newGame(); startEvent(s, 'viajero');
assert.ok(resolveEvent(s, 0).ok);
assert.deepEqual([qty(s, 'agua_purificada'), qty(s, 'venda')], [1, 2]);
// Saqueadores: entregar provisiones quita hasta 2 consumibles
s = newGame(); startEvent(s, 'saqueadores'); resolveEvent(s, 2);
assert.equal(qty(s, 'agua_purificada') + qty(s, 'lata_frijoles'), 2);
// Un estado que ya tienes no se repite
s = newGame(); s.player.conditions.push('sangrado');
for (let k = 0; k < 200; k++) { const g = JSON.parse(serialize(s)); assert.notEqual(rollEvent(g, 'saqueo').id, 'vidrio'); }
// Un evento con decisión en ruta detiene el viaje en campo abierto; luego se puede seguir
const withSeq = (seq, fn) => { const r = Math.random; let k = 0; Math.random = () => (k < seq.length ? seq[k++] : 0.99); try { return fn(); } finally { Math.random = r; } };
s = supplied(newGame());
const r5 = withSeq([0.001, 0.6], () => travel(s, 'villa_ahumada')); // incidente en la 1.ª hora; 0.6 → emboscada
assert.ok(r5.ok && r5.interrupted, JSON.stringify(r5));
assert.equal(s.player.currentLocationId, null);
assert.ok(s.player.pos[0] < LOCATIONS.juarez.coords[0] && s.player.pos[0] > LOCATIONS.villa_ahumada.coords[0]);
assert.deepEqual({ ...s.pendingEvent, foes: undefined }, { id: 'emboscada', dest: 'villa_ahumada', site: null, foes: undefined });
assert.ok(s.pendingEvent.foes.length >= 1);
assert.deepEqual(deserialize(serialize(s)), s); // el evento pendiente se guarda
assert.equal(tripInfo(s, 'villa_ahumada').offroad, false); // sigues en la carretera
assert.equal(tripInfo(s, 'el_sueco').offroad, true);
assert.equal(resolveEvent(s, 3).dest, 'villa_ahumada');
assert.ok(withRandom(0.99, () => travel(s, 'villa_ahumada')).ok);
assert.equal(s.player.currentLocationId, 'villa_ahumada');
// Guardado: sin pendingEvent se migra a null; un id inválido se rechaza
const sinEvento = JSON.parse(serialize(newGame())); delete sinEvento.pendingEvent;
assert.equal(deserialize(JSON.stringify(sinEvento)).pendingEvent, null);
const malEvento = JSON.parse(serialize(newGame())); malEvento.pendingEvent = { id: 'corte', dest: null }; // sin opciones
assert.equal(deserialize(JSON.stringify(malEvento)), null);

// ---------- Fase 3: combate táctico ----------
for (const e of Object.values(ENEMIES)) e.loot.forEach(([id]) => assert.ok(ITEMS[id], `${e.id}: ${id}`));
assert.equal(canEquip('cuchillo'), null); // el cuchillo no se equipa: cuenta con llevarlo
// Pelear: sin requisitos; resolveEvent devuelve con qué abrir el combate (site = tipo de edificio)
s = newGame(); startEvent(s, 'saqueadores', null, 'militar');
assert.equal(choiceBlock(s, EVENTS.saqueadores.choices[1]), null);
const grupo = s.pendingEvent.foes; // sorteado al aparecer: Juárez (peligro 3) → 2–3
assert.ok(grupo.length >= 2 && grupo.length <= 3 && grupo.every((f) => ENEMIES[f]));
assert.deepEqual(resolveEvent(s, 1).combat, { context: 'saqueo', site: 'militar', dest: null, foes: grupo });
assert.deepEqual(startCombat(newGame(), { foes: grupo }).foes.map((f) => f.type), grupo); // pelea contra los anunciados
assert.equal(foesText(['saqueador', 'perro', 'saqueador']), '2 saqueadores y 1 perro');
assert.equal(foesText(['perro']), '1 perro');
startEvent(s, 'corte'); assert.equal(s.pendingEvent, null); // simple: no queda pendiente
startEvent(s, 'viajero'); assert.equal(s.pendingEvent.foes, null); // sin opción Pelear: sin grupo
const sinGrupo = JSON.parse(serialize(s)); delete sinGrupo.pendingEvent.foes; // guardado 0.3.0
assert.equal(deserialize(JSON.stringify(sinGrupo)).pendingEvent.foes, null);
sinGrupo.pendingEvent.foes = ["dragon"]; assert.equal(deserialize(JSON.stringify(sinGrupo)), null);
s.pendingEvent = null;
assert.equal(s.pendingEvent, null);
// Arranque: tú en la columna 0, ellos en las 3 últimas; cantidad según el peligro (Juárez: 3 → 2–3); militares solo en edificios militares
for (let k = 0; k < 300; k++) {
  const c = startCombat(newGame(), { context: 'saqueo', site: k % 2 ? 'militar' : 'casa' });
  assert.ok(c.foes.length >= 2 && c.foes.length <= 3, `${c.foes.length}`);
  assert.equal(c.you.x, 0); assert.equal(c.you.ap, AP);
  assert.ok(c.foes.every((f) => f.x >= COLS - 3 && f.y < ROWS && (k % 2 || f.type !== 'militar')));
  assert.ok(Object.keys(c.cover).every((p) => !c.foes.some((f) => `${f.x},${f.y}` === p)));
}
// Acierto: 90% − 7% por casilla − cobertura (media 25%, total 50%) del lado del tirador
const arena = (foes, cover = {}) => ({ context: 'ruta', site: null, dest: null, you: { x: 0, y: 0, ap: AP }, foes, cover, log: [], over: null, loot: [] });
let c = arena([{ type: 'saqueador', hp: 40, x: 3, y: 0 }]);
assert.equal(+hitChance(c, c.you, c.foes[0]).toFixed(2), 0.69);
c.cover['2,0'] = 1; assert.equal(+hitChance(c, c.you, c.foes[0]).toFixed(2), 0.44);
c.cover['4,0'] = 2; assert.equal(coverOf(c, c.foes[0], c.you), 1); // la del otro lado no cuenta
c.cover['2,1'] = 2; assert.equal(coverOf(c, c.foes[0], c.you), 2);
// Movimiento: 1 AP por casilla en 8 direcciones; la cobertura total bloquea el paso, la media no
c = arena([{ type: 'saqueador', hp: 40, x: 7, y: 5 }], { '1,0': 2, '1,1': 2, '0,1': 1 });
assert.equal(reachable(c).get('0,1'), 1);
assert.equal(reachable(c).has('1,0'), false);
assert.equal(reachable(c).get('2,0'), 4); // (0,1) → (1,2) → (2,1) → (2,0)
assert.ok(moveTo(c, 2, 0).ok); assert.equal(c.you.ap, 0);
assert.equal(moveTo(c, 3, 0).ok, false);
// Disparar: 2 AP y 1 bala; golpe: 2 AP, adyacente, el mejor melee que lleves (puños 8, cuchillo 12)
s = newGame(); addItem(s, 'pistola_9mm'); addItem(s, 'municion_9mm', 3);
toggleEquip(s, s.player.inventory.findIndex((i) => i.itemId === 'pistola_9mm'));
c = arena([{ type: 'saqueador', hp: 40, x: 1, y: 1 }, { type: 'perro', hp: 20, x: 4, y: 4 }]);
assert.ok(withRandom(0, () => shoot(s, c, 0)).ok);
assert.deepEqual([c.foes[0].hp, c.you.ap, qty(s, 'municion_9mm')], [15, 2, 2]);
assert.equal(meleeDamage(s), 8);
addItem(s, 'cuchillo'); assert.equal(meleeDamage(s), 12);
assert.equal(melee(s, c, 1).ok, false); // lejos
assert.ok(withRandom(0, () => melee(s, c, 0)).ok);
assert.deepEqual([c.foes[0].hp, c.you.ap], [3, 0]);
assert.equal(shoot(s, c, 0).ok, false); // sin AP
// Turno enemigo: el perro se acerca (4 AP); el saqueador pegado a ti dispara
withRandom(0, () => endTurn(s, c));
assert.equal(c.you.ap, AP);
assert.ok(s.player.stats.salud < 100);
assert.ok(dist(c.foes[1], c.you) <= 1);
// Curarse: 1 AP; huir: 1 AP y solo desde el borde
s.player.stats.salud = 50; assert.deepEqual(healItems(s), ['venda']);
assert.ok(heal(s, c, 'venda').ok); assert.equal(s.player.stats.salud, 55); assert.equal(c.you.ap, AP - 1);
c.you.x = 3; c.you.y = 3; assert.equal(flee(s, c).ok, false);
c.you.y = 0; const sal = s.player.stats.salud; assert.ok(withRandom(0, () => flee(s, c)).ok); assert.equal(c.over, 'fled');
assert.ok(s.player.stats.salud < sal); // te atacan mientras huyes
assert.equal(endTurn(s, c).ok, false);
// Victoria: botín de los caídos y 15 min
s = newGame(); const h0 = s.world.hour; addItem(s, 'cuchillo');
c = arena([{ type: 'saqueador', hp: 5, x: 1, y: 0 }]);
withRandom(0, () => melee(s, c, 0));
assert.equal(c.over, 'win'); assert.ok(c.loot.length && hasItem(s, 'municion_9mm'));
assert.equal(s.world.hour, h0 + 0.25);
// Muerte en combate
s = newGame(); s.player.stats.salud = 3; c = arena([{ type: 'perro', hp: 20, x: 1, y: 0 }]);
withRandom(0, () => endTurn(s, c));
assert.equal(c.over, 'dead'); assert.ok(isDead(s));

// Balance: peleas simuladas con una IA simple (dispara al mejor tiro; si no, se acerca y golpea; se cura bajo 40)
const fight = (setup, danger, n = 400) => {
  let won = 0, fled = 0, died = 0, hp = 0, bullets = 0;
  for (let k = 0; k < n; k++) {
    const g = newGame(); setup(g); g.player.pos = [...Object.values(LOCATIONS).find((l) => l.danger === danger).coords];
    const b0 = qty(g, 'municion_9mm'), c = startCombat(g, { context: 'ruta' });
    for (let turn = 0; turn < 30 && !c.over; turn++) {
      while (!c.over && c.you.ap > 0) {
        if (g.player.stats.salud < 40 && healItems(g).length) { heal(g, c, healItems(g).at(-1)); continue; }
        const foes = alive(c).map((f) => c.foes.indexOf(f));
        if (gun(g) && c.you.ap >= 2) { const i = foes.sort((a, b) => hitChance(c, c.you, c.foes[b]) - hitChance(c, c.you, c.foes[a]))[0]; shoot(g, c, i); continue; }
        const near = foes.sort((a, b) => dist(c.you, c.foes[a]) - dist(c.you, c.foes[b]))[0];
        if (dist(c.you, c.foes[near]) === 1 && c.you.ap >= 2) { melee(g, c, near); continue; }
        const f = c.foes[near], opts = [...reachable(c)].filter(([, d]) => d === 1).map(([p]) => p.split(',').map(Number));
        const step = opts.sort((a, b) => dist({ x: a[0], y: a[1] }, f) - dist({ x: b[0], y: b[1] }, f))[0];
        if (!step || dist({ x: step[0], y: step[1] }, f) >= dist(c.you, f)) break;
        moveTo(c, ...step);
      }
      if (!c.over) endTurn(g, c);
    }
    if (c.over === 'win') { won++; hp += 100 - g.player.stats.salud; bullets += b0 - qty(g, 'municion_9mm'); } else if (c.over === 'dead') died++; else fled++;
  }
  return `gana ${Math.round(won / n * 100)}% · muere ${Math.round(died / n * 100)}% · ${won ? `pierde ~${Math.round(hp / won)} salud, balas netas ${(bullets / won).toFixed(1)}` : ''}`;
};
const pistola = (g) => { addItem(g, 'pistola_9mm'); addItem(g, 'municion_9mm', 12); toggleEquip(g, g.player.inventory.findIndex((i) => i.itemId === 'pistola_9mm')); };
for (const danger of [2, 3, 4]) {
  console.log(`Combate peligro ${danger}: pistola+12 ${fight(pistola, danger)} | cuchillo ${fight((g) => addItem(g, 'cuchillo'), danger)} | puños ${fight(() => {}, danger)}`);
}

// Partida simulada con un jugador "sensato"
const runs = 200; let wins = 0, days = 0;
for (let r = 0; r < runs; r++) {
  s = newGame();
  const gearUp = () => {
    for (const id of ['mochila_ligera', 'pistola_9mm']) {
      const slot = id === 'pistola_9mm' ? 'weapon' : 'backpack';
      if (!s.player.equipped[slot]) {
        const i = s.player.inventory.findIndex((x) => x.itemId === id);
        if (i >= 0) toggleEquip(s, i);
      }
    }
  };
  // Crafteo: vendas, filtro, y fogata para hervir el agua sucia que lleve.
  const autoCraft = () => {
    while (craft(s, 'vendas').ok);
    if (!hasItem(s, 'filtro_casero')) craft(s, 'filtro_casero');
    while (craft(s, 'filtrar_agua').ok);
    if (qty(s, 'agua_sucia') >= 2 && missing(s, 'hervir_agua').length) craft(s, 'fogata');
    while (craft(s, 'hervir_agua').ok);
  };
  // Eventos: la primera opción que se pueda (los datos ponen la más segura primero).
  const decide = () => {
    // el bot no entra al combate táctico (se mide aparte): Disparar si puede, si no la siguiente opción posible
    while (s.pendingEvent && !isDead(s)) resolveEvent(s, EVENTS[s.pendingEvent.id].choices.findIndex((c) => !c.fx.combat && !choiceBlock(s, c)));
  };
  const eat = () => {
    decide();
    if (isDead(s)) return;
    gearUp(); autoCraft();
    for (const [stat, ids, lim] of [['sed', ['agua_purificada', 'agua_sucia'], 50], ['hambre', ['racion_seca', 'lata_frijoles'], 50], ['radiacion', ['pastillas_yodo', 'carbon_activado'], 40]]) {
      for (const id of ids) {
        while (!isDead(s) && (stat === 'radiacion' ? s.player.stats[stat] > lim : s.player.stats[stat] < lim)) {
          const i = s.player.inventory.findIndex((x) => x.itemId === id); if (i < 0) break; useItem(s, i);
        }
      }
    }
    for (const id of ['venda', 'botiquin']) {
      const i = s.player.inventory.findIndex((x) => x.itemId === id);
      if (i >= 0 && (s.player.conditions.includes('sangrado') || s.player.stats.salud < 50)) useItem(s, i);
    }
  };
  // Caminar hasta el edificio (un evento en la calle puede detenerte: se decide y se sigue).
  const goTo = (b) => {
    const p = spotsOf(s, LOCATIONS[b.id.slice(0, b.id.lastIndexOf('_', b.id.lastIndexOf('_') - 1))])[b.id]; // id = <ciudad>_<tipo>_<n>
    for (let k = 0; k < 5 && buildingAt(s)?.id !== b.id && !isDead(s); k++) { travel(s, p); eat(); }
  };
  // Orden de visita como un jugador: siempre el edificio más cercano al anterior.
  const route = (loc) => {
    const spots = spotsOf(s, loc), left = [...loc.buildings], out = [];
    let pos = s.player.pos;
    while (left.length) {
      left.sort((a, b) => haversineKm(pos, spots[a.id]) - haversineKm(pos, spots[b.id]));
      out.push(left.shift()); pos = spots[out.at(-1).id];
    }
    return out;
  };
  for (const next of ['villa_ahumada', 'el_sueco', 'chihuahua', 'delicias', 'parral', 'la_zarca', 'rodeo', 'durango']) {
    for (const b of route(LOCATIONS[s.player.currentLocationId])) {
      if ((s.exploredBuildings[b.id] || 0) < 40) goTo(b);
      while ((s.exploredBuildings[b.id] || 0) < 40 && !isDead(s)) { if (s.player.stats.energia < 10) rest(s, 8); if (!searchBuilding(s, b.id).ok) break; eat(); }
    }
    // como un jugador que mira el 'Llevar: agua x/y' de la UI
    const carried = (ids) => s.player.inventory.reduce((n, e) => n + (ids.includes(e.itemId) ? e.qty : 0), 0);
    for (const b of route(LOCATIONS[s.player.currentLocationId])) {
      let walked = false;
      while ((s.exploredBuildings[b.id] || 0) < 100 && !isDead(s)) {
        const t = tripInfo(s, next);
        if (carried(['agua_purificada', 'agua_sucia']) >= t.water && carried(['lata_frijoles', 'racion_seca']) >= t.food) break;
        if (!walked) { goTo(b); walked = true; }
        if (s.player.stats.energia < 10) rest(s, 8);
        if (!searchBuilding(s, b.id).ok) break; // p. ej. no pudo llegar al edificio
        eat();
      }
    }
    while (totalWeight(s) > pesoMaxOf(s)) {
      const dropIdx = s.player.inventory.findIndex((x) => ['material', 'fuel'].includes(ITEMS[x.itemId].category));
      dropItem(s, dropIdx >= 0 ? dropIdx : s.player.inventory.length - 1);
    }
    if (s.player.stats.energia < 60) rest(s, 8); eat();
    // viaje en tramos: comer entre llegadas no es posible, así que se mide tal cual
    // un evento puede detener el viaje: se decide y se sigue
    for (let k = 0; k < 20 && s.player.currentLocationId !== next && !isDead(s); k++) { travel(s, next); eat(); }
    if (isDead(s) || s.player.currentLocationId !== next) break; // atascado (p. ej. sobrepeso en campo abierto): cuenta como derrota
  }
  if (!isDead(s) && s.player.currentLocationId === 'durango') wins++;
  days += s.world.day;
}
console.log(`Sobreviven ${wins}/${runs} llegando a Durango; día promedio final ${(days / runs).toFixed(1)}`);
console.log('OK');
