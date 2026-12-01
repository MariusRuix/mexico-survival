import { ITEMS } from './data/items.js';
import { RECIPES } from './data/recipes.js';
import { EVENTS } from './data/events.js';
import { LOCATIONS, BUILDING_DANGER, CITY_RADIUS_KM } from './data/locations.js';
import { newGame, save, load, serialize, deserialize, clock, isDead, saludCap, radiationPerHour, weatherMods, STAT_KEYS, PLAY_AREA, currentLocation, nearestLocation, FRONT_STOP_LAT, weaponInfo, fireHoursLeft, buildingAt, spotsOf } from './state.js';
import { travel, tripInfo, rest, resolveDest, haversineKm, MIN_TRIP_KM } from './engine/travel.js';
import { searchBuilding, searchWild, wildKey, useItem, toggleEquip, dropItem, canEquip, totalWeight, pesoMaxOf } from './engine/inventory.js';
import { craft, missing } from './engine/crafting.js';
import { resolveEvent, choiceBlock, foesText } from './engine/events.js';
import { ENEMIES } from './data/enemies.js';
import { startCombat, reachable, moveTo, shoot, melee, heal, flee, endTurn, foeAt, hitChance, dist, gun, meleeDamage, healItems, onEdge, COLS, ROWS, AP, COST } from './engine/combat.js';

let s = load() || newGame();
// Combate en curso (solo en memoria: no se guarda a mitad; al elegir Pelear se guardó la partida como si hubieras huido).
let combat = null;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const btn = (action, label, extra = '', cls = '') =>
  `<button data-action="${action}" ${extra} class="btn-metal px-2 py-1 rounded text-xs disabled:opacity-40 disabled:cursor-not-allowed ${cls}">${label}</button>`;

// [etiqueta, color de la barra, color del valor]
const STAT_UI = {
  salud: ['Salud', 'bg-green-600', 'text-green-400'], energia: ['Energía', 'bg-sky-600', 'text-sky-400'],
  hambre: ['Hambre', 'bg-yellow-500', 'text-yellow-400'], sed: ['Sed', 'bg-orange-500', 'text-orange-400'],
  radiacion: ['Radiación', 'bg-lime-500', 'text-lime-300'],
};
const WEATHER_ICON = { despejado: '☀️', calor_extremo: '🌡️', nublado: '☁️', tormenta_polvo: '🌪️' };
// Iconos del inventario (solo presentación; ítems nuevos sin icono usan 📦).
const ITEM_ICON = {
  agua_purificada: '💧', agua_sucia: '💧', lata_frijoles: '🥫', racion_seca: '🍫', pastillas_yodo: '💊', carbon_activado: '🧪',
  venda: '🩹', botiquin: '🧰', chatarra: '⚙️', cinta_adhesiva: '🧻', lena: '🌲', tela_limpia: '🧣', encendedor: '🔥',
  filtro_casero: '🧫', gasolina: '⛽', pistola_9mm: '🔫', cuchillo: '🔪', municion_9mm: '📦', mochila_ligera: '🎒', linterna: '🔦',
};
const COND_UI = { deshidratacion: 'Deshidratación', inanicion: 'Inanición', enfermedad_radiacion: 'Enf. radiación', sangrado: 'Sangrado' };
const BIOME_UI = { desierto: 'Desierto', semiarido: 'Semiárido', sierra: 'Sierra', urbano: 'Urbano', selva: 'Selva' };

// ---------- Preferencias de layout ----------
// Clave propia: no forma parte del GameState ni de los .json exportados.
const UI_KEY = 'exodo_sur_ui';
const TABS = ['lugar', 'inv', 'craft'];
const ui = (() => {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { /* prefs corruptas o sin storage: valores por defecto */ }
  // Sin preferencia guardada, en pantallas chicas la bitácora empieza minimizada.
  return { logMin: typeof p.logMin === 'boolean' ? p.logMin : matchMedia('(max-width: 767px)').matches, panelOpen: p.panelOpen !== false, tab: TABS.includes(p.tab) ? p.tab : 'lugar' };
})();
const saveUi = () => { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* sin storage: solo esta sesión */ } };

// ---------- Mapa ----------
const map = L.map('map', { zoomControl: true }).setView([28.5, -105.5], 6);
// CARTO exige API key (gratis) desde 2026: https://carto.com/basemaps/apikey/
// Sin key se usan tiles de OpenStreetMap. En ambos casos un filtro CSS los vuelve pergamino (.tiles-parchment en index.html).
const CARTO_KEY = '';
const tiles = CARTO_KEY
  ? L.tileLayer(`https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`, {
    attribution: '&copy; OpenStreetMap contributors &copy; CARTO', maxZoom: 19, className: 'tiles-parchment' })
  : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors', maxZoom: 19, className: 'tiles-parchment' });
tiles.addTo(map);
map.getContainer().insertAdjacentHTML('beforeend', '<div class="paper"></div>'); // textura de papel y viñeta (no recibe clics)
const W = -180, E = 0, N = 85; // franja de radiación: todo el ancho y hasta el polo
const radZone = L.rectangle([[0, W], [N, E]], { stroke: false, fillColor: '#b91c1c', fillOpacity: 0.55, interactive: false }).addTo(map);
// Borde difuminado: franjas de 0.25° al sur del frente, cada vez más tenues (1.5° en total, como antes).
const radBands = Array.from({ length: 6 }, (_, i) =>
  L.rectangle([[0, W], [0, E]], { stroke: false, fillColor: '#dc2626', fillOpacity: 0.32 * (1 - i / 6), interactive: false }).addTo(map));
// Límite hasta donde avanzará el frente (al sur de esta línea, zona segura).
L.polyline([[FRONT_STOP_LAT, W], [FRONT_STOP_LAT, E]], { color: '#7f1d1d', weight: 1, dashArray: '2 6', interactive: false }).addTo(map);
const A = PLAY_AREA;
L.rectangle([[A.minLat, A.minLng], [A.maxLat, A.maxLng]], { color: '#3f2a1d', weight: 1.5, dashArray: '6 6', fill: false, interactive: false }).addTo(map);
// Cualquier cambio de tamaño del contenedor (bitácora, panel, ventana) recalcula el mapa: sin zonas grises ni clics desfasados.
new ResizeObserver(() => requestAnimationFrame(() => map.invalidateSize())).observe($('map'));
const routes = L.layerGroup().addTo(map);
const markers = L.layerGroup().addTo(map);
// Jugador: figura con mochila (SVG propio), por encima de todo; los pies marcan la posición.
const HERO_SVG = `<svg class="hero" width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">
  <ellipse cx="10" cy="32.5" rx="7" ry="1.4" fill="rgb(0 0 0 / .35)"/>
  <path d="M7 21 6 32M13 21l1 11" stroke="#2f2a24" stroke-width="3.2" stroke-linecap="round"/>
  <rect x="12" y="9.5" width="8" height="11.5" rx="2" fill="#556b2f" stroke="#1c1410" stroke-width="1.2"/>
  <path d="M6.5 10h6a2.5 2.5 0 0 1 2.5 2.5V22H4v-9.5A2.5 2.5 0 0 1 6.5 10z" fill="#7a5a3a" stroke="#1c1410" stroke-width="1.2"/>
  <circle cx="9.5" cy="5" r="4" fill="#d6b48c" stroke="#1c1410" stroke-width="1.2"/>
  <path d="M5.5 4.2a4 4 0 0 1 8 0z" fill="#3b3128"/></svg>`;
