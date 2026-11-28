import { LOCATIONS } from '../data/locations.js';
import { rollEvent } from './events.js';
import { log, passTime, isNight, isDead, weatherMods, nearestLocation, currentLocation, cityAt, buildingAt, inPlayArea, equippedEffect, radiationPerHour, fireHoursLeft, SED_PER_HOUR, FRONT_STOP_LAT, FRONT_PER_DAY } from '../state.js';
import { totalWeight, pesoMaxOf, useItem } from './inventory.js';

const WALK_KMH = 4.5;
const WALK_ENERGY = -4;
const CAMP_HOURS = 8;
const SLEEP_ENERGY = 12;
const REST_ENERGY = 10;
const SLEEP_REGEN = 1.5; // salud/h al dormir sin estados negativos
const FIRE_REGEN = 1; // salud/h extra al descansar o dormir junto a una fogata
const OFFROAD_SPEED = 0.7;  // campo traviesa: sin carretera entre los nodos
const OFFROAD_DANGER = 1.5;
export const GOAL_LOCATION = 'durango'; // objetivo de Fase 1
const SNAP_KM = 5; // un clic fuera de la ciudad pero a menos de esto de su centro cuenta como ir a la ciudad
export const MIN_TRIP_KM = 0.02; // más cerca que esto ya estás ahí

export function haversineKm([lat1, lng1], [lat2, lng2]) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Destino = id de nodo (su centro) o punto [lat, lng]. Un punto dentro del radio de una ciudad
// (p. ej. un edificio) se queda en ese punto. Devuelve { loc, coords, name, terrain } o null si no es válido.
export function resolveDest(dest) {
  let loc = typeof dest === 'string' ? LOCATIONS[dest] : null;
  if (!loc && !(Array.isArray(dest) && dest.length === 2 && dest.every(Number.isFinite) && inPlayArea(dest))) return null;
  const city = !loc && cityAt(dest);
  if (city) return { loc: city, coords: dest, name: city.name, terrain: city };
  const coords = loc ? loc.coords : dest;
  const near = nearestLocation(coords);
  if (!loc && haversineKm(coords, near.coords) <= SNAP_KM) loc = near;
  return loc
    ? { loc, coords: loc.coords, name: loc.name, terrain: loc }
    : { loc: null, coords, name: `campo abierto (${Math.round(haversineKm(coords, near.coords))} km de ${near.name})`, terrain: near };
}

// Fracción del trayecto en desierto (sed × 1.5), muestreando el nodo más cercano a lo largo de la línea.
function desertShare(a, b, n = 10) {
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    if (nearestLocation([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]).biome === 'desierto') k++;
  }
  return k / n;
}

// Hay carretera entre dos nodos conectados, y también desde un punto de esa carretera (p. ej. un viaje detenido por un evento).
const onRoad = (pos, a, b) => haversineKm(pos, a.coords) + haversineKm(pos, b.coords) - haversineKm(a.coords, b.coords) < 1;
function isOffroad(s, d) {
  const here = currentLocation(s);
  if (here && d.loc?.id === here.id) return false; // calles de la misma ciudad
  if (here) return !here.connections.includes(d.loc?.id);
  return !d.loc?.connections.some((c) => onRoad(s.player.pos, LOCATIONS[c], d.loc));
}

// Multiplicadores por peso: { speed, cost, blocked }.
export function loadFactor(s) {
  const w = totalWeight(s), max = pesoMaxOf(s);
  if (w > max * 1.5) return { speed: 0, cost: 2, blocked: true };
  return w > max ? { speed: 0.5, cost: 2, blocked: false } : { speed: 1, cost: 1, blocked: false };
}

const NIGHT_SPEED = 0.7; // sin luz; una luz equipada con effects.nightSpeed mejor lo sube
const nightMult = (s) => Math.max(NIGHT_SPEED, equippedEffect(s, 'nightSpeed'));
const speedNow = (s, lf, offroad) =>
  WALK_KMH * lf.speed * (offroad ? OFFROAD_SPEED : 1) * weatherMods(s.world).speedMult * (isNight(s.world) ? nightMult(s) : 1);

