import { ITEMS } from '../data/items.js';
import { EVENTS } from '../data/events.js';
import { ENEMIES, rollFoes } from '../data/enemies.js';
import { log, changeStat, passTime, updateConditions, weaponInfo, nearestLocation, STAT_KEYS } from '../state.js';
import { addItem, removeItem } from './inventory.js';

const STAT_NAME = { salud: 'salud', energia: 'energía', hambre: 'hambre', sed: 'sed', radiacion: 'radiación' };
const roll = (v) => (Array.isArray(v) ? v[0] + Math.floor(Math.random() * (v[1] - v[0] + 1)) : v);
const qtyOf = (s, itemId) => s.player.inventory.reduce((n, e) => n + (e.itemId === itemId ? e.qty : 0), 0);

// Aplica unos efectos y devuelve su resumen ("-12 salud, -10 energía").
function apply(s, fx) {
  const parts = [];
  if (fx.hours) { passTime(s, fx.hours); parts.push(`${fx.hours} h`); }
  for (const k of STAT_KEYS) {
    if (!fx[k]) continue;
    const d = roll(fx[k]);
    changeStat(s, k, d);
    parts.push(`${d > 0 ? '+' : ''}${d} ${STAT_NAME[k]}`);
  }
  if (fx.cond && !s.player.conditions.includes(fx.cond)) s.player.conditions.push(fx.cond);
  for (const [itemId, n] of Object.entries(fx.items || {})) {
    if (n > 0) addItem(s, itemId, n); else removeItem(s, itemId, -n);
    parts.push(`${n > 0 ? '+' : ''}${n} ${ITEMS[itemId].name}`);
  }
  if (fx.ammo) {
    const w = weaponInfo(s), shots = Math.min(w.ammo, roll(fx.ammo));
    removeItem(s, w.ammoId, shots);
    parts.push(`-${shots} bala${shots === 1 ? '' : 's'}`);
  }
  if (fx.lose) {
    const [cat, n] = fx.lose, lost = {};
    for (let k = 0; k < n; k++) {
      const e = s.player.inventory.find((i) => ITEMS[i.itemId].category === cat);
      if (!e) break;
      lost[e.itemId] = (lost[e.itemId] || 0) + 1;
      removeItem(s, e.itemId, 1);
    }
    for (const [itemId, k] of Object.entries(lost)) parts.push(`-${k} ${ITEMS[itemId].name}`);
  }
  updateConditions(s);
  return parts.join(', ');
}

// Por qué no se puede elegir una opción (texto) o null si se puede. Los requisitos salen de sus efectos.
export function choiceBlock(s, choice) {
  const fx = choice.fx;
  if (fx.ammo) { const w = weaponInfo(s); if (!w?.ammoId || w.ammo <= 0) return 'Necesitas un arma de fuego con balas'; }
  for (const [itemId, n] of Object.entries(fx.items || {})) if (n < 0 && qtyOf(s, itemId) < -n) return `Necesitas ${ITEMS[itemId].name}`;
  if (fx.lose && !s.player.inventory.some((i) => ITEMS[i.itemId].category === fx.lose[0])) return 'No tienes nada que entregar';
  return null;
}

// Dispara un evento concreto. Sin opciones se aplica al momento; con opciones queda pendiente (s.pendingEvent)
// hasta resolveEvent. dest: destino del viaje interrumpido, para poder seguir después. site: tipo de edificio (saqueo).
export function startEvent(s, id, dest = null, site = null) {
  const ev = EVENTS[id];
  if (ev.choices) {
    // Si se puede pelear, el grupo enemigo se sortea ya: el jugador decide sabiendo contra qué (y recargar no lo cambia).
    const foes = ev.choices.some((c) => c.fx.combat) ? rollFoes(nearestLocation(s.player.pos).danger, site) : null;
    s.pendingEvent = { id, dest, site, foes };
    log(s, `${ev.good ? '' : '⚠ '}${ev.text}`);
    return { id, pending: true, text: ev.text };
  }
  const sum = apply(s, ev.fx);
  const text = `${ev.text}${sum ? ` (${sum})` : ''}`;
  log(s, `${ev.good ? '' : '⚠ '}${text}`);
  return { id, pending: false, text };
}

// Sortea un evento del contexto ('saqueo' | 'ruta'), sin repetir un estado que ya tienes.
export function rollEvent(s, context, dest = null, site = null) {
  const pool = Object.values(EVENTS).filter((e) => e.context === context && !s.player.conditions.includes(e.unless));
  let r = Math.random() * pool.reduce((t, e) => t + e.weight, 0);
  const ev = pool.find((e) => (r -= e.weight) < 0) || pool.at(-1);
  return startEvent(s, ev.id, dest, site);
}

// Resuelve el evento pendiente con la opción i. Devuelve { ok, msg, dest, combat }; combat (opción Pelear) trae
// { context, site, dest, foes } para startCombat.
export function resolveEvent(s, i) {
  const ev = EVENTS[s.pendingEvent?.id];
  const choice = ev?.choices[i];
  if (!choice) return { ok: false, msg: 'No hay nada que decidir.' };
  const block = choiceBlock(s, choice);
  if (block) return { ok: false, msg: `${block}.` };
  const { dest, site = null, foes = null } = s.pendingEvent;
  s.pendingEvent = null;
  const sum = apply(s, choice.fx);
  const msg = `${choice.text}${sum ? ` (${sum})` : ''}`;
  log(s, msg);
  return { ok: true, msg, dest, combat: choice.fx.combat ? { context: ev.context, site, dest, foes } : null };
}

// Aviso del grupo enemigo: "2 saqueadores y 1 perro".
export function foesText(foes) {
  const n = {};
  for (const f of foes) n[f] = (n[f] || 0) + 1;
  const parts = Object.entries(n).map(([t, k]) => `${k} ${k > 1 ? ENEMIES[t].plural : ENEMIES[t].name.toLowerCase()}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}` : parts[0];
}