const player = L.marker([0, 0], {
  icon: L.divIcon({ className: '', html: HERO_SVG, iconSize: [22, 34], iconAnchor: [10, 33] }),
  interactive: false, keyboard: false, zIndexOffset: 2000,
}).addTo(map);
const preview = L.layerGroup().addTo(map); // ruta tentativa mientras el modal de viaje está abierto
const bldLayer = L.layerGroup().addTo(map); // edificios de la ciudad donde estás
const BLD_ZOOM = 12; // más lejos que esto los edificios se encimarían: solo se ve el nodo
let lastCity; // ciudad del render anterior: al llegar a otra, el mapa se acerca a ella
let walkFrom = null; // posición antes de un viaje: renderMap anima la figura desde ahí (solo visual)
let heroAnim = null; // requestAnimationFrame de la caminata en curso

// Caminata visual de la figura de from a to (el estado ya está en el destino). Al terminar llama a then.
function animateHero(from, to, then) {
  if (heroAnim) cancelAnimationFrame(heroAnim);
  heroAnim = null;
  const km = haversineKm(from, to);
  if (km < 0.005 || matchMedia('(prefers-reduced-motion: reduce)').matches) { player.setLatLng(to); return then?.(); }
  const local = km < 10; // entre edificios de una ciudad
  // Que se vean la salida y la llegada (en viajes largos, la ruta completa).
  if (!local || !map.getBounds().contains(from) || !map.getBounds().contains(to)) {
    map.fitBounds(L.latLngBounds([from, to]), { padding: [60, 60], maxZoom: local ? map.getZoom() : 12, animate: false });
  }
  const ms = local ? Math.min(1600, Math.max(600, km * 700)) : 2200;
  const el = player.getElement();
  el?.classList.add('walking');
  el?.classList.toggle('flip', to[1] < from[1]); // mira hacia donde camina
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // ease-in-out
    player.setLatLng([from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e]);
    if (t < 1) { heroAnim = requestAnimationFrame(step); return; }
    heroAnim = null;
    el?.classList.remove('walking');
    then?.();
  };
  heroAnim = requestAnimationFrame(step);
}
let popupId = null; // edificio con el popup abierto (se reabre tras cada render)
let pendingDest = null; // destino del modal de viaje abierto (renderMap lo redibuja)
// Con un evento pendiente hay que decidir: Escape no lo cierra y, si el navegador lo cierra igual, se vuelve a abrir.
// Lo mismo con un combate en curso.
$('modal').addEventListener('close', () => {
  pendingDest = null; preview.clearLayers();
  if (combat && !isDead(s)) queueMicrotask(() => showCombat());
  else if (s.pendingEvent && !isDead(s)) queueMicrotask(() => showEvent());
});
$('modal').addEventListener('cancel', (e) => { if ((combat || s.pendingEvent) && !isDead(s)) e.preventDefault(); });

// Un destino viaja en data-id como id de nodo o como "lat,lng".
const destKey = (d) => (Array.isArray(d) ? d.map((x) => x.toFixed(4)).join(',') : d);
const parseDest = (v) => (v.includes(',') ? v.split(',').map(Number) : v);

// Clic en cualquier punto del mapa: viajar ahí (los marcadores de nodo no propagan su clic).
map.on('zoomend', () => renderMap());
map.on('click', (e) => {
  if (isDead(s)) return;
  const dest = [e.latlng.lat, e.latlng.lng];
  if (!resolveDest(dest)) modal('Fuera de la zona jugable', '<p>Solo puedes moverte dentro del rectángulo punteado.</p>');
  else askTravel(dest);
});

// Encuadre de la ciudad: su radio con algo de margen.
const fitCity = (loc) => map.fitBounds(L.latLng(loc.coords).toBounds(CITY_RADIUS_KM[loc.citySize] * 2600), { maxZoom: 16 });

function renderMap() {
  const here = currentLocation(s);
  const newCity = here?.id !== lastCity;
  lastCity = here?.id;
  if (walkFrom) { // tras un viaje: la figura camina y, si llegó a otra ciudad, el mapa se acerca al final
    const from = walkFrom;
    walkFrom = null;
    animateHero(from, s.player.pos, () => { if (newCity && here) fitCity(here); });
  } else {
    if (!heroAnim) player.setLatLng(s.player.pos);
    if (newCity && here) fitCity(here); // al cambiar el zoom se redibuja (zoomend)
  }
  const f = s.world.radiationFrontLat;
  radZone.setBounds([[f, W], [N, E]]);
  radBands.forEach((b, i) => b.setBounds([[f - 0.25 * (i + 1), W], [f - 0.25 * i, E]]));
  routes.clearLayers(); markers.clearLayers(); preview.clearLayers();
  const pd = pendingDest && resolveDest(pendingDest);
  if (pd) {
    L.polyline([s.player.pos, pd.coords], { color: '#b45309', weight: 2.5, dashArray: '6 6', interactive: false }).addTo(preview);
    L.circleMarker(pd.coords, { radius: 6, color: '#b45309', weight: 2.5, fill: false, interactive: false }).addTo(preview);
  }
  const drawn = new Set();
  for (const loc of Object.values(LOCATIONS)) {
    for (const c of loc.connections) {
      const key = [loc.id, c].sort().join('|');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const active = here && (loc.id === here.id || c === here.id);
      L.polyline([loc.coords, LOCATIONS[c].coords], { color: active ? '#f3ead7' : '#4a3426', weight: active ? 3.5 : 2, opacity: 0.9, dashArray: active ? null : '3 6', interactive: false }).addTo(routes);
    }
    const isHere = loc.id === here?.id;
    L.circleMarker(loc.coords, {
      radius: isHere ? 8 : 6, color: isHere ? '#fde68a' : '#f3ead7', weight: 2,
      fillColor: isHere ? '#b45309' : '#3a332e', fillOpacity: 1, bubblingMouseEvents: false,
    }).bindTooltip(loc.name, { direction: 'right', offset: [8, 0], permanent: true, className: 'lbl' })
      .on('click', () => { if (!isHere && !isDead(s)) askTravel(loc.id); })
      .addTo(markers);
  }
  renderBuildings(here);
}

