import { ITEMS } from './data/items.js';
import { LOCATIONS, LEGACY_BUILDING_IDS, CITY_RADIUS_KM, buildingSpots } from './data/locations.js';
import { EVENTS } from './data/events.js';
import { ENEMIES } from './data/enemies.js';

const SAVE_KEY = 'exodo_sur_save';
const LOG_MAX = 200;
export const FRONT_PER_DAY = 0.25; // grados de latitud que baja el frente cada día
export const FRONT_STOP_LAT = 29.0; // el frente se detiene aquí (antes de Chihuahua)
export const SED_PER_HOUR = 3; // sed base por hora (× 1.5 en desierto, × clima); era 2.5 antes de 0.2.0
export const STAT_KEYS = ['salud', 'energia', 'hambre', 'sed', 'radiacion'];

export const WEATHER_MODS = {
  despejado:      { label: 'Despejado',         sedMult: 1.0,  speedMult: 1.0, incidentMult: 1.0 },
  calor_extremo:  { label: 'Calor extremo',     sedMult: 1.25, speedMult: 1.0, incidentMult: 1.0 },
  nublado:        { label: 'Nublado',           sedMult: 0.85, speedMult: 1.0, incidentMult: 1.0 },
  tormenta_polvo: { label: 'Tormenta de polvo', sedMult: 1.1,  speedMult: 0.8, incidentMult: 1.15 },
};

const WEATHER_POOL = [
  ['despejado', 50],
  ['calor_extremo', 20],
  ['nublado', 20],
  ['tormenta_polvo', 10],
];

function rollWeather() {
  let r = Math.random() * WEATHER_POOL.reduce((t, [, w]) => t + w, 0);
  for (const [id, w] of WEATHER_POOL) {
    r -= w;
    if (r < 0) return id;
  }
  return 'despejado';
}

// ---------- Posición libre ----------
// shortcut: caja aproximada de Chihuahua/Durango, sin mar. La esquina noreste (al este del río Bravo)
// cae en Texas, dentro de la zona irradiada; un contorno exacto requiere datos de frontera/costa.
export const PLAY_AREA = { minLat: 24.0, maxLat: 31.8, minLng: -106.7, maxLng: -103.0 };
export const inPlayArea = ([lat, lng]) =>
  lat >= PLAY_AREA.minLat && lat <= PLAY_AREA.maxLat && lng >= PLAY_AREA.minLng && lng <= PLAY_AREA.maxLng;

// Nodo más cercano a un punto; fuera de los nodos, el terreno (bioma, radiación base, peligro) es el suyo.
export function nearestLocation([lat, lng]) {
  const d = (l) => (l.coords[0] - lat) ** 2 + ((l.coords[1] - lng) * Math.cos(lat * Math.PI / 180)) ** 2;
  return Object.values(LOCATIONS).reduce((a, b) => (d(b) < d(a) ? b : a));
}
export const currentLocation = (s) => LOCATIONS[s.player.currentLocationId] || null;

// Distancia aproximada en km (equirectangular; sobra para distancias cortas dentro de una ciudad).
const approxKm = ([a, b], [c, d]) => 111.32 * Math.hypot(a - c, (b - d) * Math.cos(a * Math.PI / 180));
// Ciudad cuyo radio contiene el punto (null en campo abierto).
export function cityAt(pos) {
  const l = nearestLocation(pos);
  return approxKm(pos, l.coords) <= CITY_RADIUS_KM[l.citySize] + 0.05 ? l : null;
}
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);
export const spotsOf = (s, loc) => buildingSpots(s.world.seed, loc);
// Edificio en el que estás parado (a menos de 30 m de su punto), o null.
export function buildingAt(s, pos = s.player.pos) {
  const loc = currentLocation(s);
  if (!loc) return null;
  const spots = spotsOf(s, loc);
  return loc.buildings.find((b) => approxKm(pos, spots[b.id]) < 0.03) || null;
}

export const weatherMods = (w) => WEATHER_MODS[w?.weather] || WEATHER_MODS.despejado;