// Radiación estimada del trayecto: muestrea la línea, interpola latitud y baseRadiation, y mueve el frente
// de forma continua (aprox. de su avance diario). frontZone = algún tramo queda al norte del frente (×3).
export function routeRadiation(s, start, end, hours, n = 12) {
  const a = nearestLocation(start), b = nearestLocation(end);
  const f0 = s.world.radiationFrontLat;
  let sum = 0, frontZone = false;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const lat = start[0] + (end[0] - start[0]) * t;
    const front = f0 <= FRONT_STOP_LAT ? f0 : Math.max(FRONT_STOP_LAT, f0 - FRONT_PER_DAY * (hours * t) / 24);
    if (lat > front) frontZone = true;
    sum += radiationPerHour(s, lat, a.baseRadiation + (b.baseRadiation - a.baseRadiation) * t, front);
  }
  return { gain: (sum / n) * hours, frontZone };
}

// Estimación para la UI (considera penalización nocturna promedio y clima actual):
// horas, campamentos y agua/comida a llevar para no caer en deshidratación (sed < 20) ni inanición (hambre < 15).
export function tripInfo(s, dest) {
  const d = resolveDest(dest);
  if (!d) return { blocked: true, invalid: true };
  const km = haversineKm(s.player.pos, d.coords);
  const desert = desertShare(s.player.pos, d.coords);
  const lf = loadFactor(s);
  if (lf.blocked) return { km, blocked: true };
  const st = s.player.stats;
  const wm = weatherMods(s.world);
  const avgNightMult = 1 - (10 / 24) * (1 - nightMult(s)); // ~10 h de noche por día
  const offroad = isOffroad(s, d);
  const walk = km / (WALK_KMH * lf.speed * (offroad ? OFFROAD_SPEED : 1) * wm.speedMult * avgNightMult);
  const camps = Math.max(0, Math.ceil((walk * -WALK_ENERGY * lf.cost - st.energia) / (CAMP_HOURS * SLEEP_ENERGY)));
  const hours = walk + camps * CAMP_HOURS;
  const sedDrain = hours * SED_PER_HOUR * (1 + 0.5 * desert) * wm.sedMult;
  const rad = routeRadiation(s, s.player.pos, d.coords, hours);
  return {
    km, hours, camps, offroad, desert, blocked: false,
    rad: rad.gain, frontZone: rad.frontZone, radArrival: Math.min(100, Math.max(0, st.radiacion + rad.gain)),
    water: Math.max(0, Math.ceil((sedDrain - (st.sed - 20)) / 30)),
    food: Math.max(0, Math.ceil((hours * 1.5 - (st.hambre - 15)) / 25)),
  };
}

// En ruta el jugador no puede abrir el inventario: consume lo necesario por sí solo.
const AUTO = [
  ['sed', 30, ['agua_purificada']], ['sed', 20, ['agua_sucia']],
  ['hambre', 30, ['racion_seca', 'lata_frijoles']],
];
function autoRation(s) {
  const st = s.player.stats, inv = s.player.inventory;
  for (const [stat, below, ids] of AUTO) {
    const i = st[stat] < below ? inv.findIndex((x) => ids.includes(x.itemId)) : -1;
    if (i >= 0) useItem(s, i);
  }
  if (s.player.conditions.includes('sangrado')) {
    const i = inv.findIndex((x) => x.itemId === 'venda' || x.itemId === 'botiquin');
    if (i >= 0) useItem(s, i);
  }
}