// Edificios de la ciudad actual como puntos: clic → popup con su avance y "Caminar" o "Buscar".
const BLD_ICON = { casa: '🏠', tienda: '🏪', farmacia: '💊', gasolinera: '⛽', taller: '🔧', hospital: '🏥', militar: '💂', purificadora: '💧' };
function renderBuildings(here) {
  const reopen = popupId;
  bldLayer.clearLayers(); // cierra los popups (popupclose borra popupId)
  if (!here) return;
  L.circle(here.coords, { radius: CITY_RADIUS_KM[here.citySize] * 1000, color: '#7c2d12', weight: 1, dashArray: '4 6', fill: false, interactive: false }).addTo(bldLayer);
  if (map.getZoom() < BLD_ZOOM) return;
  const spots = spotsOf(s, here), at = buildingAt(s);
  for (const b of here.buildings) {
    const p = s.exploredBuildings[b.id] || 0, isAt = b.id === at?.id;
    const cls = `bld${p >= 100 ? ' bld-done' : ''}${isAt ? ' bld-here' : ''}`;
    const m = L.marker(spots[b.id], {
      icon: L.divIcon({ className: '', html: `<div class="${cls}">${BLD_ICON[b.type] || '🏚'}</div>`, iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -12] }),
      title: `${b.name} · ${p}%`, zIndexOffset: isAt ? 1000 : 0,
    }).bindPopup(() => bldPopup(b, spots[b.id], isAt), { className: 'bld-popup', minWidth: 190 })
      .on('popupopen', () => { popupId = b.id; })
      .on('popupclose', () => { if (popupId === b.id) popupId = null; })
      .addTo(bldLayer);
    if (b.id === reopen) m.openPopup();
  }
}

function bldPopup(b, coords, isAt) {
  const p = s.exploredBuildings[b.id] || 0, dead = isDead(s) ? 'disabled' : '';
  const risk = BUILDING_DANGER[b.type] ? ` <span class="text-red-400" title="Más vigilado: más incidentes">⚠ ×${BUILDING_DANGER[b.type]}</span>` : '';
  let action;
  if (isAt) action = btn('search', p >= 100 ? 'Agotado' : `Buscar ${p}% <kbd class="opacity-60 text-[10px]">B</kbd>`, `data-id="${b.id}" title="Tecla B" ${p >= 100 ? 'disabled' : dead}`, 'border-amber-700 text-amber-400 hover:bg-amber-950');
  else {
    const t = tripInfo(s, coords);
    action = `<span class="text-neutral-400">${t.km.toFixed(1)} km · ~${Math.max(1, Math.round(t.hours * 60))} min</span>
      ${btn('travel', 'Caminar', `data-id="${destKey(coords)}" data-confirmed="1" ${t.blocked ? 'disabled' : dead}`, 'border-amber-700 text-amber-400 hover:bg-amber-950')}`;
  }
  return `<div class="text-xs space-y-1.5">
    <div class="font-bold text-neutral-100">${esc(b.name)}${risk}</div>
    <div class="h-1 bg-neutral-700 rounded"><div class="h-full bg-amber-600 rounded" style="width:${p}%"></div></div>
    <div class="flex items-center justify-between gap-2">${action}</div></div>`;
}

// ---------- Panel ----------
const WATER = ['agua_purificada', 'agua_sucia'], FOOD = ['lata_frijoles', 'racion_seca'], CURES = ['venda', 'botiquin'];
const count = (ids) => s.player.inventory.reduce((n, e) => n + (ids.includes(e.itemId) ? e.qty : 0), 0);

// Resumen compacto de effects para el inventario (ej. "+30 sed · cura sangrado").
const STAT_SHORT = { salud: 'salud', energia: 'energía', hambre: 'hambre', sed: 'sed', radiacion: 'rad' };
function effectsText(effects) {
  const parts = Object.entries(effects).map(([k, v]) => {
    if (STAT_SHORT[k]) return `${v > 0 ? '+' : ''}${v} ${STAT_SHORT[k]}`;
    if (k === 'cures') return `cura ${v}`;
    if (k === 'pesoMaxBonus') return `+${v} kg`;
    if (k === 'nightSpeed') return `${v}× noche`;
    if (k === 'searchBonus') return `+${Math.round(v * 100)}% búsqueda`;
    if (k === 'damage') return `daño ${v}`;
    if (k === 'melee') return `golpe ${v}`;
    return null; // ammo, extraFindBonus: se muestran en otro lado o van incluidos
  }).filter(Boolean);
  return parts.join(' · ');
}

// Línea de estimación de un viaje (panel y modal del mapa).
function tripEst(dest) {
  const t = tripInfo(s, dest), to = resolveDest(dest).terrain;
  const need = (have, n, label) => `<span class="${have < n ? 'text-red-400' : 'text-neutral-400'}">${label} ${have}/${n}</span>`;
  const est = t.blocked ? '<span class="text-red-400">sobrepeso extremo</span>'
    : `${t.offroad ? '<span class="text-orange-400">campo traviesa</span> · ' : ''}${t.km < 10 ? t.km.toFixed(1) : Math.round(t.km)} km · ~${t.hours < 1 ? `${Math.max(1, Math.round(t.hours * 60))} min` : `${Math.round(t.hours)} h`}${t.camps ? ` · ${t.camps} campamento${t.camps > 1 ? 's' : ''}` : ''}<br>Llevar: ${need(count(WATER), t.water, 'agua')} · ${need(count(FOOD), t.food, 'comida')} · <span class="${t.frontZone || t.radArrival > 50 ? 'text-red-400' : 'text-neutral-400'}">rad ${t.rad >= 0 ? '+' : ''}${Math.round(t.rad)}</span>`;
  const ruta = t.desert > 0 && t.desert < 1 ? ` (ruta ${Math.round(t.desert * 100)}% desierto)` : '';
  return `Destino: ${BIOME_UI[to.biome]}${ruta} · peligro ${to.danger} · ${est}`;
}

// Riesgos que el jugador no podrá atender durante el viaje.
function tripWarnings(id) {
  const t = tripInfo(s, id), c = s.player.conditions, w = [];
  if (count(WATER) < t.water) w.push(`Llevas ${count(WATER)} de ${t.water} aguas necesarias.`);
  if (count(FOOD) < t.food) w.push(`Llevas ${count(FOOD)} de ${t.food} comidas necesarias.`);
  if (c.includes('sangrado') && !count(CURES)) w.push('Estás sangrando y no tienes vendas (-3 salud/h).');
  if (t.frontZone) w.push('La ruta entra en la zona del frente: radiación ×3.');
  if (t.radArrival > 50) w.push(`Llegarías con ~${Math.round(t.radArrival)} de radiación (más de 50: enfermedad por radiación).`);
  return w;
}