export function newGame() {
  const s = {
    version: '0.4.0',
    // fire: { pos, until } (fogata). seed: posiciones de los edificios en el mapa (fijas durante la partida).
    world: { day: 1, hour: 8, weather: 'despejado', radiationFrontLat: 32.2, fire: null, seed: newSeed() },
    player: {
      currentLocationId: 'juarez', // null cuando está en campo abierto
      pos: [...LOCATIONS.juarez.coords],
      stats: { salud: 100, energia: 100, hambre: 80, sed: 75, radiacion: 15 },
      conditions: [],
      pesoMax: 25,
      equipped: {
        weapon: null,       // arma de fuego (el cuchillo no se equipa: cuenta con llevarlo)
        backpack: null,     // mochila ligera, táctica, etc.
        vehicle: null,      // vehículo (Fase 4)
        light: 'linterna',  // fuente de luz: sus effects solo cuentan equipada
      },
      inventory: [
        { itemId: 'agua_purificada', qty: 2, durability: 100 },
        { itemId: 'venda', qty: 1, durability: 100 },
        { itemId: 'lata_frijoles', qty: 2, durability: 100 },
        { itemId: 'linterna', qty: 1, durability: 100 },
      ],
    },
    exploredBuildings: {}, // también celdas de campo abierto: 'wild:<lat>,<lng>'
    reachedDurango: false, // objetivo de Fase 1; evita repetir el modal de victoria
    pendingEvent: null, // { id, dest, site, foes }: evento con decisión sin resolver (dest: viaje interrumpido; site: tipo de edificio; foes: grupo enemigo si se puede pelear)
    log: [],
  };
  log(s, 'El cielo del norte arde. El frente radiactivo avanza hacia el sur. Hay que moverse.');
  return s;
}