// Viaja a pie hora a hora a un nodo o a cualquier punto de la zona jugable; acampa 8 h si la energía no alcanza.
// Sin carretera directa es campo traviesa: más lento y más peligroso.
export function travel(s, dest) {
  if (isDead(s)) return { ok: false, msg: 'Estás muerto.' };
  if (s.pendingEvent) return { ok: false, msg: 'Primero decide qué hacer con el evento.' };
  const d = resolveDest(dest);
  if (!d) return { ok: false, msg: 'Ese punto está fuera de la zona jugable.' };
  const start = [...s.player.pos], end = d.coords;
  if (haversineKm(start, end) < MIN_TRIP_KM) return { ok: false, msg: 'Ya estás ahí.' };
  const from = nearestLocation(start), to = d.terrain;
  const fromName = currentLocation(s)?.name || 'campo abierto';
  const local = !!d.loc && currentLocation(s)?.id === d.loc.id; // caminar entre edificios de la misma ciudad
  const offroad = isOffroad(s, d);
  const lf = loadFactor(s);
  if (lf.blocked) return { ok: false, msg: 'Sobrepeso extremo: no puedes moverte. Tira algo.' };

  const total = haversineKm(start, end);
  const danger = (from.danger + to.danger) / 2 * (offroad ? OFFROAD_DANGER : 1);
  const energyPerHour = WALK_ENERGY * lf.cost;
  const startDay = s.world.day, startHour = s.world.hour;
  let done = 0, incidents = 0;
  if (!local) log(s, `Sales de ${fromName} hacia ${d.name} (${Math.round(total)} km${offroad ? ', campo traviesa' : ''}).`);

  while (done < total - 1e-6 && !isDead(s)) {
    const t = done / total;
    // La posición avanza en línea recta; si mueres en el camino, quedas donde caíste.
    s.player.pos = [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
    s.player.currentLocationId = null;
    const env = {
      lat: s.player.pos[0],
      baseRadiation: from.baseRadiation + (to.baseRadiation - from.baseRadiation) * t,
      biome: nearestLocation(s.player.pos).biome, // bioma del punto actual del trayecto
    };
    autoRation(s);
    const kmh = speedNow(s, lf, offroad);
    const dt = Math.min(1, (total - done) / kmh);
    // Solo acampa si no alcanza la energía para el tramo que falta (no a 15 min de llegar).
    if (s.player.stats.energia < -energyPerHour * dt) {
      log(s, `Agotado, acampas ${CAMP_HOURS} h a ${Math.round(total - done)} km de ${d.name}.`);
      for (let h = 0; h < CAMP_HOURS && !isDead(s); h++) {
        autoRation(s);
        passTime(s, 1, { ...env, energia: SLEEP_ENERGY, regen: SLEEP_REGEN });
      }
      continue;
    }
    const night = isNight(s.world);
    const wm = weatherMods(s.world);
    passTime(s, dt, { ...env, energia: energyPerHour });
    done += kmh * dt;
    if (Math.random() < danger * 0.004 * dt * (night ? 1.25 : 1) * wm.incidentMult) {
      incidents++;
      // Un evento con decisión detiene el viaje: quedas en campo abierto y puedes seguir después (a menos de 0.5 km de llegar, se resuelve al llegar).
      if (rollEvent(s, 'ruta', dest).pending && total - done > 0.5) {
        const t2 = Math.min(1, done / total);
        s.player.pos = [start[0] + (end[0] - start[0]) * t2, start[1] + (end[1] - start[1]) * t2];
        s.player.currentLocationId = cityAt(s.player.pos)?.id ?? null; // un evento en las calles te deja en la ciudad
        const hours = (s.world.day - startDay) * 24 + s.world.hour - startHour;
        log(s, `Te detienes a ${Math.round(Math.max(0, total - done))} km de ${d.name}.`);
        return { ok: true, interrupted: true, hours, incidents, msg: 'Te detienes en el camino.' };
      }
    }
  }
  if (isDead(s)) return { ok: false, msg: 'Moriste en el camino.' };

  s.player.pos = [...end];
  s.player.currentLocationId = d.loc?.id ?? null;
  const hours = (s.world.day - startDay) * 24 + s.world.hour - startHour;
  const bld = buildingAt(s);
  if (local) log(s, `Caminas ${total.toFixed(1)} km hasta ${bld ? bld.name : 'otro punto de la ciudad'} (${Math.round(hours * 60)} min).`);
  else log(s, `Llegas a ${d.name} tras ${hours.toFixed(1)} h de camino.`);
  // Objetivo de Fase 1: la primera llegada a Durango es una victoria (una sola vez por partida).
  const victory = d.loc?.id === GOAL_LOCATION && !s.reachedDurango;
  if (victory) { s.reachedDurango = true; log(s, 'Objetivo alcanzado: Durango.'); }
  return { ok: true, hours, incidents, victory, local, msg: `Llegas a ${bld && local ? bld.name : d.name}.` };
}

// Descansar 1 h o dormir 8 h donde estés. Junto a una fogata se recupera algo de salud.
// shortcut: el bonus de fogata se decide al empezar (dura 8 h, lo mismo que un sueño); si se necesita, partir por hora.
export function rest(s, hours) {
  if (isDead(s)) return;
  const fire = fireHoursLeft(s) > 0 ? FIRE_REGEN : 0;
  passTime(s, hours, hours >= 8 ? { energia: SLEEP_ENERGY, regen: SLEEP_REGEN + fire } : { energia: REST_ENERGY, regen: fire });
  if (!isDead(s)) log(s, `${hours >= 8 ? 'Duermes 8 horas' : 'Descansas 1 hora'}${fire ? ' junto a la fogata' : ''}.`);
}