const bar = (k) => {
  const v = s.player.stats[k], [label, color, text] = STAT_UI[k];
  const cap = k === 'salud' && saludCap(s) < 100 ? saludCap(s) : 100;
  return `<div class="min-w-0" title="${label}">
    <div class="flex justify-between text-[11px] font-semibold"><span class="text-stone-200">${label}</span><span class="${text}">${Math.round(v)}/${cap}</span></div>
    <div class="plate h-2 !rounded-sm overflow-hidden"><div class="bar-fill h-full ${color}" style="width:${v}%"></div></div></div>`;
};
// Nivel de la radiación que recibes por hora aquí (los mismos umbrales que el panel: > 0.5 es alta).
const radLevel = (r) => (r > 0.5 ? ['Alta', 'text-red-400'] : r > 0.15 ? ['Media', 'text-amber-400'] : ['Baja', 'text-lime-400']);

function renderHeader() {
  const w = s.world;
  const wm = weatherMods(w);
  const mods = [['sed', wm.sedMult], ['velocidad', wm.speedMult], ['incidentes', wm.incidentMult]]
    .filter(([, m]) => m !== 1).map(([k, m]) => `${k} ×${m}`).join(', ');
  const clima = mods ? `<span title="${esc(`${wm.label}: ${mods}`)}" class="underline decoration-dotted cursor-help">${esc(wm.label)}</span> <span class="text-stone-400 text-xs">(${esc(mods)})</span>` : esc(wm.label);
  const rad = radiationPerHour(s, s.player.pos[0], (currentLocation(s) || nearestLocation(s.player.pos)).baseRadiation);
  const [lvl, lvlCls] = radLevel(rad);
  const box = (html, title = '') => `<span class="plate px-2 py-1 whitespace-nowrap"${title ? ` title="${esc(title)}"` : ''}>${html}</span>`;
  $('clock').innerHTML = [
    box(`⏱ Día <b>${w.day}</b>, ${clock(w)}`),
    box(`${WEATHER_ICON[w.weather] || ''} ${clima}`),
    box(`<span class="text-yellow-400">☢</span> ${rad >= 0 ? '+' : ''}${rad.toFixed(2)}/h · <b class="${lvlCls}">${lvl}</b>`, 'Radiación que recibes por hora aquí'),
    box(`<span class="text-red-400">Frente ${w.radiationFrontLat.toFixed(2)}° N${w.radiationFrontLat <= FRONT_STOP_LAT ? ' (detenido)' : ''}</span>`),
  ].join('');
  $('stats').innerHTML = STAT_KEYS.map(bar).join('');
  const weight = totalWeight(s), max = pesoMaxOf(s);
  $('inv-btn').textContent = `Inventario ${weight.toFixed(1)}/${max} kg`;
  $('inv-btn').className = `btn-metal px-2 py-1 text-xs sm:text-sm rounded ${weight > max ? '!text-orange-400' : '!text-amber-300'}`;
  $('conditions').innerHTML = s.player.conditions
    .map((c) => `<span class="px-2 py-0.5 rounded bg-red-950 border border-red-800 text-red-300 text-xs">${esc(COND_UI[c] || c)}</span>`).join('');
}

function renderPanel() {
  const loc = currentLocation(s), terrain = loc || nearestLocation(s.player.pos);
  const dead = isDead(s) ? 'disabled' : '';
  const rad = radiationPerHour(s, s.player.pos[0], terrain.baseRadiation);
  const weight = totalWeight(s), max = pesoMaxOf(s);
  const eq = s.player.equipped;

  const wildP = s.exploredBuildings[wildKey(s.player.pos)] || 0;
  const buildings = !loc ? `<li class="flex items-center gap-2">
      <div class="flex-1"><div>Entorno <span class="text-[11px] text-neutral-500">(poco botín: agua sucia, latas, chatarra, leña)</span></div>
        <div class="h-1 bg-neutral-800 rounded mt-1"><div class="h-full bg-amber-600 rounded" style="width:${wildP}%"></div></div></div>
      ${btn('search-wild', wildP >= 100 ? 'Agotado' : `Registrar ${wildP}% <kbd class="opacity-60 text-[10px]">B</kbd>`, `title="Tecla B" ${wildP >= 100 ? 'disabled' : dead}`)}</li>` : buildingHere(loc, dead);

  // En un nodo: sus carreteras. En campo abierto: los 2 nodos más cercanos.
  const near = (id) => haversineKm(s.player.pos, LOCATIONS[id].coords);
  const tripIds = loc ? loc.connections : Object.keys(LOCATIONS).sort((a, b) => near(a) - near(b)).slice(0, 2);
  const trips = tripIds.map((id) => {
    const to = LOCATIONS[id], dir = to.coords[0] < s.player.pos[0] ? '↓' : '↑';
    return `<li class="flex items-center gap-2"><div class="flex-1">${dir} ${esc(to.name)}
      <div class="text-[11px] text-neutral-500">${tripEst(id)}</div></div>
      ${btn('travel', 'Viajar', `data-id="${id}" ${tripInfo(s, id).blocked ? 'disabled' : dead}`, 'border-amber-700 text-amber-400 hover:bg-amber-950')}</li>`;
  }).join('');

  const inv = s.player.inventory.map((e, i) => {
    const it = ITEMS[e.itemId];
    const equipped = Object.values(eq).includes(e.itemId);
    const usable = ['consumable', 'medical'].includes(it.category);
    // Casilla con icono, como el inventario de la referencia; las acciones van abajo.
    return `<li class="plate p-2 flex flex-col gap-1 min-w-0 ${equipped ? 'ring-1 ring-amber-600' : ''}">
      <div class="flex items-start gap-2 min-w-0">
        <span class="slot-icon plate shrink-0" aria-hidden="true"><span class="${e.itemId === 'agua_sucia' ? 'dirty' : ''}">${ITEM_ICON[e.itemId] || '📦'}</span></span>
        <div class="min-w-0 text-xs leading-tight">
          <div class="${equipped ? 'text-amber-400' : 'text-stone-100'}">${esc(it.name)}${it.stackable ? ` ×${e.qty}` : ''}${equipped ? ' [E]' : ''}</div>
          <div class="text-stone-500 text-[11px]">${(it.weight * e.qty).toFixed(1)} kg${e.durability < 100 ? ` · ${e.durability}%` : ''}</div>
        </div>
      </div>
      ${effectsText(it.effects) ? `<div class="text-[11px] text-sky-300/80 leading-tight">${esc(effectsText(it.effects))}</div>` : ''}
      <div class="flex flex-wrap gap-1 mt-auto">
        ${usable ? btn('use', 'Usar', `data-i="${i}" ${dead}`) : ''}
        ${canEquip(e.itemId) ? btn('equip', equipped ? 'Quitar' : 'Equipar', `data-i="${i}" ${dead}`) : ''}
        ${btn('drop', 'Tirar', `data-i="${i}" ${dead}`, '!text-stone-400')}
      </div></li>`;
  }).join('') || '<li class="text-stone-500 col-span-2">Vacío</li>';

  const over = weight > max * 1.5 ? 'text-red-500' : weight > max ? 'text-orange-400' : 'text-neutral-400';
  const lugar = `
    <section>
      <h2 class="text-amber-500 font-bold text-base">${loc ? esc(loc.name) : 'Campo abierto'}</h2>
      <p class="text-neutral-400 text-xs">${loc ? esc(loc.state) : `${Math.round(near(terrain.id))} km de ${esc(terrain.name)}`} · ${BIOME_UI[terrain.biome]} · peligro ${terrain.danger}/5</p>
      <p class="text-xs mt-1 ${rad > 0.5 ? 'text-red-400' : 'text-lime-400'}">Radiación aquí: ${rad >= 0 ? '+' : ''}${rad.toFixed(2)}/h</p>
      ${fireLine()}
      <div class="flex gap-2 mt-2">${btn('rest1', 'Descansar 1 h', dead)}${btn('rest8', 'Dormir 8 h', dead)}</div>
    </section>
    <section><h3 class="text-xs uppercase tracking-wider text-neutral-500 mb-2">${loc ? `Edificios <span class="normal-case tracking-normal">· ${CITY_UI[loc.citySize]} · ${loc.buildings.length}</span>` : 'Entorno'}</h3><ul class="space-y-2">${buildings}</ul></section>
    <section><h3 class="text-xs uppercase tracking-wider text-neutral-500 mb-2">${loc ? 'Rutas' : 'Nodos cercanos'}</h3><ul class="space-y-2">${trips}</ul>
      <p class="text-[11px] text-neutral-500 mt-2">Clic en cualquier punto del mapa para ir ahí. Fuera de carretera es campo traviesa (0.7× velocidad, +50% incidentes).</p></section>`;
  const inventario = `
    <section>
      <p class="text-xs mb-2 ${over}">Peso ${weight.toFixed(1)} / ${max} kg${weight > max ? ' — sobrecargado (½ velocidad, 2× energía)' : ''}</p>
      <div class="border-b border-neutral-800 mb-2">${renderSilhouette(s)}</div>
      <ul class="grid grid-cols-2 gap-2">${inv}</ul>
    </section>`;
  $('panel-body').innerHTML = ui.tab === 'inv' ? inventario : ui.tab === 'craft' ? crafteo(dead) : lugar;
  $('tab-lugar').textContent = loc ? loc.name : 'Campo abierto';
  $('tab-inv').textContent = `Inventario · ${weight.toFixed(1)}/${max} kg`;
}