// ---------- Bitácora ----------
export const clock = (w) => {
  const m = Math.floor(w.hour * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
export function log(s, msg) {
  s.log.push(`[Día ${s.world.day} - ${clock(s.world)}] ${msg}`);
  if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
}

// ---------- Utilidades de stats ----------
export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const isNight = (w) => w.hour >= 20 || w.hour < 6;
export const absHours = (w) => (w.day - 1) * 24 + w.hour; // horas desde el inicio de la partida
// Horas que le quedan a la fogata en tu posición exacta (el jugador solo se mueve viajando); 0 si no hay.
export function fireHoursLeft(s) {
  const f = s.world.fire, p = s.player.pos;
  return f && f.pos[0] === p[0] && f.pos[1] === p[1] ? Math.max(0, f.until - absHours(s.world)) : 0;
}
export const isDead = (s) => s.player.stats.salud <= 0;
export const saludCap = (s) => (s.player.stats.radiacion > 80 ? 40 : s.player.stats.radiacion > 50 ? 70 : 100);
const has = (s, c) => s.player.conditions.includes(c);

export function changeStat(s, key, delta) {
  const st = s.player.stats;
  st[key] = clamp(st[key] + delta, 0, key === 'salud' ? saludCap(s) : 100);
}

// Recalcula estados derivados; 'sangrado' solo se quita con venda/botiquín.
export function updateConditions(s) {
  const st = s.player.stats;
  const c = s.player.conditions.filter((x) => x === 'sangrado');
  if (st.sed < 20) c.push('deshidratacion');
  if (st.hambre < 15) c.push('inanicion');
  if (st.radiacion > 50) c.push('enfermedad_radiacion');
  s.player.conditions = c;
  st.salud = Math.min(st.salud, saludCap(s));
}

// Radiación ganada por hora en la latitud/base dadas.
export function radiationPerHour(s, lat, baseRadiation, front = s.world.radiationFrontLat) {
  let gain = baseRadiation * (1 + Math.max(0, 1.5 - Math.abs(front - lat)));
  if (lat > front) gain *= 3;
  if (lat < front - 2) gain -= 0.2; // decaimiento natural lejos del frente
  return gain;
}

// ---------- Paso del tiempo ----------
// env: { lat, baseRadiation, biome, energia (por hora), regen (salud/h si no hay estados negativos) }. Por defecto, la posición actual sin esfuerzo.
export function passTime(s, hours, env = {}) {
  const t = nearestLocation(s.player.pos);
  const e = { lat: s.player.pos[0], baseRadiation: t.baseRadiation, biome: t.biome, energia: 0, regen: 0, ...env };
  let left = hours;
  while (left > 1e-9 && !isDead(s)) {
    const dt = Math.min(1, left);
    left -= dt;
    const wm = weatherMods(s.world);
    changeStat(s, 'hambre', -1.5 * dt);
    changeStat(s, 'sed', -SED_PER_HOUR * dt * (e.biome === 'desierto' ? 1.5 : 1) * wm.sedMult);
    changeStat(s, 'energia', e.energia * dt);
    changeStat(s, 'radiacion', radiationPerHour(s, e.lat, e.baseRadiation) * dt);
    updateConditions(s);
    const st = s.player.stats;
    // En 0 de sed/hambre el daño del estado se duplica; radiación en 100 es letal (-2/h).
    const dmg = (has(s, 'deshidratacion') ? (st.sed <= 0 ? 4 : 2) : 0)
      + (has(s, 'inanicion') ? (st.hambre <= 0 ? 2 : 1) : 0)
      + (has(s, 'sangrado') ? 3 : 0)
      + (st.radiacion >= 100 ? 2 : 0);
    if (dmg) changeStat(s, 'salud', -dmg * dt);
    else if (e.regen) changeStat(s, 'salud', e.regen * dt);

    s.world.hour += dt;
    if (s.world.hour >= 24) {
      s.world.hour -= 24;
      s.world.day += 1;
      const prevFront = s.world.radiationFrontLat;
      s.world.radiationFrontLat = frontAfterDay(prevFront);
      const nextWeather = rollWeather();
      const changed = nextWeather !== s.world.weather;
      s.world.weather = nextWeather;
      const front = s.world.radiationFrontLat === prevFront ? `El frente sigue detenido en ${prevFront.toFixed(2)}° N.`
        : s.world.radiationFrontLat === FRONT_STOP_LAT ? `El frente radiactivo se detiene en ${FRONT_STOP_LAT.toFixed(2)}° N.`
        : `El frente radiactivo baja a ${s.world.radiationFrontLat.toFixed(2)}° N.`;
      log(s, `Amanece un nuevo día. ${front}${changed ? ` Clima: ${WEATHER_MODS[nextWeather].label}.` : ''}`);
    }
  }
  if (isDead(s)) log(s, 'Tu cuerpo no resiste más. Has muerto.');
}

// ---------- Helpers de equipo (por effects, no por id de ítem) ----------
export const EQUIP_SLOTS = ['weapon', 'backpack', 'vehicle', 'light'];

// Slot donde se equipa un ítem, o null si no es equipable. inventory.js lo expone como canEquip().
export function equipSlot(itemId) {
  const it = ITEMS[itemId];
  if (!it) return null;
  if (it.category === 'weapon' && it.effects.damage) return 'weapon'; // armas cuerpo a cuerpo: no se equipan
  if (it.category === 'gear' && it.effects.pesoMaxBonus) return 'backpack';
  if (it.category === 'gear' && it.effects.nightSpeed) return 'light';
  if (it.category === 'vehicle') return 'vehicle';
  return null;
}

// Mejor valor de un efecto entre los ítems EQUIPADOS (p. ej. nightSpeed, searchBonus). 0 si ninguno lo tiene.
export const equippedEffect = (s, key) =>
  Object.values(s.player.equipped).reduce((best, id) => Math.max(best, (id && ITEMS[id]?.effects[key]) || 0), 0);

// Arma equipada: { item, ammoId, ammo } (ammo = balas disponibles; Infinity si no usa munición) o null.
export function weaponInfo(s) {
  const id = s.player.equipped.weapon;
  if (!id) return null;
  const ammoId = ITEMS[id].effects.ammo || null;
  const ammo = ammoId ? s.player.inventory.find((i) => i.itemId === ammoId)?.qty || 0 : Infinity;
  return { item: ITEMS[id], ammoId, ammo };
}

// Frente tras un cambio de día. Un guardado que ya está al sur del límite no se sube de vuelta a FRONT_STOP_LAT.
export const frontAfterDay = (front) =>
  (front <= FRONT_STOP_LAT ? front : +Math.max(FRONT_STOP_LAT, front - FRONT_PER_DAY).toFixed(2));

// ---------- Guardado / carga ----------
export const serialize = (s) => JSON.stringify(s, null, 2);

// Retrocompatibilidad: completa campos de versiones anteriores con su valor por defecto.
// Se aplica antes de validar; los campos nuevos de futuras versiones se agregan aquí.
export function migrate(s) {
  const p = s?.player;
  if (!p) return s;
  // < 0.1.2: sin posición libre, se toma la del nodo.
  if (!p.pos && LOCATIONS[p.currentLocationId]) p.pos = [...LOCATIONS[p.currentLocationId].coords];
  // < 0.1.3: sin bandera de objetivo.
  if (typeof s.reachedDurango !== 'boolean') s.reachedDurango = false;
  // < 0.1.5: edificios generados por citySize con ids nuevos. Se traduce el progreso de los ids viejos
  // y se descarta el de edificios que ya no existen (las celdas 'wild:' se conservan).
  if (s.exploredBuildings && typeof s.exploredBuildings === 'object') {
    const valid = new Set(Object.values(LOCATIONS).flatMap((l) => l.buildings.map((b) => b.id)));
    const out = {};
    for (const [k, v] of Object.entries(s.exploredBuildings)) {
      const id = LEGACY_BUILDING_IDS[k] || k;
      if (id.startsWith('wild:') || valid.has(id)) out[id] = Math.max(out[id] || 0, v);
    }
    s.exploredBuildings = out;
  }
  // < 0.1.4: sin slot de luz. Antes bastaba con llevar la linterna, así que se equipa la que ya tenía.
  if (p.equipped && !('light' in p.equipped)) {
    p.equipped.light = p.inventory?.find((i) => equipSlot(i?.itemId) === 'light')?.itemId ?? null;
  }
  // < 0.2.0: sin fogata; la durabilidad ahora se usa (herramientas de crafteo).
  if (s.world && !('fire' in s.world)) s.world.fire = null;
  if (!('pendingEvent' in s)) s.pendingEvent = null;
  if (Array.isArray(p.inventory)) for (const i of p.inventory) if (i && !Number.isFinite(i.durability)) i.durability = 100;
  // < 0.3.0: el evento pendiente no sabía en qué tipo de edificio ocurrió.
  if (s.pendingEvent && !('site' in s.pendingEvent)) s.pendingEvent.site = null;
  // < 0.3.1: sin grupo enemigo sorteado; si hay pelea se sortea al empezarla.
  if (s.pendingEvent && !('foes' in s.pendingEvent)) s.pendingEvent.foes = null;
  // < 0.4.0: los edificios no tenían lugar en el mapa; la partida recibe su semilla.
  if (s.world && !Number.isInteger(s.world.seed)) s.world.seed = newSeed();
  return s;
}

// Destino guardado de un viaje interrumpido: nada, un nodo o un punto de la zona jugable.
const validDest = (d) => d === null || !!LOCATIONS[d] || (Array.isArray(d) && d.length === 2 && d.every(Number.isFinite) && inPlayArea(d));

// Valida un JSON externo (archivo importado o localStorage). Devuelve el estado o null.
export function deserialize(text) {
  let s;
  try { s = migrate(JSON.parse(text)); } catch { return null; }
  const p = s?.player, w = s?.world;
  const ok = typeof s?.version === 'string'
    && [w?.day, w?.hour, w?.radiationFrontLat].every(Number.isFinite)
    && typeof w?.weather === 'string'
    && Number.isInteger(w.seed)
    && (w.fire === null || (Array.isArray(w.fire?.pos) && w.fire.pos.length === 2 && w.fire.pos.every(Number.isFinite) && Number.isFinite(w.fire.until)))
    && (p?.currentLocationId === null || LOCATIONS[p?.currentLocationId])
    && Array.isArray(p?.pos) && p.pos.length === 2 && p.pos.every(Number.isFinite) && inPlayArea(p.pos)
    && STAT_KEYS.every((k) => Number.isFinite(p?.stats?.[k]))
    && Number.isFinite(p?.pesoMax)
    && Array.isArray(p?.conditions) && p.conditions.every((c) => typeof c === 'string')
    && Array.isArray(p?.inventory) && p.inventory.every((i) => ITEMS[i?.itemId] && Number.isInteger(i.qty) && i.qty > 0 && Number.isFinite(i.durability))
    && p?.equipped && EQUIP_SLOTS.every((k) => p.equipped[k] === null || ITEMS[p.equipped[k]])
    && s.exploredBuildings && typeof s.exploredBuildings === 'object'
    && (s.pendingEvent === null || (EVENTS[s.pendingEvent?.id]?.choices && validDest(s.pendingEvent.dest)
      && (s.pendingEvent.site === null || typeof s.pendingEvent.site === 'string')
      && (s.pendingEvent.foes === null || (Array.isArray(s.pendingEvent.foes) && s.pendingEvent.foes.length > 0 && s.pendingEvent.foes.every((f) => ENEMIES[f])))))
    && Array.isArray(s.log) && s.log.every((l) => typeof l === 'string');
  return ok ? s : null;
}

export function save(s) {
  if (typeof localStorage !== 'undefined') localStorage.setItem(SAVE_KEY, serialize(s));
}
export function load() {
  const raw = typeof localStorage !== 'undefined' && localStorage.getItem(SAVE_KEY);
  return raw ? deserialize(raw) : null;
}