// Fogata en tu posición (se apaga sola; descansar junto a ella recupera salud).
const fireLine = () => {
  const h = fireHoursLeft(s);
  return h ? `<p class="text-xs mt-1 text-orange-400">🔥 Fogata encendida: quedan ${h.toFixed(1)} h (descansar aquí recupera salud)</p>` : '';
};

// Pestaña Crafteo: cada receta con lo que pide (en rojo lo que falta), su tiempo y su resultado.
function crafteo(dead) {
  const have = (id) => count([id]);
  const rows = Object.values(RECIPES).map((r) => {
    const miss = missing(s, r.id);
    const parts = [
      ...Object.entries(r.needs).map(([id, n]) => `<span class="${have(id) < n ? 'text-red-400' : ''}">${esc(ITEMS[id].name)} ${have(id)}/${n}</span>`),
      ...Object.keys(r.tools || {}).map((id) => `<span class="${have(id) ? '' : 'text-red-400'}">🔧 ${esc(ITEMS[id].name)}</span>`),
      ...(r.needsFire ? [`<span class="${fireHoursLeft(s) ? '' : 'text-red-400'}">🔥 fogata</span>`] : []),
    ];
    const made = Object.entries(r.makes).map(([id, n]) => `${esc(ITEMS[id].name)} ×${n}`).join(', ') || `fogata ${r.fire} h`;
    return `<li class="flex items-center gap-2">
      <div class="flex-1 min-w-0"><div>${esc(r.name)} <span class="text-neutral-500 text-[11px]">${r.hours} h</span></div>
        <div class="text-[11px] text-neutral-400">${parts.join(' · ')} → <span class="text-sky-300/80">${made}</span></div></div>
      ${btn('craft', 'Craftear', `data-id="${r.id}" ${miss.length ? `disabled title="${esc(`Falta: ${miss.join(', ')}`)}"` : dead}`)}</li>`;
  }).join('');
  return `<section>${fireLine()}<ul class="space-y-3 mt-2">${rows}</ul>
    <p class="text-[11px] text-neutral-500 mt-3">🔧 herramienta: se desgasta con el uso, no se consume. El tiempo corre al craftear.</p></section>`;
}

// Silueta SVG del equipo (función pura: solo arma un string, sin tocar el DOM).
function renderSilhouette(s) {
  const eq = s.player.equipped;
  const name = (id, empty) => (id ? esc(ITEMS[id]?.name || id) : empty);
  const w = weaponInfo(s);
  const ammo = w?.ammoId ? ` <span class="${w.ammo ? '' : 'text-red-400'}">(${w.ammo} bala${w.ammo === 1 ? '' : 's'})</span>` : '';
  // Círculo de slot: encendido con su color si hay algo equipado.
  const slot = (cx, cy, r, id, fill, stroke, text, icon, size) => `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${id ? fill : '#1c1917'}" stroke="${id ? stroke : '#44403c'}" stroke-width="1.5"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="${size}" fill="${id ? text : '#57534e'}">${id ? icon : '·'}</text>`;
  const part = 'fill="none" stroke="#78716c" stroke-width="2"';

  return `
  <div class="flex gap-3 items-start px-1 py-2 select-none">
    <svg viewBox="0 0 100 160" width="80" height="128" role="img" aria-label="Silueta del personaje" class="shrink-0">
      <rect width="100" height="160" rx="6" fill="#1c1917"/>
      <circle cx="50" cy="22" r="14" ${part}/>
      <rect x="30" y="38" width="40" height="52" rx="4" ${part}/>
      <rect x="12" y="40" width="16" height="40" rx="4" ${part}/>
      <rect x="72" y="40" width="16" height="40" rx="4" ${part}/>
      <rect x="30" y="92" width="17" height="52" rx="4" ${part}/>
      <rect x="53" y="92" width="17" height="52" rx="4" ${part}/>
      ${slot(50, 64, 10, eq.backpack, '#422006', '#d97706', '#fbbf24', '🎒', 10)}
      ${slot(20, 78, 9, eq.weapon, '#3b0764', '#a855f7', '#d8b4fe', '🔫', 9)}
      ${slot(80, 78, 9, eq.light, '#1c3a0a', '#4ade80', '#86efac', '🔦', 9)}
      ${eq.vehicle ? `<rect x="28" y="148" width="44" height="10" rx="3" fill="#1a2744" stroke="#3b82f6" stroke-width="1.5"/>
      <text x="50" y="157" text-anchor="middle" font-size="8" fill="#93c5fd">🚗</text>` : ''}
    </svg>
    <div class="flex flex-col gap-1 text-xs text-neutral-400 min-w-0">
      <div class="${eq.weapon ? 'text-purple-300' : ''}">🔫 ${name(eq.weapon, 'Sin arma')}${ammo}</div>
      <div class="${eq.backpack ? 'text-amber-300' : ''}">🎒 ${name(eq.backpack, 'Sin mochila')}</div>
      <div class="${eq.light ? 'text-green-300' : ''}">🔦 ${name(eq.light, 'Sin luz')}${eq.light ? '' : ' <span class="text-neutral-500">(de noche buscas a oscuras)</span>'}</div>
      <div class="${eq.vehicle ? 'text-blue-300' : 'text-neutral-600'}">🚗 ${name(eq.vehicle, 'Sin vehículo')}</div>
    </div>
  </div>`;
}

// ---------- Edificios ----------
const CITY_UI = { hamlet: 'caserío', town: 'pueblo', city: 'ciudad', metro: 'gran ciudad' };

// En una ciudad el panel solo muestra el edificio donde estás; los demás están en el mapa.
function buildingHere(loc, dead) {
  const b = buildingAt(s);
  const done = loc.buildings.filter((x) => (s.exploredBuildings[x.id] || 0) >= 100).length;
  const row = b ? (() => {
    const p = s.exploredBuildings[b.id] || 0;
    const risk = BUILDING_DANGER[b.type] ? ` <span class="text-red-400 text-xs" title="Más vigilado: más incidentes">⚠ peligro ×${BUILDING_DANGER[b.type]}</span>` : '';
    return `<li class="flex items-center gap-2">
      <div class="flex-1"><div>${BLD_ICON[b.type] || ''} ${esc(b.name)}${risk}</div>
        <div class="h-1 bg-neutral-800 rounded mt-1"><div class="h-full bg-amber-600 rounded" style="width:${p}%"></div></div></div>
      ${btn('search', p >= 100 ? 'Agotado' : `Buscar ${p}% <kbd class="opacity-60 text-[10px]">B</kbd>`, `data-id="${b.id}" title="Tecla B" ${p >= 100 ? 'disabled' : dead}`)}</li>`;
  })() : '';
  return `${row}<li class="flex items-center gap-2 text-[11px] text-neutral-500"><span class="flex-1">${b ? '' : 'No estás en ningún edificio. '}Toca un punto del mapa para caminar hasta él${done ? ` · ${done} agotado${done > 1 ? 's' : ''}` : ''}.</span>
    ${btn('center', 'Ver ciudad')}</li>`;
}

// Aplica las preferencias de layout al DOM (el mapa se recalcula solo vía ResizeObserver).
function applyLayout() {
  $('panel').classList.toggle('hidden', !ui.panelOpen);
  $('panel-btn').textContent = ui.panelOpen ? 'Ocultar panel' : 'Mostrar panel';
  $('panel-btn').setAttribute('aria-expanded', ui.panelOpen);
  $('inv-btn').setAttribute('aria-expanded', ui.panelOpen && ui.tab === 'inv');
  for (const tab of TABS) {
    const on = ui.tab === tab, el = $(`tab-${tab}`);
    el.setAttribute('aria-selected', on);
    el.className = `${tab === 'craft' ? 'shrink-0' : 'flex-1 min-w-0'} truncate px-3 py-2 border-b-2 ${on ? 'border-amber-500 text-amber-400' : 'border-transparent text-neutral-400 hover:text-neutral-200'}`;
  }
  $('log').classList.toggle('hidden', ui.logMin);
  $('log-last').classList.toggle('hidden', !ui.logMin);
  $('log-btn').textContent = ui.logMin ? '▴ Expandir' : '▾ Minimizar';
  $('log-btn').setAttribute('aria-expanded', !ui.logMin);
}

function renderLog() {
  const el = $('log');
  el.innerHTML = s.log.map((l) => `<li class="${l.includes('⚠') ? 'text-red-400' : 'text-neutral-400'}">${esc(l)}</li>`).join('');
  el.scrollTop = el.scrollHeight;
  const last = s.log.at(-1) || '';
  $('log-last').textContent = last;
  $('log-last').className = `flex-1 min-w-0 truncate text-xs ${last.includes('⚠') ? 'text-red-400' : 'text-neutral-400'}`;
}

function render() {
  renderHeader(); renderPanel(); renderLog(); renderMap(); applyLayout();
  if (!combat) save(s); // durante el combate queda guardada la huida
  if (isDead(s)) showGameOver();
  else if (combat && !$('modal').open) showCombat();
  else if (s.pendingEvent && !$('modal').open) showEvent(); // también al recargar con un evento sin resolver
}

// ---------- Modal ----------
function modal(title, bodyHtml, actions = [['close', 'Continuar']]) {
  $('modal-title').textContent = title;
  $('modal-body').innerHTML = bodyHtml;
  $('modal-actions').innerHTML = actions.map(([a, l, x = '']) => btn(a, l, x)).join('');
  // La cuadrícula necesita más ancho, sin pasarse de la altura disponible (8×6 casillas cuadradas).
  $('modal').style.width = combat ? 'min(96vw, 460px, calc((100dvh - 300px) * 4 / 3 + 34px))' : '';
  if (!$('modal').open) $('modal').showModal();
}
const showGameOver = () => modal('Has muerto',
  `<p>Sobreviviste ${s.world.day} días. El frente estaba en ${s.world.radiationFrontLat.toFixed(2)}° N.</p>`,
  [['import', 'Importar partida'], ['new-confirmed', 'Reiniciar']]);

// Confirmación desde el mapa: muestra la estimación y los riesgos antes de salir.
function askTravel(dest) {
  const d = resolveDest(dest);
  if (haversineKm(s.player.pos, d.coords) < MIN_TRIP_KM) return; // ya estás ahí
  const warn = tripWarnings(dest);
  modal(`Viajar a ${d.name}`,
    `<p class="text-neutral-400 text-xs">${tripEst(dest)}</p>${warn.length ? `<ul class="text-red-400 mt-2">${warn.map((w) => `<li>⚠ ${esc(w)}</li>`).join('')}</ul>` : ''}`,
    [['close', 'Cancelar'], ['travel', 'Viajar', `data-id="${destKey(dest)}" data-confirmed="1" ${tripInfo(s, dest).blocked ? 'disabled' : ''}`]]);
  pendingDest = dest;
  renderMap();
}

// Evento pendiente: su texto y una opción por botón (las que no se pueden, deshabilitadas con el motivo).
function showEvent(prefix = '') {
  const ev = EVENTS[s.pendingEvent.id];
  const blocked = ev.choices.map((c) => [c, choiceBlock(s, c)]).filter(([, b]) => b);
  modal(ev.good ? 'Encuentro' : '⚠ Peligro',
    `${prefix}<p class="${ev.good ? 'text-sky-300' : 'text-red-400'}">${esc(ev.text)}</p>${s.pendingEvent.foes ? `<p class="text-xs text-neutral-300">Son ${esc(foesText(s.pendingEvent.foes))}. Tu salud: <span class="text-red-400">${Math.round(s.player.stats.salud)}</span>.</p>` : ''}${blocked.map(([c, b]) => `<p class="text-neutral-500 text-xs">${esc(c.label)}: ${esc(b)}.</p>`).join('')}`,
    ev.choices.map((c, i) => ['choose', esc(c.label), `data-i="${i}" ${choiceBlock(s, c) ? 'disabled' : ''}`]));
}

// Resultado de una búsqueda (edificio o entorno). Si salió un evento con decisión, se muestra junto con el botín.
function showSearch(r) {
  const items = r.found?.map((f) => `<li>+ ${esc(ITEMS[f.itemId].name)} ×${f.qty}</li>`).join('');
  const ev = r.event && !r.event.pending ? EVENTS[r.event.id] : null;
  const body = `<ul>${items || `<li>${esc(r.msg)}</li>`}</ul>${r.dark ? '<p class="text-neutral-500 text-xs">Buscaste a oscuras: sin luz, de noche encuentras la mitad.</p>' : ''}${ev ? `<p class="${ev.good ? 'text-sky-300' : 'text-red-400'}">${ev.good ? '' : '⚠ '}${esc(r.event.text)}</p>` : ''}`;
  if (r.event?.pending) return showEvent(`${body}<hr class="border-neutral-800 my-2">`);
  modal(r.ok ? 'Saqueo' : 'No es posible', body);
}

// Tras decidir: el resultado y, si un viaje quedó interrumpido, la opción de seguir (pasa por la confirmación).
function decided(title, html, dest) {
  const d = dest && !isDead(s) && resolveDest(dest);
  modal(title, html, d ? [['close', 'Quedarme aquí'], ['travel', `Seguir hacia ${esc(d.loc ? d.name : 'el destino')}`, `data-id="${destKey(dest)}"`]] : undefined);
}

// ---------- Combate ----------
const FOE_ICON = { saqueador: '👤', perro: '🐕', militar: '💂' };
const COVER_UI = { ruta: { 1: ['🌵', 'Matorral'], 2: ['🚙', 'Auto'] }, saqueo: { 1: ['🪑', 'Mueble'], 2: ['🧱', 'Muro'] } };

function showCombat() {
  const c = combat, w = gun(s), reach = reachable(c), you = c.you;
  const cell = 'aspect-square flex flex-col items-center justify-center rounded border text-lg leading-none';
  let grid = '';
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const f = foeAt(c, x, y), cov = c.cover[`${x},${y}`], ap = reach.get(`${x},${y}`);
      if (you.x === x && you.y === y) {
        grid += `<div class="${cell} border-amber-400 bg-amber-950" title="Tú">🧍</div>`;
      } else if (f) {
        const e = ENEMIES[f.type], i = c.foes.indexOf(f);
        const p = w ? hitChance(c, you, f) : dist(you, f) === 1 ? 0.9 : null;
        const can = p !== null && you.ap >= (w ? COST.shoot : COST.melee);
        const tip = `${e.name}: ${f.hp}/${e.hp} HP${p !== null ? ` · ${w ? 'disparo' : 'golpe'} ${Math.round(p * 100)}%` : ''}`;
        grid += `<button data-action="cmb-attack" data-i="${i}" ${can ? '' : 'disabled'} title="${esc(tip)}" class="${cell} border-red-700 bg-red-950/60 enabled:hover:bg-red-900 disabled:cursor-not-allowed">
          ${FOE_ICON[f.type]}<span class="text-[9px] text-red-300">${f.hp}${p !== null ? ` · ${Math.round(p * 100)}%` : ''}</span></button>`;
      } else if (cov === 2) {
        const [icon, name] = COVER_UI[c.context][2];
        grid += `<div class="${cell} border-neutral-600 bg-neutral-800" title="${name}: cobertura total (−50%), bloquea el paso">${icon}</div>`;
      } else if (ap) {
        const half = cov ? COVER_UI[c.context][1] : null;
        grid += `<button data-action="cmb-move" data-x="${x}" data-y="${y}" title="Moverte aquí: ${ap} AP${half ? ` · ${half[1]}` : ''}" class="${cell} border-amber-800/70 bg-amber-900/20 hover:bg-amber-800/40 text-[10px] text-amber-300/80">${half ? half[0] : ''}<span>${ap}</span></button>`;
      } else {
        const half = cov ? COVER_UI[c.context][1] : null;
        grid += `<div class="${cell} border-neutral-800 bg-neutral-950" ${half ? `title="${half[1]}: cobertura media (−25%)"` : ''}>${half ? half[0] : ''}</div>`;
      }
    }
  }
  const pips = Array.from({ length: AP }, (_, k) => `<span class="inline-block w-2.5 h-2.5 rounded-full ${k < you.ap ? 'bg-amber-400' : 'bg-neutral-700'}"></span>`).join(' ');
  const html = `
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span>AP ${pips}</span>
      <span class="text-red-400">Salud ${Math.round(s.player.stats.salud)}</span>
      <span class="text-neutral-400">${w ? `🔫 ${w.ammo} bala${w.ammo === 1 ? '' : 's'} (${COST.shoot} AP)` : 'Sin arma de fuego'} · 👊 golpe ${meleeDamage(s)} (${COST.melee} AP, junto a él)</span>
    </div>
    <div class="grid grid-cols-8 gap-0.5 my-2 select-none">${grid}</div>
    <p class="text-[11px] text-neutral-500">Casilla iluminada: moverte (1 AP c/u). Enemigo: atacar. Pegado a ${COVER_UI[c.context][1][0]} (−25%) o ${COVER_UI[c.context][2][0]} (−50%) te cubres del lado del tirador. Huir: desde el borde, te atacan una última vez.</p>
    <ul class="text-xs text-neutral-400 border-t border-neutral-800 pt-1 mt-1">${c.log.slice(-3).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
  const actions = [
    ...healItems(s).map((id) => ['cmb-heal', `Usar ${esc(ITEMS[id].name)} (${COST.heal} AP)`, `data-id="${id}" ${you.ap < COST.heal ? 'disabled' : ''}`]),
    ['cmb-flee', `Huir (${COST.flee} AP)`, onEdge(c) && you.ap >= COST.flee ? '' : 'disabled title="Solo desde el borde"'],
    ['cmb-end', 'Terminar turno'],
  ];
  modal('⚔ Combate', html, actions);
}

// Después de cada acción: sigue el combate o muestra el resultado (y ya se puede guardar).
function combatStep() {
  const c = combat;
  if (!c.over) return showCombat();
  combat = null;
  if (c.over === 'dead') return; // render() muestra el Game Over
  const loot = c.loot.map((l) => `<li>+ ${esc(ITEMS[l.itemId].name)} ×${l.qty}</li>`).join('');
  decided(c.over === 'win' ? 'Victoria' : 'Escapaste',
    `${c.over === 'win' ? `<p class="text-lime-400">Ganas el combate.</p>${loot ? `<ul>${loot}</ul>` : '<p class="text-neutral-400">No llevaban nada útil.</p>'}` : '<p class="text-orange-400">Logras escapar.</p>'}<p class="text-neutral-400 text-xs">Salud ${Math.round(s.player.stats.salud)}.</p>`,
    c.dest);
}

// ---------- Acciones ----------
const ACTIONS = {
  search: (el) => showSearch(searchBuilding(s, el.dataset.id)),
  'search-wild': () => showSearch(searchWild(s)),
  travel: (el) => {
    const dest = parseDest(el.dataset.id);
    if (!el.dataset.confirmed) return askTravel(dest); // panel y mapa usan la misma confirmación
    pendingDest = null;
    walkFrom = [...s.player.pos];
    const r = travel(s, dest);
    if (r.victory) {
      modal('Objetivo alcanzado: Durango',
        `<p>Llegaste a Durango tras <b>${s.world.day}</b> días.</p><p>Radiación actual: <b>${Math.round(s.player.stats.radiacion)}</b> · Salud: <b>${Math.round(s.player.stats.salud)}</b></p><p class="text-neutral-400 text-xs">Puedes seguir explorando con esta partida.</p>`,
        [['close', 'Seguir explorando'], ['new-confirmed', 'Reiniciar']]);
    } else if (r.interrupted) showEvent(`<p class="text-neutral-400 text-xs">${r.hours.toFixed(1)} h de camino. Te detienes.</p>`);
    else if (r.ok && r.local && !r.incidents) popupId = buildingAt(s)?.id ?? null; // sin modal: se abre el popup del edificio
    else if (r.ok) modal(r.msg, `<p>${r.hours.toFixed(1)} h de viaje.${r.incidents ? ` <span class="text-red-400">${r.incidents} incidente(s).</span>` : ''}</p><p class="text-neutral-400">Revisa la bitácora.</p>`);
    else if (!isDead(s)) modal('No es posible', `<p>${esc(r.msg)}</p>`);
  },
  drop: (el) => {
    const e = s.player.inventory[+el.dataset.i];
    const it = e && ITEMS[e.itemId];
    // Equipo (no apilable o equipado): confirmar para evitar descartes accidentales.
    if (it && !el.dataset.confirmed && (!it.stackable || Object.values(s.player.equipped).includes(e.itemId))) {
      return modal(`¿Tirar ${it.name}?`, '<p>Lo perderás para siempre.</p>', [['close', 'Cancelar'], ['drop', 'Tirar', `data-i="${el.dataset.i}" data-confirmed="1"`]]);
    }
    dropItem(s, +el.dataset.i);
    if (el.dataset.confirmed) $('modal').close();
  },
  center: () => { const here = currentLocation(s); here ? fitCity(here) : map.setView(s.player.pos, Math.max(map.getZoom(), 7)); },
  rest1: () => rest(s, 1),
  rest8: () => rest(s, 8),
  use: (el) => useItem(s, +el.dataset.i),
  choose: (el) => {
    const i = +el.dataset.i, ev = EVENTS[s.pendingEvent?.id];
    // Pelear: antes de empezar se guarda la partida como si hubieras elegido huir (la última opción).
    // Si recargas a mitad del combate, eso es lo que queda.
    if (ev?.choices[i]?.fx.combat) { const fled = structuredClone(s); resolveEvent(fled, ev.choices.length - 1); save(fled); }
    const r = resolveEvent(s, i);
    if (!r.ok) return;
    if (r.combat) { combat = startCombat(s, r.combat); return showCombat(); }
    decided('Decisión', `<p>${esc(r.msg)}</p>`, r.dest);
  },
  // Combate: casilla iluminada = moverse; enemigo = disparar si puedes, si no golpear.
  'cmb-move': (el) => { moveTo(combat, +el.dataset.x, +el.dataset.y); combatStep(); },
  'cmb-attack': (el) => { const i = +el.dataset.i; (gun(s) ? shoot : melee)(s, combat, i); combatStep(); },
  'cmb-heal': (el) => { heal(s, combat, el.dataset.id); combatStep(); },
  'cmb-flee': () => { flee(s, combat); combatStep(); },
  'cmb-end': () => { endTurn(s, combat); combatStep(); },
  craft: (el) => { const r = craft(s, el.dataset.id); if (!r.ok && !isDead(s)) modal('No es posible', `<p>${esc(r.msg)}</p>`); },
  equip: (el) => toggleEquip(s, +el.dataset.i),
  export: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([serialize(s)], { type: 'application/json' }));
    a.download = `exodo-sur-dia${s.world.day}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  },
  import: () => $('import-file').click(),
  new: () => modal('¿Nueva partida?', '<p>Se perderá la partida actual (exporta antes si quieres conservarla).</p>', [['close', 'Cancelar'], ['new-confirmed', 'Empezar']]),
  'new-confirmed': () => { s = newGame(); $('modal').close(); },
  close: () => $('modal').close(),
  // Layout (solo preferencias visuales)
  'toggle-log': () => { ui.logMin = !ui.logMin; saveUi(); },
  'toggle-panel': () => { ui.panelOpen = !ui.panelOpen; saveUi(); },
  tab: (el) => { ui.tab = TABS.includes(el.dataset.tab) ? el.dataset.tab : 'lugar'; ui.panelOpen = true; saveUi(); },
  'open-inv': () => {
    if (ui.panelOpen && ui.tab === 'inv') ui.panelOpen = false;
    else Object.assign(ui, { panelOpen: true, tab: 'inv' });
    saveUi();
  },
};

// Tecla B: buscar donde estás (edificio o entorno). Con el resultado de una búsqueda abierto, lo cierra y vuelve a buscar.
// No hace nada al escribir en un campo, con Ctrl/Alt/Cmd, con un evento o combate pendiente, ni muerto.
document.addEventListener('keydown', (ev) => {
  if (ev.key.toLowerCase() !== 'b' || ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
  if (ev.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (combat || s.pendingEvent || isDead(s)) return;
  const b = buildingAt(s), loc = currentLocation(s);
  const key = b ? b.id : !loc ? wildKey(s.player.pos) : null;
  if (!key || (s.exploredBuildings[key] || 0) >= 100) return; // en la ciudad pero fuera de un edificio, o agotado
  ev.preventDefault();
  if ($('modal').open) $('modal').close();
  if (b) ACTIONS.search({ dataset: { id: b.id } });
  else ACTIONS['search-wild']();
  render();
});

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled || !ACTIONS[el.dataset.action]) return;
  ACTIONS[el.dataset.action](el);
  render();
});

$('import-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const loaded = deserialize(await file.text());
  if (!loaded) return modal('Archivo inválido', '<p>No es una partida válida de Éxodo Sur.</p>');
  s = loaded;
  if ($('modal').open) $('modal').close();
  render();
});

render();
